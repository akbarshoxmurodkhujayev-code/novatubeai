const { createHash } = require("node:crypto");
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_SECONDS = 180;
const POSTER_TRANSFORM = "c_fill,h_480,so_0,w_270";

function storageConfig(env = process.env) {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key,
    CLOUDINARY_API_SECRET: secret, CLOUDINARY_NATIVE_SHORTS_PRESET: preset } = env;
  return /^[a-z\d_-]+$/i.test(cloud || "") && key && secret && /^[\w-]+$/.test(preset || "")
    ? { cloud, key, secret, preset } : null;
}

function signature(fields, secret) {
  return createHash("sha256").update(Object.keys(fields).sort()
    .map((key) => key + "=" + fields[key]).join("&") + secret).digest("hex");
}

const base = ({ cloud }) => "https://api.cloudinary.com/v1_1/" + cloud;
const assetPath = (id) => "novatube-native/" + id;

function uploadTicket(config, id, now) {
  // Cloudinary accepts timestamps for one hour. Backdate to authorize a 15-minute window.
  const timestamp = Math.floor(now / 1000) - 2700;
  const fields = { allowed_formats: "mp4", overwrite: "false", public_id: assetPath(id),
    timestamp, type: "authenticated", upload_preset: config.preset, eager: POSTER_TRANSFORM + "/jpg" };
  return { uploadUrl: base(config) + "/video/upload",
    fields: { ...fields, api_key: config.key, signature: signature(fields, config.secret) },
    expiresAt: new Date((timestamp + 3601) * 1000) };
}

async function providerRequest(config, path, options = {}) {
  try {
    const response = await fetch(base(config) + path, {
      ...options, redirect: "error", signal: AbortSignal.timeout(8000)
    });
    if (response.status === 404) return null;
    if (response.ok) return await response.json();
  } catch { /* Provider responses and credentials stay outside application logs. */ }
  throw Object.assign(new Error("Media storage unavailable"), { status: 503 });
}

function readAsset(config, id) {
  return providerRequest(config, "/resources/video/authenticated/" + encodeURIComponent(assetPath(id)) + "?media_metadata=true", {
    headers: { Authorization: "Basic " + Buffer.from(config.key + ":" + config.secret).toString("base64") }
  });
}

async function deleteAsset(config, id) {
  const fields = { invalidate: "true", public_id: assetPath(id), timestamp: Math.floor(Date.now() / 1000), type: "authenticated" };
  const response = await providerRequest(config, "/video/destroy", {
    method: "POST", body: new URLSearchParams({ ...fields, api_key: config.key, signature: signature(fields, config.secret) })
  });
  if (response?.result !== "ok" && response?.result !== "not found") {
    throw Object.assign(new Error("Media deletion unconfirmed"), { status: 503 });
  }
}

function validateAsset(asset, id) {
  return asset?.public_id === assetPath(id) && asset.resource_type === "video" &&
    asset.type === "authenticated" && asset.format === "mp4" && asset.video?.codec === "h264" &&
    (!asset.audio?.codec || asset.audio.codec === "aac") &&
    Number.isInteger(asset.bytes) && asset.bytes > 0 && asset.bytes <= MAX_BYTES &&
    Number.isFinite(asset.duration) && asset.duration > 0 && asset.duration <= MAX_SECONDS &&
    Number.isInteger(asset.width) && asset.width >= 144 && asset.width <= 2160 &&
    Number.isInteger(asset.height) && asset.height > asset.width && asset.height <= 3840;
}

function playbackUrl(config, id, { poster = false, now = Date.now() } = {}) {
  const timestamp = Math.floor(now / 1000);
  const fields = { public_id: assetPath(id), format: poster ? "jpg" : "mp4", type: "authenticated", timestamp,
    expires_at: timestamp + 1800, ...(poster ? { transformation: POSTER_TRANSFORM } : {}) };
  const query = new URLSearchParams({ ...fields, api_key: config.key, signature: signature(fields, config.secret) });
  return base(config) + "/video/download?" + query;
}

module.exports = { MAX_BYTES, MAX_SECONDS, storageConfig, uploadTicket, readAsset, deleteAsset, validateAsset, playbackUrl };
