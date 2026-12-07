const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  videoId: { type: String, required: true, index: true },
  text: { type: String, required: true, trim: true, maxlength: 500 }
}, { timestamps: true });
schema.index({ videoId: 1, createdAt: -1 });
schema.index({ createdAt: -1, _id: -1 });
module.exports = mongoose.model("Comment", schema);
