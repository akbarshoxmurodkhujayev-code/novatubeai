const NativeShort = require("../models/NativeShort");
const nativeId = /^native-([a-f0-9]{24})$/;
const videoId = /^(?:[\w-]{11}|native-[a-f0-9]{24})$/;
const published = { visibility: "published", processingStatus: "ready", moderationStatus: "approved" };

function shapeNative(clip) {
  return {
    id: "native-" + clip._id, title: clip.title, description: clip.description, hashtags: clip.hashtags,
    thumb: clip.thumbnailUrl, duration: clip.duration, width: clip.width, height: clip.height,
    channelId: "native-" + (clip.ownerId?._id || clip.ownerId),
    channelTitle: clip.ownerId?.name || "NovaTube AI", channelAvatar: clip.ownerId?.avatar || "",
    publishedAt: clip.publishedAt
  };
}

function findPublished(id) {
  return NativeShort.findOne({ _id: id, ...published }).populate("ownerId", "name avatar").lean()
    .then((clip) => clip?.ownerId ? clip : null);
}

module.exports = { nativeId, videoId, published, shapeNative, findPublished };
