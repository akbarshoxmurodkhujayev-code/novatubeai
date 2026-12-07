const AIConversation = require("../models/AIConversation");
const { pageFilter, splitPage } = require("../utils/cursorPage");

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
  const cursor = pageFilter(req.query.cursor, "clientUpdatedAt");
  const query = cursor ? { $and: [filter, cursor] } : filter;
  const size = 20;
  const rows = await AIConversation.find(query)
    .select("externalId scope title category messages pinned archived deletedAt clientCreatedAt clientUpdatedAt")
    .sort({ clientUpdatedAt: -1, _id: -1 }).limit(size + 1).lean();
  const { items, nextCursor } = splitPage(rows, "clientUpdatedAt", size);
  res.json({ success: true, conversations: items.map(toClient), nextCursor });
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
    clientUpdatedAt: new Date(Math.min(parseDate(updatedAt, now).getTime(), now.getTime() + 60_000))
  };
  const owner = { user: req.user._id, externalId };
  let conversation;
  try {
    conversation = await AIConversation.findOneAndUpdate(
      { ...owner, clientUpdatedAt: { $lte: data.clientUpdatedAt } },
      { $set: data, $setOnInsert: owner },
      { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    conversation = await AIConversation.findOne(owner);
    if (!conversation) throw error;
  }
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
