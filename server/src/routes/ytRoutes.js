const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const yt = require("../services/youtube");

const router = express.Router();
router.use(protect);
router.use((req, res, next) => {
  res.set("Cache-Control", "private, max-age=60");
  next();
});

const VIDEO_ID = /^[\w-]{11}$/;
const CHANNEL_ID = /^UC[\w-]{22}$/;
const ok = (data) => ({ success: true, ...data });
const pageToken = (req) => typeof req.query.pageToken === "string" && req.query.pageToken.length <= 1024
  ? req.query.pageToken
  : undefined;
const noCache = (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
};

router.get("/trending", async (req, res) => {
  res.json(ok(await yt.trending({ pageToken: pageToken(req) })));
});

router.get("/search", async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 100);
  if (!q) return res.json(ok({ items: [], nextPageToken: null }));
  res.json(ok(await yt.search({ q, pageToken: pageToken(req) })));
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
const DAY_MS = 24 * 60 * 60 * 1000;

router.get("/shorts", noCache, async (req, res) => {
  const requestedQuery = String(req.query.q || "").trim().slice(0, 80);
  const isRefresh = Boolean(req.query.refresh);
  const requestedLimit = Number(req.query.limit);
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
    ? Math.min(requestedLimit, 50)
    : 50;

  const seed = isRefresh ? String(req.query.refreshSeed || req.query.refresh).slice(0, 160) : "";
  const match = seed.match(/(?:^|-)\b(\d{13})(?=-|$)/);
  const day = match ? Math.floor(Number(match[1]) / DAY_MS) : 0;
  const topicIndex = isRefresh ? day % SHORTS_QUERIES.length : 0;
  const q = `${requestedQuery || SHORTS_QUERIES[topicIndex]} #shorts`;
  const publishedAfter = day ? new Date((day - 7) * DAY_MS).toISOString() : undefined;

  const result = await yt.search({
    q,
    limit,
    pageToken: pageToken(req),
    shorts: true,
    refresh: isRefresh,
    refreshSeed: seed,
    publishedAfter,
  });

  res.json(ok(result));
});

router.get("/channel/:id", async (req, res) => {
  if (!CHANNEL_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri kanal ID" });
  res.json(ok(await yt.getChannelUploads(req.params.id, pageToken(req))));
});

router.get("/channel/:id/stats", noCache, async (req, res) => {
  if (!CHANNEL_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri kanal ID" });
  res.json(ok({ channel: await yt.getChannelStats(req.params.id) }));
});

router.get("/video/:id", async (req, res) => {
  if (!VIDEO_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri video ID" });
  res.json(ok({ video: await yt.getVideo(req.params.id) }));
});

router.get("/video/:id/stats", noCache, async (req, res) => {
  if (!VIDEO_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri video ID" });
  res.json(ok({ stats: await yt.getVideoStats(req.params.id) }));
});

router.get("/video/:id/comments", noCache, async (req, res) => {
  if (!VIDEO_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri video ID" });
  res.json(ok({ comments: await yt.getVideoComments(req.params.id) }));
});

router.use((error, req, res, next) => {
  if (!(error instanceof yt.ApiError) || res.headersSent) return next(error);
  res.set("Cache-Control", "private, no-store");
  return res.status(error.status).json({ success: false, message: error.message });
});

module.exports = router;
