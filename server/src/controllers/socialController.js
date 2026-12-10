const Like = require("../models/Like");
const Comment = require("../models/Comment");
const Subscription = require("../models/Subscription");
const NativeShort = require("../models/NativeShort");
const { nativeId, published } = require("../services/nativeShorts");

const fail = (res, code, message) => res.status(code).json({ success: false, message });

const metaOf = async (userId, videoId) => {
  const [likes, dislikes, reaction, comments] = await Promise.all([
    Like.countDocuments({ videoId, reaction: { $ne: "dislike" } }),
    Like.countDocuments({ videoId, reaction: "dislike" }),
    Like.findOne({ user: userId, videoId }).select("reaction").lean(),
    Comment.countDocuments({ videoId })
  ]);
  return {
    likes,
    liked: Boolean(reaction) && reaction.reaction !== "dislike",
    dislikes,
    disliked: reaction?.reaction === "dislike",
    comments,
  };
};

exports.meta = async (req, res) => {
  res.json({ success: true, ...(await metaOf(req.user._id, req.params.id)) });
};

const toggleReaction = async (req, res, reaction) => {
  const filter = { user: req.user._id, videoId: req.params.id };
  const current = await Like.findOne(filter);
  if (current && (current.reaction || "like") === reaction) {
    await current.deleteOne();
  } else if (current) {
    current.reaction = reaction;
    await current.save();
  } else {
    try {
      await Like.create({ ...filter, reaction });
    } catch (e) {
      if (e.code !== 11000) throw e;
      await Like.updateOne(filter, { $set: { reaction } });
    }
  }
  res.json({ success: true, ...(await metaOf(req.user._id, req.params.id)) });
};

exports.toggleLike = (req, res) => toggleReaction(req, res, "like");
exports.toggleDislike = (req, res) => toggleReaction(req, res, "dislike");

const shapeComment = (c, me) => ({
  id: c._id,
  text: c.text,
  createdAt: c.createdAt,
  user: { id: c.user?._id, name: c.user?.name || "Foydalanuvchi", avatar: c.user?.avatar || "" },
  mine: String(c.user?._id) === String(me)
});

exports.listComments = async (req, res) => {
  const list = await Comment.find({ videoId: req.params.id }).sort({ createdAt: -1 }).limit(100).populate("user", "name avatar").lean();
  res.json({ success: true, comments: list.map((c) => shapeComment(c, req.user._id)) });
};

exports.addComment = async (req, res) => {
  const text = String(req.body.text || "").trim();
  if (!text) return fail(res, 400, "Izoh bo'sh bo'lmasin");
  if (text.length > 500) return fail(res, 400, "Izoh 500 belgidan oshmasin");
  const c = await Comment.create({ user: req.user._id, videoId: req.params.id, text });
  await c.populate("user", "name avatar");
  res.status(201).json({ success: true, comment: shapeComment(c, req.user._id) });
};

exports.deleteComment = async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.cid)) return fail(res, 400, "Noto'g'ri ID");
  const c = await Comment.findById(req.params.cid);
  if (!c) return fail(res, 404, "Izoh topilmadi");
  if (String(c.user) !== String(req.user._id) && req.user.role !== "admin") return fail(res, 403, "Bu izohni o'chira olmaysiz");
  await c.deleteOne();
  res.json({ success: true });
};

exports.mySubscriptions = async (req, res) => {
  const subs = await Subscription.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, subscriptions: subs.map((s) => ({
    channelId: s.channelId,
    channelTitle: s.channelTitle,
    channelAvatar: s.channelAvatar
  })) });
};

exports.toggleSubscription = async (req, res) => {
  const channelId = String(req.body.channelId || "");
  let channelTitle = String(req.body.channelTitle || "").slice(0, 120);
  let channelAvatar = String(req.body.channelAvatar || "").slice(0, 1000);
  const creator = nativeId.exec(channelId);
  if (!creator && !/^UC[\w-]{22}$/.test(channelId)) return fail(res, 400, "Noto'g'ri kanal ID");
  if (!creator && channelAvatar && !/^https?:\/\//i.test(channelAvatar)) return fail(res, 400, "Noto'g'ri kanal rasmi");
  const removed = await Subscription.findOneAndDelete({ user: req.user._id, channelId });
  if (removed) return res.json({ success: true, subscribed: false });
  if (creator) {
    const clip = await NativeShort.findOne({ ownerId: creator[1], ...published }).populate("ownerId", "name avatar").lean();
    if (!clip?.ownerId) return fail(res, 404, "Kanal topilmadi.");
    channelTitle = clip.ownerId.name;
    channelAvatar = clip.ownerId.avatar || "";
  }
  try {
    await Subscription.create({ user: req.user._id, channelId, channelTitle, channelAvatar });
  } catch (e) { if (e.code !== 11000) throw e; }
  res.json({ success: true, subscribed: true });
};
