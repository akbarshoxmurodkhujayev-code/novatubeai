const mongoose = require("mongoose");

const aiMemorySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  text: { type: String, required: true, trim: true, maxlength: 500 },
  category: { type: String, default: "general", maxlength: 40 }
}, { timestamps: true });

aiMemorySchema.index({ user: 1, createdAt: -1 });
aiMemorySchema.index({ user: 1, text: 1 }, { unique: true });

module.exports = mongoose.model("AIMemory", aiMemorySchema);
