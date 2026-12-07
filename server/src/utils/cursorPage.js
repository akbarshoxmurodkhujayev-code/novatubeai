const ObjectId = require("mongoose").Types.ObjectId;

function pageFilter(value, field) {
  if (!value) return null;
  const match = typeof value === "string" && /^(\d{1,15}):([a-f\d]{24})$/i.exec(value);
  const date = match && new Date(Number(match[1]));
  if (!match || Number.isNaN(date.getTime())) {
    const error = new Error("Invalid page cursor");
    error.status = 400;
    throw error;
  }
  return { $or: [{ [field]: { $lt: date } }, { [field]: date, _id: { $lt: new ObjectId(match[2]) } }] };
}

function splitPage(rows, field, size) {
  const items = rows.slice(0, size);
  const last = items.at(-1);
  const nextCursor = rows.length > size ? `${last[field].getTime()}:${last._id}` : null;
  return { items, nextCursor };
}

module.exports = { pageFilter, splitPage };
