const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  videoId: { type: String, required: true },
  reaction: { type: String, enum: ["like", "dislike"], default: "like" }
}, { timestamps: true });
schema.index({ user: 1, videoId: 1 }, { unique: true });
schema.index({ videoId: 1, reaction: 1 });
module.exports = mongoose.model("Like", schema);
