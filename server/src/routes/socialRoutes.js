const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const c = require("../controllers/socialController");
const archive = require("../controllers/videoArchiveController");
const { videoId, nativeId, findPublished } = require("../services/nativeShorts");

const router = express.Router();
router.use(protect);

router.param("id", (req, res, next, id) =>
  videoId.test(id) ? next() : res.status(400).json({ success: false, message: "Noto'g'ri video ID" })
);

router.get("/history", archive.list);
router.post("/history", archive.record);
router.delete("/history", archive.clear);
router.delete("/history/:id", archive.remove);

router.use("/videos/:id", async (req, res, next) => {
  const match = nativeId.exec(req.params.id);
  if (!match || await findPublished(match[1])) return next();
  res.status(404).json({ success: false, message: "Video topilmadi." });
});
router.get("/videos/:id/meta", c.meta);
router.post("/videos/:id/like", c.toggleLike);
router.post("/videos/:id/dislike", c.toggleDislike);
router.get("/videos/:id/comments", c.listComments);
router.post("/videos/:id/comments", c.addComment);
router.delete("/comments/:cid", c.deleteComment);
router.get("/subscriptions", c.mySubscriptions);
router.post("/subscriptions/toggle", c.toggleSubscription);

module.exports = router;
