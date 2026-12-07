const express = require("express");
const { protect, adminOnly } = require("../middleware/authMiddleware");
const c = require("../controllers/adminController");

const router = express.Router();
router.use(protect, adminOnly);

router.get("/stats", c.stats);
router.get("/users", c.listUsers);
router.patch("/users/:id", c.updateUser);
router.delete("/users/:id", c.deleteUser);
router.get("/comments", c.listComments);
router.delete("/comments/:id", c.deleteComment);

module.exports = router;
