const AIMemory = require("../models/AIMemory");

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const isMongoId = (id) => /^[a-f\d]{24}$/i.test(id);

exports.list = async (req, res) => {
  const items = await AIMemory.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100).lean();
  return res.json({ success: true, items });
};

exports.create = async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const category = typeof req.body?.category === "string" ? req.body.category.trim().slice(0, 40) : "general";
  if (!text || text.length > 500) return fail(res, 400, "Xotira matni 1–500 belgi bo‘lishi kerak.");
  try {
    const item = await AIMemory.create({ user: req.user._id, text, category });
    return res.status(201).json({ success: true, item });
  } catch (error) {
    if (error.code === 11000) return fail(res, 409, "Bu xotira allaqachon saqlangan.");
    throw error;
  }
};

exports.update = async (req, res) => {
  if (!isMongoId(req.params.id)) return fail(res, 400, "Xotira ID noto‘g‘ri.");
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const category = typeof req.body?.category === "string" ? req.body.category.trim().slice(0, 40) : undefined;
  if (!text || text.length > 500) return fail(res, 400, "Xotira matni 1–500 belgi bo‘lishi kerak.");
  const updates = { text };
  if (category !== undefined) updates.category = category;
  try {
    const item = await AIMemory.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!item) return fail(res, 404, "Xotira topilmadi.");
    return res.json({ success: true, item });
  } catch (error) {
    if (error.code === 11000) return fail(res, 409, "Bu xotira allaqachon saqlangan.");
    throw error;
  }
};

exports.remove = async (req, res) => {
  if (!isMongoId(req.params.id)) return fail(res, 400, "Xotira ID noto‘g‘ri.");
  const item = await AIMemory.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!item) return fail(res, 404, "Xotira topilmadi.");
  return res.json({ success: true });
};

exports.clear = async (req, res) => {
  const result = await AIMemory.deleteMany({ user: req.user._id });
  return res.json({ success: true, deletedCount: result.deletedCount });
};
