const maxHistory = 200;
const prefix = "novatube.feed-recent:";

export function readFeedHistory(key, storage) {
  try {
    storage ??= globalThis.sessionStorage;
    const ids = JSON.parse(storage.getItem(prefix + key) || "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string").slice(0, maxHistory) : [];
  } catch { return []; }
}

export function rememberFeedItems(key, items, storage) {
  try {
    storage ??= globalThis.sessionStorage;
    const recent = readFeedHistory(key, storage);
    storage.setItem(prefix + key, JSON.stringify([...new Set([...items.map(({ id }) => id), ...recent])].slice(0, maxHistory)));
  } catch { /* A blocked browser store still permits recommendations. */ }
}

export function orderFeed(items, recent = [], subscriptions = [], random = Math.random) {
  const rank = new Map(recent.map((id, index) => [id, index]));
  const preferred = new Set(subscriptions);
  const ids = new Set();
  const fresh = [];
  const shown = [];
  for (const item of items) {
    if (!item?.id || ids.has(item.id)) continue;
    ids.add(item.id);
    const entry = { item, score: random() + (preferred.has(item.channelId) ? 0.25 : 0) };
    if (rank.has(item.id)) shown.push(entry);
    else fresh.push(entry);
  }
  fresh.sort((a, b) => b.score - a.score);
  shown.sort((a, b) => Math.floor(rank.get(b.item.id) / 8) - Math.floor(rank.get(a.item.id) / 8) || b.score - a.score);
  const ordered = [];
  for (const group of [fresh, shown]) {
    while (group.length) {
      const last = ordered.at(-1);
      const recentChannels = new Set(ordered.slice(-3).map(({ channelId }) => channelId).filter(Boolean));
      const mixChannel = ({ item }) => !recentChannels.has(item.channelId);
      const mixTopic = ({ item }) => !last?.categoryId || item.categoryId !== last.categoryId;
      const window = group.slice(0, 10);
      const index = window.findIndex((entry) => mixChannel(entry) && mixTopic(entry));
      const alternative = index === -1 ? window.findIndex(mixChannel) : index;
      ordered.push(group.splice(Math.max(0, alternative), 1)[0].item);
    }
  }
  if (ordered.length > 1 && ordered[0].id === recent[0]) {
    [ordered[0], ordered[1]] = [ordered[1], ordered[0]];
  }
  return ordered;
}
