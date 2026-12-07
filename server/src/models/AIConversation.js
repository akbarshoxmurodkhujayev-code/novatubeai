const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema({
  role: { type: String, enum: ["user", "assistant"], required: true },
  content: { type: String, required: true, maxlength: 12000 },
  createdAt: { type: Date, default: Date.now },
  feedback: { type: String, enum: ["up", "down", null], default: null }
}, { _id: false });

const aiConversationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  externalId: { type: String, required: true, maxlength: 100 },
  scope: { type: String, default: "general", maxlength: 120 },
  title: { type: String, default: "Yangi suhbat", maxlength: 120 },
  category: { type: String, enum: ["Programming", "Education", "YouTube", "Translation", "Technology", "General"], default: "General" },
  messages: { type: [messageSchema], default: [] },
  pinned: { type: Boolean, default: false },
  archived: { type: Boolean, default: false },
  deletedAt: { type: Date, default: null },
  clientCreatedAt: { type: Date, default: Date.now },
  clientUpdatedAt: { type: Date, default: Date.now }
}, { timestamps: true });

aiConversationSchema.index({ user: 1, externalId: 1 }, { unique: true });
aiConversationSchema.index({ user: 1, archived: 1, deletedAt: 1, clientUpdatedAt: -1 });
aiConversationSchema.index({ title: "text", "messages.content": "text" });

module.exports = mongoose.model("AIConversation", aiConversationSchema);
