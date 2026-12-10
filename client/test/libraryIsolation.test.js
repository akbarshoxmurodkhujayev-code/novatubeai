import assert from "node:assert/strict";
import { test } from "node:test";
import { getSavedVideos, toggleSavedVideo } from "../src/utils/savedVideos.js";
import { getDownloadList, toggleDownloadListItem } from "../src/utils/downloadList.js";
import { accountRequestScope, setRequestAccount } from "../src/api/accountScope.js";

test("saved videos and downloads only read their MongoDB owner and retain permanent saves", (t) => {
  const storage = new Map();
  t.mock.method(Date, "now", () => Date.parse("2026-12-01"));
  for (const [name, value] of Object.entries({
    localStorage: { getItem: (key) => storage.get(key), setItem: (key, item) => storage.set(key, item) },
    window: { dispatchEvent() {} }
  })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => before ? Object.defineProperty(globalThis, name, before) : delete globalThis[name]);
  }

  const a = "a".repeat(24);
  const b = "b".repeat(24);
  const video = { id: "owner-video", title: "A videosi" };
  for (const namespace of ["newtube.saved-videos.v1", "newtube.download-list.v1"]) {
    storage.set(namespace + ":anonymous", JSON.stringify([{ ...video, title: "Legacy owner unknown" }]));
  }
  assert.equal(toggleSavedVideo(video, a), true);
  assert.equal(toggleDownloadListItem(video, a), true);
  Date.now.mock.mockImplementation(() => Date.parse("2026-12-06"));
  assert.deepEqual(getSavedVideos(b), []);
  assert.deepEqual(getDownloadList(b), []);
  assert.deepEqual(getSavedVideos(undefined), []);
  assert.equal(getSavedVideos(a)[0].title, video.title);
  assert.equal(getDownloadList(a)[0].title, video.title);
});

test("switching accounts cancels old personal requests and gives the new owner a fresh signal", () => {
  setRequestAccount("a".repeat(24));
  const old = accountRequestScope();
  const component = new AbortController();
  const view = accountRequestScope(component.signal);
  setRequestAccount(null);
  assert.equal(old.signal.aborted, true);
  assert.equal(view.signal.aborted, true);
  setRequestAccount("b".repeat(24));
  const next = accountRequestScope();
  assert.equal(next.accountId, "b".repeat(24));
  assert.equal(next.signal.aborted, false);
  setRequestAccount(null);
});
