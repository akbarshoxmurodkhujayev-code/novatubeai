const User = require("../models/User");
const { pageFilter, splitPage } = require("../utils/cursorPage");
const Like = require("../models/Like");
const Comment = require("../models/Comment");
const Subscription = require("../models/Subscription");
const AIConversation = require("../models/AIConversation");
const AIMemory = require("../models/AIMemory");
const AIWorkspaceItem = require("../models/AIWorkspaceItem");

const fail = (res, code, message) => res.status(code).json({ success: false, message });
const isId = (id) => /^[a-f\d]{24}$/i.test(id);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const USER_FIELDS = "name email role isActive lastLogin createdAt";

exports.stats = async (req, res) => {
  const [users, blocked, comments, likes, subscriptions, latest] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isActive: false }),
    Comment.countDocuments(),
    Like.countDocuments({ reaction: { $ne: "dislike" } }),
    Subscription.countDocuments(),
    User.find().sort({ createdAt: -1 }).limit(5).select("name email role createdAt").lean()
  ]);
  res.json({ success: true, stats: { users, blocked, comments, likes, subscriptions, latest } });
};

exports.listUsers = async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const filter = q ? { $or: [{ name: new RegExp(escapeRe(q), "i") }, { email: new RegExp(escapeRe(q), "i") }] } : {};
  const cursor = pageFilter(req.query.cursor, "createdAt");
  const size = 40;
  const rows = await User.find(cursor ? { $and: [filter, cursor] } : filter)
    .sort({ createdAt: -1, _id: -1 }).limit(size + 1).select(USER_FIELDS).lean();
  const { items: users, nextCursor } = splitPage(rows, "createdAt", size);
  res.json({ success: true, users, nextCursor });
};

exports.updateUser = async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) return fail(res, 400, "Noto'g'ri ID");
  if (String(req.user._id) === id.toLowerCase()) return fail(res, 400, "O'zingizning hisobingizni o'zgartira olmaysiz");

  const update = {};
  if (typeof req.body.isActive === "boolean") update.isActive = req.body.isActive;
  if (["user", "admin"].includes(req.body.role)) update.role = req.body.role;
  if (!Object.keys(update).length) return fail(res, 400, "O'zgartirish uchun maydon yo'q");

  const user = await User.findByIdAndUpdate(id, { $set: update, $inc: { authVersion: 1 } }, { returnDocument: "after", runValidators: true }).select(USER_FIELDS).lean();
  if (!user) return fail(res, 404, "Foydalanuvchi topilmadi");
  res.json({ success: true, user });
};

exports.deleteUser = async (req, res) => {
  const { id } = req.params;
  if (!isId(id)) return fail(res, 400, "Noto'g'ri ID");
  if (String(req.user._id) === id.toLowerCase()) return fail(res, 400, "O'zingizning hisobingizni o'chira olmaysiz");
  const user = await User.findByIdAndDelete(id);
  if (!user) return fail(res, 404, "Foydalanuvchi topilmadi");
  await Promise.all([
    Like.deleteMany({ user: id }),
    Comment.deleteMany({ user: id }),
    Subscription.deleteMany({ user: id }),
    AIConversation.deleteMany({ user: id }),
    AIMemory.deleteMany({ user: id }),
    AIWorkspaceItem.deleteMany({ user: id }),
  ]);
  res.json({ success: true });
};

exports.listComments = async (req, res) => {
  const cursor = pageFilter(req.query.cursor, "createdAt");
  const size = 40;
  const rows = await Comment.find(cursor || {}).select("user text videoId createdAt")
    .sort({ createdAt: -1, _id: -1 }).limit(size + 1).populate("user", "name email").lean();
  const { items: list, nextCursor } = splitPage(rows, "createdAt", size);
  res.json({
    success: true,
    nextCursor,
    comments: list.map((c) => ({ id: c._id, text: c.text, videoId: c.videoId, createdAt: c.createdAt, user: c.user ? { name: c.user.name, email: c.user.email } : null }))
  });
};

exports.deleteComment = async (req, res) => {
  if (!isId(req.params.id)) return fail(res, 400, "Noto'g'ri ID");
  const c = await Comment.findByIdAndDelete(req.params.id);
  if (!c) return fail(res, 404, "Izoh topilmadi");
  res.json({ success: true });
};
