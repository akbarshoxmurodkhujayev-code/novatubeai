const express = require("express");
const apiLimiter = require("../middleware/rateLimits");
const generationGuard = require("../middleware/generationGuard");
const { protect } = require("../middleware/authMiddleware");
const { chat, getCapabilities } = require("../controllers/aiController");
const tools = require("../controllers/aiToolsController");
const memory = require("../controllers/aiMemoryController");

const router = express.Router();
router.use(protect);

const aiLimiter = apiLimiter({ windowMs: 15 * 60 * 1000, limit: 40, identity: true });
const attachmentJson = express.json({ limit: "4800kb", inflate: false });
const itemJson = express.json({ limit: "128kb", inflate: false });
const memoryJson = express.json({ limit: "8kb", inflate: false });

router.post("/chat", aiLimiter, attachmentJson, generationGuard, chat);
router.get("/capabilities", getCapabilities);
router.post("/tools", aiLimiter, attachmentJson, generationGuard, tools.runTool);
router.get("/items", tools.listItems);
router.post("/items", itemJson, tools.createItem);
router.patch("/items/:id", itemJson, tools.updateItem);
router.delete("/items/:id", tools.deleteItem);
router.get("/memory", memory.list);
router.post("/memory", aiLimiter, memoryJson, memory.create);
router.patch("/memory/:id", aiLimiter, memoryJson, memory.update);
router.delete("/memory/:id", aiLimiter, memory.remove);
router.delete("/memory", aiLimiter, memory.clear);

module.exports = router;
