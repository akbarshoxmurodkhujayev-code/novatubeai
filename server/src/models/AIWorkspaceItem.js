const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  kind: { type: String, enum: ["plan", "document", "presentation", "quiz", "flashcards", "summary", "study", "research"], required: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  content: { type: String, required: true, maxlength: 50000 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

itemSchema.index({ user: 1, kind: 1, updatedAt: -1 });

module.exports = mongoose.model("AIWorkspaceItem", itemSchema);
