const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const apiLimiter = require("../middleware/rateLimits");
const yt = require("../services/youtube");
const { getFeedCandidates } = require("../services/feedCandidates");

const router = express.Router();
router.use(protect);

const VIDEO_ID = /^[\w-]{11}$/;
const CHANNEL_ID = /^UC[\w-]{22}$/;
const ok = (data) => ({ success: true, ...data });
const readPage = (req) => typeof req.query.pageToken === "string" ? req.query.pageToken.slice(0, 1024) : undefined;

router.get("/trending", async (req, res) => {
  res.json(ok(await yt.trending({ pageToken: readPage(req) })));
});

const searchLimiter = apiLimiter({ windowMs: 15 * 60 * 1000, limit: 40, identity: true });

router.get("/feed/:kind", searchLimiter, async (req, res) => {
  const { kind } = req.params;
  const topic = typeof req.query.topic === "string" ? req.query.topic : "";
  if (!["home", "shorts"].includes(kind) || !getFeedCandidates.accepts(kind, topic)) {
    return res.status(400).json({ success: false, message: "Tavsiya bo‘limi topilmadi." });
  }
  return res.json(ok(await getFeedCandidates(kind, topic)));
});

router.get("/search", searchLimiter, async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 100);
  if (!q) return res.json(ok({ items: [], nextPageToken: null }));
  res.json(ok(await yt.search({ q, pageToken: readPage(req) })));
});

const SHORTS_QUERIES = [
  "trending shorts",
  "funny short videos",
  "viral shorts",
  "new music shorts",
  "gaming shorts",
  "sport shorts",
  "technology shorts",
  "daily life shorts",
  "comedy shorts",
  "travel shorts",
  "coding shorts",
  "education shorts",
  "science shorts",
  "movie shorts",
  "food shorts",
  "car shorts",
  "phone shorts",
  "fitness shorts",
  "pets shorts",
  "fashion shorts",
];
const DAY_MS = 86_400_000;

router.get("/shorts", searchLimiter, async (req, res) => {
  const requestedQuery = String(req.query.q || "").trim().slice(0, 80);
  const isRefresh = Boolean(req.query.refresh);
  const requestedLimit = Number(req.query.limit);
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
    ? Math.min(requestedLimit, 50)
    : 50;

  const seed = isRefresh ? String(req.query.refreshSeed || req.query.refresh).slice(0, 160) : "";
  const timestamp = seed.match(/(?:^|-)(\d{13})(?=-|$)/)?.[1];
  const day = timestamp ? Math.floor(Number(timestamp) / DAY_MS) : 0;
  const q = `${requestedQuery || SHORTS_QUERIES[day % SHORTS_QUERIES.length]} #shorts`;
  const publishedAfter = day ? new Date((day - 7) * DAY_MS).toISOString() : undefined;

  const result = await yt.search({
    q,
    limit,
    pageToken: readPage(req),
    shorts: true,
    refresh: isRefresh,
    refreshSeed: seed,
    publishedAfter,
  });

  res.json(ok(result));
});

router.get("/channel/:id", async (req, res) => {
  if (!CHANNEL_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri kanal ID" });
  res.json(ok(await yt.getChannelUploads(req.params.id, readPage(req))));
});

router.get("/channel/:id/stats", async (req, res) => {
  if (!CHANNEL_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri kanal ID" });
  res.json(ok({ channel: await yt.getChannelStats(req.params.id) }));
});

router.get("/video/:id", async (req, res) => {
  if (!VIDEO_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri video ID" });
  res.json(ok({ video: await yt.getVideo(req.params.id) }));
});

router.get("/video/:id/stats", async (req, res) => {
  if (!VIDEO_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri video ID" });
  res.json(ok({ stats: await yt.getVideoStats(req.params.id) }));
});

router.get("/video/:id/comments", async (req, res) => {
  if (!VIDEO_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri video ID" });
  res.json(ok({ comments: await yt.getVideoComments(req.params.id) }));
});

router.use((error, req, res, next) => {
  if (!(error instanceof yt.ApiError) || res.headersSent) return next(error);
  const retryAfterSeconds = error.retryAfterSeconds;
  if (retryAfterSeconds) res.set("Retry-After", String(retryAfterSeconds));
  return res.status(error.status).json({ success: false, message: error.message, retryAfterSeconds, requestId: req.id });
});
module.exports = router;
