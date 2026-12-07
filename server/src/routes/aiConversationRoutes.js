const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  listConversations,
  getConversation,
  syncConversation,
  deleteConversation,
  emptyTrash
} = require("../controllers/aiConversationController");

const router = express.Router();
router.use(protect);

router.get("/", listConversations);
router.get("/:externalId", getConversation);
router.put("/:externalId", syncConversation);
router.delete("/trash", emptyTrash);
router.delete("/:externalId", deleteConversation);

module.exports = router;
