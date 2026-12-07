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
const noCache = (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
};

router.get("/trending", async (req, res) => {
  res.json(ok(await yt.trending({ pageToken: req.query.pageToken })));
});

router.get("/search", async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 100);
  if (!q) return res.json(ok({ items: [], nextPageToken: null }));
  res.json(ok(await yt.search({ q, pageToken: req.query.pageToken })));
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
let shortsCursor = 0;
const recentShortsIds = new Set();

router.get("/shorts", noCache, async (req, res) => {
  const requestedQuery = String(req.query.q || "").trim().slice(0, 80);
  const isRefresh = Boolean(req.query.refresh);
  const requestedLimit = Number(req.query.limit);
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
    ? Math.min(requestedLimit, 50)
    : 50;

  if (isRefresh && !requestedQuery) {
    shortsCursor = (shortsCursor + 1) % SHORTS_QUERIES.length;
  }

  const q = requestedQuery
    ? `${requestedQuery} #shorts`
    : `${SHORTS_QUERIES[shortsCursor]} #shorts`;
  const publishedAfter = isRefresh
    ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    : undefined;

  const result = await yt.search({
    q,
    limit,
    pageToken: req.query.pageToken,
    shorts: true,
    refresh: isRefresh,
    refreshSeed: req.query.refreshSeed || req.query.refresh,
    publishedAfter,
  });

  let items = result.items;
  if (isRefresh && !req.query.pageToken) {
    items = items.filter((item) => !recentShortsIds.has(item.id));
  }

  for (const item of items) {
    recentShortsIds.add(item.id);
  }
  if (recentShortsIds.size > 300) {
    const oldestIds = [...recentShortsIds].slice(0, 150);
    for (const id of oldestIds) recentShortsIds.delete(id);
  }

  res.json(ok({ ...result, items }));
});

router.get("/channel/:id", async (req, res) => {
  if (!CHANNEL_ID.test(req.params.id)) return res.status(400).json({ success: false, message: "Noto'g'ri kanal ID" });
  res.json(ok(await yt.search({ channelId: req.params.id, order: "date", pageToken: req.query.pageToken })));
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

module.exports = router;
