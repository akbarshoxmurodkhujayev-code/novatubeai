const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  channelId: { type: String, required: true },
  channelTitle: { type: String, default: "", maxlength: 120 },
  channelAvatar: { type: String, default: "", maxlength: 1000 }
}, { timestamps: true });
schema.index({ user: 1, channelId: 1 }, { unique: true });
module.exports = mongoose.model("Subscription", schema);
