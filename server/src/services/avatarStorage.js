const fs = require("node:fs/promises");
const path = require("node:path");
const { randomBytes } = require("node:crypto");

const AVATAR_PATH = "/uploads/profiles/";
const avatarDirectory = path.resolve(process.env.AVATAR_UPLOAD_DIR || path.join(__dirname, "../uploads/profiles"));
const MAX_BYTES = 350 * 1024;

function avatarImage(value) {
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  const image = Buffer.from(match[1], "base64");
  if (image.length < 12 || image.length > MAX_BYTES || image.toString("base64") !== match[1]) return null;
  if (image.readUInt16BE(0) !== 0xffd8 || image.readUInt16BE(image.length - 2) !== 0xffd9) return null;

  let sizeFound = false;
  for (let offset = 2; offset + 4 <= image.length;) {
    if (image[offset++] !== 0xff) return null;
    while (image[offset] === 0xff) offset++;
    const marker = image[offset++];
    if (offset + 2 > image.length) return null;
    const length = image.readUInt16BE(offset);
    if (length < 2 || offset + length > image.length - 2) return null;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 11) return null;
      const height = image.readUInt16BE(offset + 3);
      const width = image.readUInt16BE(offset + 5);
      if (!height || !width || height > 512 || width > 512) return null;
      sizeFound = true;
    }
    if (marker === 0xda) return sizeFound && length >= 8 && offset + length < image.length - 2 ? image : null;
    offset += length;
  }
  return null;
}

async function writeAvatar(userId, image) {
  const filename = `${userId}-${randomBytes(8).toString("hex")}.jpg`;
  await fs.mkdir(avatarDirectory, { recursive: true });
  await fs.writeFile(path.join(avatarDirectory, filename), image, { flag: "wx" });
  return filename;
}

async function removeOwnedAvatar(value, userId, origin) {
  let url;
  try { url = new URL(value, origin); } catch { return; }
  if (url.origin !== origin || !url.pathname.startsWith(AVATAR_PATH)) return;
  const filename = url.pathname.slice(AVATAR_PATH.length);
  if (!/^[a-f\d]{24}-[a-f\d]{16}\.jpg$/i.test(filename) || !filename.startsWith(`${userId}-`)) return;
  await fs.rm(path.join(avatarDirectory, filename), { force: true }).catch((error) => {
    console.warn(JSON.stringify({ event: "avatar_cleanup_failed", code: error.code }));
  });
}

module.exports = { AVATAR_PATH, avatarDirectory, avatarImage, writeAvatar, removeOwnedAvatar };
