const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, maxlength: 120 },
  description: { type: String, maxlength: 600 },
  hashtags: [String],
  rights: { type: String, enum: ["owned", "licensed"], required: true },
  rightsReference: String,
  mediaUrl: String,
  thumbnailUrl: { type: String, default: "" },
  duration: { type: Number, min: 0, max: 180 },
  width: { type: Number, min: 1, max: 2160 },
  height: { type: Number, min: 1, max: 3840 },
  bytes: { type: Number, min: 1 },
  slot: { type: Number, required: true, min: 0, max: 47, unique: true },
  uploadExpiresAt: { type: Date, required: true },
  visibility: { type: String, enum: ["draft", "published"], default: "draft" },
  processingStatus: { type: String, enum: ["pending", "ready", "rejected", "deleting"], default: "pending" },
  moderationStatus: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  publishedAt: Date
}, { timestamps: true });
schema.index({ visibility: 1, processingStatus: 1, moderationStatus: 1, publishedAt: -1, _id: -1 });
module.exports = mongoose.model("NativeShort", schema);
