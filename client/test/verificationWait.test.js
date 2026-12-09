import assert from "node:assert/strict";
import { test } from "node:test";
import { maskRegistrationEmail, pollRegistration, redirectAfterVerification, readRegistrationWait, remainingSeconds, saveRegistrationWait, syncRegistrationWait } from "../src/components/auth/verificationWait.js";

const start = Date.parse("2026-12-13T01:00:00Z");
const response = (state = "pending") => ({
  state, serverNow: start, expiresAt: new Date(start + 30 * 60_000).toISOString(), resendAt: new Date(start + 60_000).toISOString()
});

function scheduler() {
  let queue = [];
  return {
    pending: () => queue.map(({ delay }) => delay),
    schedule(fn, delay) {
      const item = { fn, delay };
      queue.push(item);
      return item;
    },
    cancel(item) { queue = queue.filter((next) => next !== item); },
    async advance() { await queue.shift()?.fn(); }
  };
}

test("registration receipt restores a masked email and clock-corrected deadline after refresh", (t) => {
  const storage = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key)
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
    else delete globalThis.sessionStorage;
  });
  const now = start - 120_000;
  const receipt = syncRegistrationWait({ statusId: "1".repeat(64), maskedEmail: maskRegistrationEmail("example@domain.test") }, response(), now);
  saveRegistrationWait(receipt);
  assert.deepEqual(readRegistrationWait(), receipt);
  assert.equal(receipt.maskedEmail, "e***@d***");
  assert.equal(remainingSeconds(receipt.expiresAt, now + 3000), 1797);
  assert.equal(remainingSeconds(receipt.resendAt, now), 60);
  assert.equal(remainingSeconds(receipt.expiresAt, receipt.expiresAt + 1), 0);
  saveRegistrationWait(null);
  assert.equal(readRegistrationWait(), null);
});

test("returning to a hidden registration tab detects cross-device verification without duplicate requests", async () => {
  const timers = scheduler();
  let visible = true;
  let calls = 0;
  let finish;
  const states = [];
  const tracker = pollRegistration({
    ...timers, now: () => start, deadline: start + 1_800_000, visible: () => visible,
    request: () => (++calls === 1 ? Promise.resolve(response()) : new Promise((resolve) => { finish = resolve; })),
    update: (result) => states.push(result.state),
    onFailure: assert.fail
  });
  await tracker.check();
  assert.deepEqual(timers.pending(), [3000]);
  visible = false;
  await timers.advance();
  assert.equal(calls, 1);
  visible = true;
  const check = tracker.check();
  await tracker.check();
  assert.equal(calls, 2);
  finish(response("verified"));
  await check;
  assert.deepEqual(states, ["pending", "verified"]);
  assert.deepEqual(timers.pending(), []);
  await tracker.check();
  assert.equal(calls, 2);
});

test("network failures back off, recover and stop after the server reports expiry", async () => {
  const timers = scheduler();
  let calls = 0;
  const failures = [];
  const states = [];
  const tracker = pollRegistration({
    ...timers, now: () => start, deadline: start + 1_800_000, visible: () => true,
    request: async () => {
      if (++calls <= 2) throw new Error("offline");
      return response("expired");
    },
    update: (result) => states.push(result.state),
    onFailure: (error) => failures.push(error.message)
  });
  await tracker.check();
  assert.deepEqual(timers.pending(), [6000]);
  await timers.advance();
  assert.deepEqual(timers.pending(), [12_000]);
  await timers.advance();
  assert.deepEqual(timers.pending(), []);
  assert.deepEqual(states, ["expired"]);
  assert.deepEqual(failures, ["offline", "offline"]);
});

test("success redirects to login after two seconds and unmount cancels the redirect", async () => {
  const timers = scheduler();
  const destinations = [];
  const navigate = (...args) => destinations.push(args);
  const cancel = redirectAfterVerification(navigate, timers);
  assert.deepEqual(timers.pending(), [2000]);
  cancel();
  await timers.advance();
  assert.deepEqual(destinations, []);
  redirectAfterVerification(navigate, timers);
  await timers.advance();
  assert.deepEqual(destinations, [["/login", { replace: true }]]);
});

test("unmount or changing email cancels the live status request", async () => {
  let signal;
  let finish;
  const tracker = pollRegistration({
    visible: () => true,
    request: (next) => {
      signal = next;
      return new Promise((resolve) => { finish = resolve; });
    },
    update: assert.fail, onFailure: assert.fail
  });
  const running = tracker.check();
  tracker.stop();
  assert.equal(signal.aborted, true);
  finish(response());
  await running;
});
