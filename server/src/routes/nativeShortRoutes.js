const { Router } = require("express");
const { Types } = require("mongoose");
const { z } = require("zod");
const NativeShort = require("../models/NativeShort");
const { protect, adminOnly } = require("../middleware/authMiddleware");
const apiLimiter = require("../middleware/rateLimits");
const { published, shapeNative, findPublished } = require("../services/nativeShorts");
const storage = require("../services/nativeShortStorage");

const router = Router();
const fail = (res, code, message) => res.status(code).json({ success: false, message });
const owns = (req) => ({ _id: req.params.id, ownerId: req.user._id });
const inputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(600).default(""),
  hashtags: z.array(z.string().trim().regex(/^[\p{L}\p{N}_]{1,24}$/u)).max(8).default([]),
  rights: z.enum(["owned", "licensed"]),
  rightsConfirmed: z.literal(true),
  rightsReference: z.string().trim().max(300).default(""),
  bytes: z.number().int().positive().max(storage.MAX_BYTES)
}).refine((value) => value.rights === "owned" || Boolean(value.rightsReference));

const checkId = (req, res, next, id) => /^[a-f0-9]{24}$/.test(id) ? next() : fail(res, 404, "Video topilmadi.");

router.use(protect);
router.param("id", checkId);
router.get("/feed", async (req, res) => {
  if (!storage.storageConfig()) return res.json({ items: [] });
  const creator = typeof req.query.creator === "string" && /^native-[a-f0-9]{24}$/.test(req.query.creator)
    ? req.query.creator.slice(7) : null;
  const rows = await NativeShort.find({ ...published, ...(creator ? { ownerId: creator } : {}) })
    .sort({ publishedAt: -1, _id: -1 }).limit(48).populate("ownerId", "name avatar").lean();
  res.json({ items: rows.filter(({ ownerId }) => ownerId).map(shapeNative) });
});

router.get("/media/:id", async (req, res) => {
  const config = storage.storageConfig();
  if (!config) return fail(res, 503, "Video xotirasi sozlanmagan.");
  const clip = req.query.preview === "1" && req.user.role === "admin"
    ? await NativeShort.findOne({ ...owns(req), processingStatus: "ready" }).select("_id").lean()
    : await findPublished(req.params.id);
  if (!clip) return fail(res, 404, "Video topilmadi.");
  res.json({ mediaUrl: storage.playbackUrl(config, clip._id) });
});

router.get("/poster/:id", async (req, res) => {
  const config = storage.storageConfig();
  const clip = config && await findPublished(req.params.id);
  if (!clip?.thumbnailUrl) return fail(res, 404, "Video rasmi topilmadi.");
  res.redirect(302, storage.playbackUrl(config, clip._id, { poster: true }));
});

const admin = Router();
admin.param("id", checkId);
admin.use(adminOnly);
router.use("/admin", admin);

admin.get("/videos", async (req, res) => {
  if (!storage.storageConfig()) return res.json({ configured: false, items: [] });
  const items = await NativeShort.find({ ownerId: req.user._id }).sort({ createdAt: -1 }).limit(48)
    .select("title duration visibility processingStatus moderationStatus uploadExpiresAt").lean();
  res.json({ configured: true, items });
});

admin.post("/uploads", apiLimiter({ windowMs: 60 * 60 * 1000, limit: 6, identity: true }), async (req, res) => {
  const config = storage.storageConfig();
  if (!config) return fail(res, 503, "Video xotirasi sozlanmagan.");
  const input = inputSchema.safeParse(req.body);
  if (!input.success) return fail(res, 400, "Video ma’lumotlari yoki foydalanish huquqi yaroqsiz.");
  await NativeShort.init();
  const _id = new Types.ObjectId();
  const ticket = storage.uploadTicket(config, _id, Date.now());
  const taken = new Set(await NativeShort.distinct("slot"));
  for (let slot = 0; slot < 48; slot++) {
    if (taken.has(slot)) continue;
    try {
      const { rightsConfirmed, ...metadata } = input.data;
      await NativeShort.create({ ...metadata, _id, ownerId: req.user._id, slot,
        uploadExpiresAt: ticket.expiresAt });
      return res.status(201).json({ id: _id, ...ticket });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.slot) throw error;
    }
  }
  return fail(res, 409, "Video xotirasi uchun ajratilgan joylar band.");
});

admin.post("/videos/:id/complete", async (req, res) => {
  const config = storage.storageConfig();
  if (!config) return fail(res, 503, "Video xotirasi sozlanmagan.");
  const clip = await NativeShort.findOne(owns(req)).lean();
  if (!clip) return fail(res, 404, "Video topilmadi.");
  if (clip.processingStatus === "ready") return res.json({ success: true });
  if (clip.processingStatus !== "pending") return fail(res, 409, "Bu videoni tasdiqlab bo‘lmaydi.");
  const asset = await storage.readAsset(config, clip._id);
  if (!asset) return fail(res, 409, "Video hali xotirada tayyor emas. Qayta tekshiring.");
  if (!storage.validateAsset(asset, clip._id)) {
    await NativeShort.updateOne({ ...owns(req), processingStatus: "pending" },
      { processingStatus: "rejected", moderationStatus: "rejected" });
    return fail(res, 422, "Portret MP4 (H.264/AAC), 25 MB va 180 soniyagacha bo‘lgan video kerak.");
  }
  const { duration, width, height, bytes } = asset;
  const { matchedCount } = await NativeShort.updateOne({ ...owns(req), processingStatus: "pending" }, {
    duration, width, height, bytes, processingStatus: "ready",
    mediaUrl: "/api/native-shorts/media/" + clip._id,
    thumbnailUrl: "/api/native-shorts/poster/" + clip._id
  });
  if (!matchedCount) return fail(res, 409, "Video holati o‘zgardi. Ro‘yxatni yangilang.");
  res.json({ success: true });
});

admin.patch("/videos/:id", async (req, res) => {
  if (!storage.storageConfig()) return fail(res, 503, "Video xotirasi sozlanmagan.");
  if (typeof req.body.publish !== "boolean") return fail(res, 400, "Nashr holatini tanlang.");
  const update = req.body.publish
    ? { visibility: "published", moderationStatus: "approved", publishedAt: new Date() }
    : { visibility: "draft", moderationStatus: "pending", publishedAt: null };
  const clip = await NativeShort.findOneAndUpdate({ ...owns(req), processingStatus: "ready" }, update);
  if (!clip) return fail(res, 404, "Tayyor video topilmadi.");
  res.json({ success: true });
});

admin.delete("/videos/:id", async (req, res) => {
  const config = storage.storageConfig();
  if (!config) return fail(res, 503, "Video xotirasi sozlanmagan.");
  // Keep the slot reserved until both upload replay and the provider asset are gone.
  const clip = await NativeShort.findOneAndUpdate(owns(req),
    { processingStatus: "deleting", visibility: "draft" }, { returnDocument: "after" });
  if (!clip) return fail(res, 404, "Video topilmadi.");
  if (clip.uploadExpiresAt > new Date()) return fail(res, 409, "Video yashirildi. Yuklash ruxsati tugagach o‘chirishni takrorlang.");
  await storage.deleteAsset(config, clip._id);
  await NativeShort.deleteOne({ ...owns(req), processingStatus: "deleting" });
  res.json({ success: true });
});

module.exports = router;
