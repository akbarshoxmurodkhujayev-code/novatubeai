const express = require("express");
const apiLimiter = require("../middleware/rateLimits");
const { protect } = require("../middleware/authMiddleware");
const {
  listConversations,
  getConversation,
  syncConversation,
  deleteConversation,
  emptyTrash
} = require("../controllers/aiConversationController");

const router = express.Router();
router.use(protect, apiLimiter({ windowMs: 60_000, limit: 120, identity: true }));
const conversationJson = express.json({ limit: "4mb", inflate: false });

router.get("/", listConversations);
router.get("/:externalId", getConversation);
router.put("/:externalId", conversationJson, syncConversation);
router.delete("/trash", emptyTrash);
router.delete("/:externalId", deleteConversation);

module.exports = router;
