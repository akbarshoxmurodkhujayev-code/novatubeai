const assert = require("node:assert/strict");
const { test } = require("node:test");
const youtube = require("../src/services/youtube");
const router = require("../src/routes/ytRoutes");

const channelId = "UC" + "a".repeat(22);
const video = (id, embeddable = true) => ({
  id,
  snippet: { title: id, channelId, channelTitle: "Test", thumbnails: {} },
  contentDetails: { duration: "PT30S" },
  status: { embeddable },
});

function mockYouTube(t, respond) {
  const previousKey = process.env.YOUTUBE_API_KEY;
  process.env.YOUTUBE_API_KEY = "local-test-key";
  t.after(() => {
    if (previousKey === undefined) delete process.env.YOUTUBE_API_KEY;
    else process.env.YOUTUBE_API_KEY = previousKey;
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    assert.ok(options.signal instanceof AbortSignal);
    const params = Object.fromEntries(url.searchParams);
    delete params.key;
    const endpoint = url.pathname.split("/").at(-1);
    calls.push({ endpoint, params });
    return Response.json(await respond(endpoint, params, options.signal));
  });
  return calls;
}

test("Shorts keeps upstream filters across pages and shares cached results across refreshes", async (t) => {
  const calls = mockYouTube(t, (endpoint, params) => {
    if (endpoint === "search") {
      return {
        items: [{ id: { videoId: params.pageToken ? "second" : "first" }, snippet: { channelId } }],
        nextPageToken: params.pageToken ? undefined : "next",
      };
    }
    if (endpoint === "videos") return { items: [video(params.id)] };
    return { items: [{ id: channelId }] };
  });
  const handler = router.stack.find((layer) => layer.route?.path === "/shorts").route.stack.at(-1).handle;
  const getShorts = async (query) => {
    let result;
    await handler({ query }, { json(data) { result = data; } });
    return result;
  };

  const first = await getShorts({ refresh: "1796601600000-session-a" });
  const sameDay = await getShorts({ refresh: "1796601601000-session-b" });
  const secondPage = await getShorts({ refresh: "1796601600000-session-a", pageToken: first.nextPageToken });
  assert.equal(first.items[0].id, "first");
  assert.equal(sameDay.items[0].id, "first");
  assert.equal(secondPage.items[0].id, "second");

  const [firstSearch, secondSearch, ...extra] = calls.filter(({ endpoint }) => endpoint === "search");
  assert.deepEqual(extra, []);
  const { pageToken, ...secondParams } = secondSearch.params;
  assert.equal(pageToken, "next");
  assert.ok(firstSearch.params.publishedAfter);
  assert.deepEqual(secondParams, firstSearch.params);
});

test("channel uploads share channel metadata and preserve playable playlist order", async (t) => {
  const calls = mockYouTube(t, (endpoint) => {
    if (endpoint === "channels") return { items: [{
      id: channelId,
      snippet: { title: "Test", thumbnails: { default: { url: "avatar" } } },
      contentDetails: { relatedPlaylists: { uploads: "uploads" } },
    }] };
    if (endpoint === "playlistItems") return {
      items: ["one", "missing", "blocked", "two"].map((videoId) => ({ contentDetails: { videoId } })),
      nextPageToken: "next-channel",
    };
    assert.equal(endpoint, "videos");
    return { items: [video("two"), video("blocked", false), video("one")] };
  });

  const [feed, stats] = await Promise.all([
    youtube.getChannelUploads(channelId, "page-channel"),
    youtube.getChannelStats(channelId),
  ]);
  assert.deepEqual(feed.items.map(({ id }) => id), ["one", "two"]);
  assert.equal(feed.items[0].channelAvatar, "avatar");
  assert.equal(stats.avatar, "avatar");
  assert.equal(feed.nextPageToken, "next-channel");
  assert.deepEqual(calls.map(({ endpoint }) => endpoint), ["channels", "playlistItems", "videos"]);
  assert.equal(calls[1].params.pageToken, "page-channel");
});

test("a timed-out upstream request can be retried", async (t) => {
  const timeout = t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort());
  const calls = mockYouTube(t, (_, __, signal) => {
    signal.throwIfAborted();
    return { items: [{ statistics: { viewCount: "7" } }] };
  });
  await assert.rejects(youtube.getVideoStats("timeout-test"), { status: 504 });
  timeout.mock.restore();
  assert.equal((await youtube.getVideoStats("timeout-test")).views, 7);
  assert.equal(calls.length, 2);
});
