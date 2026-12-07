const AIConversation = require("../models/AIConversation");

const categories = new Set(["Programming", "Education", "YouTube", "Translation", "Technology", "General"]);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function toClient(conversation) {
  return {
    id: conversation.externalId,
    scope: conversation.scope,
    title: conversation.title,
    category: conversation.category,
    messages: conversation.messages,
    pinned: conversation.pinned,
    archived: conversation.archived,
    deletedAt: conversation.deletedAt ? conversation.deletedAt.getTime() : null,
    createdAt: conversation.clientCreatedAt.getTime(),
    updatedAt: conversation.clientUpdatedAt.getTime()
  };
}

function parseDate(value, fallback) {
  const date = value ? new Date(value) : fallback;
  return Number.isNaN(date.getTime()) ? fallback : date;
}

async function listConversations(req, res) {
  const filter = { user: req.user._id };
  if (req.query.view === "archive") filter.archived = true, filter.deletedAt = null;
  else if (req.query.view === "trash") filter.deletedAt = { $ne: null };
  else if (req.query.view !== "all") filter.archived = false, filter.deletedAt = null;

  const search = String(req.query.search || "").trim().slice(0, 100);
  if (search) {
    const matcher = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ title: matcher }, { "messages.content": matcher }];
  }
  const conversations = await AIConversation.find(filter).sort({ clientUpdatedAt: -1 }).limit(200).lean();
  res.json({ success: true, conversations: conversations.map(toClient) });
}

async function getConversation(req, res) {
  const conversation = await AIConversation.findOne({ user: req.user._id, externalId: req.params.externalId }).lean();
  if (!conversation) return res.status(404).json({ success: false, message: "Suhbat topilmadi." });
  return res.json({ success: true, conversation: toClient(conversation) });
}

async function syncConversation(req, res) {
  const { externalId } = req.params;
  const { scope, title, category, messages, pinned, archived, deletedAt, createdAt, updatedAt } = req.body || {};
  if (!externalId || externalId.length > 100 || !Array.isArray(messages) || messages.length > 50) {
    return res.status(400).json({ success: false, message: "Suhbat ma’lumotlari noto‘g‘ri." });
  }
  const safeMessages = [];
  for (const message of messages) {
    if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string" || message.content.length > 12000) {
      return res.status(400).json({ success: false, message: "Xabar ma’lumotlari noto‘g‘ri." });
    }
    safeMessages.push({
      role: message.role,
      content: message.content,
      createdAt: parseDate(message.createdAt, new Date()),
      feedback: ["up", "down"].includes(message.feedback) ? message.feedback : null
    });
  }

  const now = new Date();
  const data = {
    scope: typeof scope === "string" ? scope.slice(0, 120) : "general",
    title: typeof title === "string" && title.trim() ? title.trim().slice(0, 120) : "Yangi suhbat",
    category: categories.has(category) ? category : "General",
    messages: safeMessages,
    pinned: pinned === true,
    archived: archived === true,
    deletedAt: deletedAt ? parseDate(deletedAt, now) : null,
    clientCreatedAt: parseDate(createdAt, now),
    clientUpdatedAt: parseDate(updatedAt, now)
  };
  const conversation = await AIConversation.findOneAndUpdate(
    { user: req.user._id, externalId },
    { $set: data, $setOnInsert: { user: req.user._id, externalId } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return res.json({ success: true, conversation: toClient(conversation) });
}

async function deleteConversation(req, res) {
  const conversation = await AIConversation.findOneAndDelete({ user: req.user._id, externalId: req.params.externalId });
  if (!conversation) return res.status(404).json({ success: false, message: "Suhbat topilmadi." });
  return res.json({ success: true });
}

async function emptyTrash(req, res) {
  const result = await AIConversation.deleteMany({ user: req.user._id, deletedAt: { $ne: null } });
  return res.json({ success: true, deletedCount: result.deletedCount });
}

module.exports = {
  listConversations,
  getConversation,
  syncConversation,
  deleteConversation,
  emptyTrash
};
