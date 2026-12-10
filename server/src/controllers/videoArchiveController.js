const { z } = require("zod");
const VideoArchive = require("../models/VideoArchive");
const { nativeId, findPublished, shapeNative } = require("../services/nativeShorts");

const text = (max) => z.string().trim().max(max).optional();
const image = z.string().max(1000).refine((value) => /^https:\/\//i.test(value) || value === "").optional();
const videoInput = z.object({
  id: z.string().regex(/^[\w-]{11}$/),
  title: z.string().trim().min(1).max(300),
  channelId: text(40),
  channelTitle: text(160),
  thumb: image,
  channelAvatar: image,
  duration: z.number().finite().nonnegative().optional(),
  views: z.number().finite().nonnegative().optional(),
  publishedAt: text(40)
});

exports.list = async (req, res) => {
  const now = new Date();
  const entries = await VideoArchive.find({ user: req.user._id, expiresAt: { $gt: now } })
    .sort({ viewedAt: -1 }).limit(200).lean();
  const serverNow = Date.now();
  return res.json({ success: true, serverNow, items: entries
    .filter(({ expiresAt }) => expiresAt.getTime() > serverNow)
    .map(({ video, viewedAt, expiresAt }) => ({ ...video, viewedAt, expiresAt })) });
};

exports.record = async (req, res) => {
  const id = typeof req.body?.id === "string" ? nativeId.exec(req.body.id) : null;
  let video;
  if (id) {
    const clip = await findPublished(id[1]);
    if (!clip) return res.status(404).json({ success: false, message: "Video topilmadi." });
    video = shapeNative(clip);
  } else {
    const parsed = videoInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Video ma’lumotlari yaroqsiz." });
    video = parsed.data;
  }
  const filter = { user: req.user._id, videoId: video.id };
  const update = [{ $set: {
    video: { $literal: video },
    viewedAt: "$$NOW",
    expiresAt: { $dateAdd: { startDate: "$$NOW", unit: "hour", amount: 24 } }
  } }];
  try {
    await VideoArchive.collection.updateOne(filter, update, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await VideoArchive.collection.updateOne(filter, update);
  }
  return res.status(204).end();
};

exports.remove = async (req, res) => {
  const { deletedCount } = await VideoArchive.deleteOne({ user: req.user._id, videoId: req.params.id });
  if (!deletedCount) return res.status(404).json({ success: false, message: "Video tarixda topilmadi." });
  return res.status(204).end();
};

exports.clear = async (req, res) => {
  await VideoArchive.deleteMany({ user: req.user._id });
  return res.status(204).end();
};
