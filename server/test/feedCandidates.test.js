const assert = require("node:assert/strict");
const { test } = require("node:test");
const { getFeedCandidates } = require("../src/services/feedCandidates");

test("ten refreshes per feed mix mock YouTube candidates without repeated pages or quota calls", async (t) => {
  const { orderFeed, readFeedHistory, rememberFeedItems } = await import("../../client/src/utils/feedRecommendations.js");
  const calls = [];
  const idsByQuery = new Map();
  let quotaExceeded = false;
  const clock = t.mock.method(Date, "now");
  const now = Date.now();
  const previous = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = "mock-feed-key";
  t.after(() => {
    if (previous === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = previous;
  });

  const video = (id) => {
    const number = Number(id.split("-").at(-1));
    return {
      id, snippet: {
        title: id, channelId: "mock-channel-" + number % 14, channelTitle: "Test", categoryId: String(number % 6),
        thumbnails: { default: { url: "https://example.test/thumb.jpg" } }
      }, contentDetails: { duration: "PT40S" }
    };
  };
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    const endpoint = url.pathname.split("/").at(-1);
    const params = url.searchParams;
    calls.push(endpoint);
    if (quotaExceeded) return Response.json({ error: { errors: [{ reason: "quotaExceeded" }] } }, { status: 403 });
    if (endpoint === "channels") return Response.json({ items: [] });
    if (endpoint === "videos" && params.has("chart")) {
      const category = params.get("videoCategoryId") || "all";
      return Response.json({ items: Array.from({ length: 32 }, (_, i) => video("h-" + category + "-" + i)) });
    }
    if (endpoint === "search") {
      const query = params.get("q");
      if (!idsByQuery.has(query)) idsByQuery.set(query, idsByQuery.size);
      const index = idsByQuery.get(query);
      const page = params.has("pageToken") ? 1 : 0;
      const items = Array.from({ length: 38 }, (_, i) => {
        const item = video("s-" + index + "-" + (page * 38 + i));
        return { id: { videoId: item.id }, snippet: item.snippet };
      });
      return Response.json({ items, ...(page ? {} : { nextPageToken: "next" }) });
    }
    assert.equal(endpoint, "videos");
    return Response.json({ items: params.get("id").split(",").map(video) });
  });

  const results = {};
  const map = new Map();
  const storage = { getItem: (key) => map.get(key), setItem: (key, value) => map.set(key, value) };
  for (const [kind, size] of [["home", 16], ["shorts", 12]]) {
    clock.mock.mockImplementation(() => now);
    const [pool, concurrent] = await Promise.all([getFeedCandidates(kind), getFeedCandidates(kind)]);
    assert.strictEqual(pool, concurrent);
    const initialCalls = calls.length;
    const seen = new Set();
    let duplicates = 0;
    let repeats = 0;
    const channels = new Set();
    const key = "fixture:" + kind;
    for (let iteration = 0; iteration < 10; iteration++) {
      clock.mock.mockImplementation(() => now + 5000 * iteration);
      const { items } = await getFeedCandidates(kind);
      const feed = orderFeed(items, readFeedHistory(key, storage), ["mock-channel-3"]).slice(0, size);
      duplicates += feed.length - new Set(feed.map(({ id }) => id)).size;
      for (const { id, channelId } of feed) {
        if (seen.has(id)) repeats++;
        seen.add(id);
        channels.add(channelId);
      }
      rememberFeedItems(key, feed, storage);
    }
    assert.equal(duplicates, 0);
    assert.equal(repeats, 0);
    assert.equal(seen.size, 10 * size);
    assert.equal(calls.length, initialCalls);
    results[kind] = { candidates: pool.items.length, unique: seen.size, channels: channels.size, duplicates, repeats };
  }
  const upstream = Object.fromEntries(["videos", "search", "channels"].map((name) => [name, calls.filter((call) => call === name).length]));
  assert.equal(upstream.search, 4);
  t.diagnostic(JSON.stringify({ ...results, upstream, upstreamCallsOnRefresh: 0 }));

  quotaExceeded = true;
  clock.mock.mockImplementation(() => now + 121 * 60_000);
  const stale = await getFeedCandidates("shorts");
  assert.equal(stale.stale, true);
  assert.equal(stale.items.length, results.shorts.candidates);
  const before = calls.length;
  await getFeedCandidates("shorts");
  assert.equal(calls.length, before);
});
