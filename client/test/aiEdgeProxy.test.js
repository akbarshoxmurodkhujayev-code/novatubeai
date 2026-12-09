import assert from "node:assert/strict";
import { test } from "node:test";
import proxyChat from "../netlify/edge-functions/ai-chat-proxy.js";

test("AI edge proxy forwards the browser origin and cookie and passes chunks without buffering", async (t) => {
  const origin = "https://novatubeai.netlify.app";
  const content = JSON.stringify({ messages: [{ role: "user", content: "Test" }] });
  const browser = new Request(origin + "/api/ai/chat", {
    method: "POST",
    headers: {
      origin, cookie: "__Host-novatube_token=fixture", "content-type": "application/json",
      "sec-fetch-site": "same-origin", accept: "application/x-ndjson", "x-forwarded-for": "203.0.113.1"
    },
    body: content
  });
  let stream;
  const body = new ReadableStream({ start(controller) { stream = controller; } });
  const upstream = new Response(body, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store, no-transform" } });
  t.mock.method(globalThis, "fetch", async (target, options) => {
    assert.equal(target, "https://newtubeai-backend.onrender.com/api/ai/chat");
    assert.equal(options.headers.get("origin"), origin);
    assert.equal(options.headers.get("cookie"), "__Host-novatube_token=fixture");
    assert.equal(options.headers.get("accept"), "application/x-ndjson");
    assert.equal(options.headers.has("x-forwarded-for"), false);
    assert.equal(options.redirect, "error");
    assert.equal(options.signal, browser.signal);
    assert.equal(await new Response(options.body).text(), content);
    return upstream;
  });
  const response = await proxyChat(browser);
  assert.equal(response.headers.get("cache-control"), "no-store, no-transform");
  const reader = response.body.getReader();
  const encoder = new TextEncoder();
  stream.enqueue(encoder.encode('{"delta":"Test"}\n'));
  assert.equal(new TextDecoder().decode((await reader.read()).value), '{"delta":"Test"}\n');
  stream.close();
  assert.equal((await reader.read()).done, true);
});

test("AI edge proxy leaves non-POST to the regular proxy and sanitizes upstream failures", async (t) => {
  const address = "https://novatubeai.netlify.app/api/ai/chat";
  const fetchMock = t.mock.method(globalThis, "fetch", async () => { throw new Error("private detail"); });
  assert.equal(await proxyChat(new Request(address)), undefined);
  assert.equal(fetchMock.mock.callCount(), 0);
  const response = await proxyChat(new Request(address, { method: "POST" }));
  assert.equal(response.status, 502);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.doesNotMatch(await response.text(), /private detail/);
});
