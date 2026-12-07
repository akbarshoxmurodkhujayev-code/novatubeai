const assert = require("node:assert/strict");
const { test } = require("node:test");
const readOpenRouterStream = require("../src/services/openRouterStream");
const { pageFilter, splitPage } = require("../src/utils/cursorPage");
const { avatarImage } = require("../src/services/avatarStorage");

test("OpenRouter SSE parser handles split UTF-8 tokens, comments, and a terminal event", async () => {
  const wire = Buffer.from(': processing\r\ndata: {"choices":[{"delta":{"content":"O‘zbek"}}]}\r\n\r\ndata: [DONE]\r\n');
  const offset = wire.indexOf(Buffer.from("‘")) + 1;
  const deltas = [];
  async function* chunks() {
    yield wire.subarray(0, offset);
    yield wire.subarray(offset);
  }
  const answer = await readOpenRouterStream(chunks(), (delta) => deltas.push(delta));
  assert.equal(answer, "O‘zbek");
  assert.deepEqual(deltas, ["O‘zbek"]);
});

test("SSE rejects a stream that ends without its completion event", async () => {
  async function* chunks() {
    yield Buffer.from('data: {"choices":[{"delta":{"content":"partial"}}]}\n');
  }
  await assert.rejects(readOpenRouterStream(chunks(), () => {}), /closed early/);
});

test("cursor contains the timestamp and tie-breaker of the last included row", () => {
  const updatedAt = new Date(1796601600000);
  const _id = "5d9b8eb9da194c70b205d652";
  const page = splitPage([{ updatedAt, _id }, { updatedAt, _id: "5d9b8eb9da194c70b205d651" }], "updatedAt", 1);
  const filter = pageFilter(page.nextCursor, "updatedAt");
  assert.equal(filter.$or[0].updatedAt.$lt.getTime(), updatedAt.getTime());
  assert.equal(filter.$or[1]._id.$lt.toHexString(), _id);
  assert.throws(() => pageFilter("invalid", "updatedAt"), { status: 400 });
});

test("avatar rejects a JPEG prefix alone and accepts a real JPEG", () => {
  const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8qqKKKAP/2Q==", "base64");
  assert.deepEqual(avatarImage(`data:image/jpeg;base64,${jpeg.toString("base64")}`), jpeg);
  assert.equal(avatarImage("data:image/jpeg;base64,/9j/AAAA"), null);
});
