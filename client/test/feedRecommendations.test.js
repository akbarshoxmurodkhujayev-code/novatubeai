import assert from "node:assert/strict";
import { test } from "node:test";
import { orderFeed, readFeedHistory, rememberFeedItems } from "../src/utils/feedRecommendations.js";

test("a small exhausted pool serves distinct videos and uses fresh candidates first", () => {
  const a = { id: "a", channelId: "1" };
  const b = { id: "b", channelId: "2" };
  const c = { id: "c", channelId: "3" };
  assert.deepEqual(orderFeed([a, a, b, c], ["a", "b"], ["1"], () => 0.5).map(({ id }) => id), ["c", "a", "b"]);
  assert.deepEqual(orderFeed([a, b], ["a", "b"], ["1"], () => 0.5).map(({ id }) => id), ["b", "a"]);
});

test("recent IDs are bounded and separate by signed-in user and feed", () => {
  const map = new Map();
  const storage = { getItem: (key) => map.get(key), setItem: (key, value) => map.set(key, value) };
  rememberFeedItems("u:shorts", [{ id: "short" }], storage);
  rememberFeedItems("u:home", Array.from({ length: 250 }, (_, id) => ({ id: String(id) })), storage);
  assert.equal(readFeedHistory("u:home", storage).length, 200);
  assert.deepEqual(readFeedHistory("u:shorts", storage), ["short"]);
  assert.deepEqual(readFeedHistory("other:home", storage), []);
});
