const yt = require("./youtube");

const homeTopics = new Map([
  ["music", "musiqa"], ["gaming", "gaming o'yin"], ["sports", "sport"],
  ["tech", "texnologiya yangiliklari"], ["learning", "ta'lim darslik"],
  ["film", "kino treyler"], ["travel", "sayohat vlog"]
]);
const shortTopics = [
  "funny", "music", "gaming", "sport", "technology", "travel",
  "education", "science", "food", "pets", "comedy", "daily life"
];
const maxCandidates = 220;
const staleWindow = 24 * 60 * 60_000;
const retryDelay = 10 * 60_000;
const pools = new Map();

function sourcesFor(kind, topic) {
  if (kind === "shorts") {
    const day = Math.floor(Date.now() / 86_400_000);
    return [0, 4, 8].map((offset) => {
      const name = shortTopics[(day + offset) % shortTopics.length];
      return (pageToken) => yt.search({ q: name + " #shorts", shorts: true, limit: 50, order: "relevance", pageToken });
    });
  }
  if (topic) return [(pageToken) => yt.search({ q: homeTopics.get(topic), limit: 50, pageToken })];
  return [undefined, "10", "17", "20", "28"].map((categoryId) =>
    (pageToken) => yt.trending({ limit: 50, categoryId, pageToken }));
}

async function buildPool(kind, topic) {
  const sources = sourcesFor(kind, topic);
  const first = await Promise.allSettled(sources.map((source) => source()));
  const items = new Map();
  function merge(result) {
    for (const item of result.items) {
      if (!items.has(item.id)) items.set(item.id, item);
    }
  }
  for (const page of first) if (page.status === "fulfilled") merge(page.value);
  const minimum = kind === "shorts" ? 120 : topic ? 65 : 150;
  if (items.size < minimum) {
    const index = first.findIndex((page) => page.status === "fulfilled" && page.value.nextPageToken);
    if (index !== -1) {
      try { merge(await sources[index](first[index].value.nextPageToken)); }
      catch (error) { if (!items.size) throw error; }
    }
  }
  if (!items.size && first.some((entry) => entry.status === "rejected")) {
    throw first.find((entry) => entry.status === "rejected").reason;
  }
  return [...items.values()].slice(0, maxCandidates);
}

function getFeedCandidates(kind, topic = "") {
  const key = kind + ":" + topic;
  const now = Date.now();
  const pool = pools.get(key) || { items: [], lastSuccess: 0, nextAttempt: 0 };
  if (pool.pending) return pool.pending;
  if (now < pool.nextAttempt) {
    if (pool.error && (!pool.items.length || now - pool.lastSuccess >= staleWindow)) throw pool.error;
    return { items: pool.items, stale: Boolean(pool.error) };
  }

  pool.pending = buildPool(kind, topic).then((items) => {
    if (!items.length && pool.items.length && Date.now() - pool.lastSuccess < staleWindow) {
      pool.nextAttempt = Date.now() + retryDelay;
      return { items: pool.items, stale: true };
    }
    pool.items = items;
    pool.error = null;
    pool.lastSuccess = Date.now();
    pool.nextAttempt = pool.lastSuccess + (items.length ? (kind === "shorts" ? 120 : topic ? 60 : 15) * 60_000 : retryDelay);
    return { items, stale: false };
  }).catch((error) => {
    pool.error = error;
    pool.nextAttempt = Date.now() + Math.max(retryDelay, (error.retryAfterSeconds || 0) * 1000);
    if (pool.items.length && Date.now() - pool.lastSuccess < staleWindow) return { items: pool.items, stale: true };
    throw error;
  }).finally(() => { pool.pending = null; });
  pools.set(key, pool);
  return pool.pending;
}

getFeedCandidates.accepts = (kind, topic) => !topic || (kind === "home" && homeTopics.has(topic));
module.exports = { getFeedCandidates };
