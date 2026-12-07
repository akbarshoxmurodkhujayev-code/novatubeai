const express = require("express");
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authMiddleware");
const { chat, getCapabilities } = require("../controllers/aiController");
const tools = require("../controllers/aiToolsController");
const memory = require("../controllers/aiMemoryController");

const router = express.Router();
router.use(protect);

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  keyGenerator: (req) => String(req.user._id),
  message: { success: false, message: "Juda ko'p savol. Bir necha daqiqadan keyin davom eting." }
});

router.post("/chat", aiLimiter, chat);
router.get("/capabilities", getCapabilities);
router.post("/tools", aiLimiter, tools.runTool);
router.get("/items", tools.listItems);
router.post("/items", tools.createItem);
router.patch("/items/:id", tools.updateItem);
router.delete("/items/:id", tools.deleteItem);
router.get("/memory", memory.list);
router.post("/memory", aiLimiter, memory.create);
router.patch("/memory/:id", aiLimiter, memory.update);
router.delete("/memory/:id", aiLimiter, memory.remove);
router.delete("/memory", aiLimiter, memory.clear);

module.exports = router;
