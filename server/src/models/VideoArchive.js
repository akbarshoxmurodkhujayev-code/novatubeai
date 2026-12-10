const mongoose = require("mongoose");

const videoArchiveSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  videoId: { type: String, required: true },
  video: { type: Object, required: true },
  viewedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true }
}, { versionKey: false });

videoArchiveSchema.index({ user: 1, videoId: 1 }, { unique: true });
videoArchiveSchema.index({ user: 1, viewedAt: -1 });
videoArchiveSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("VideoArchive", videoArchiveSchema);
