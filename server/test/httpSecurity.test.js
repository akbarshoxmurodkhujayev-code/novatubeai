const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const jwt = require("jsonwebtoken");

process.env.NODE_ENV = "production";
process.env.CLIENT_URL = "https://app.example.test";
process.env.JWT_SECRET = "unit-test-only-session-signing-key";
process.env.TRUST_PROXY_HOPS = "0";

const app = require("../src/app");
const allowed = process.env.CLIENT_URL;

test("API applies session, origin, payload and rate-limit policies", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });
  const api = `http://127.0.0.1:${server.address().port}/api`;
  const post = (route, body, origin = allowed) => fetch(api + route, {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  await t.test("health and request IDs are available without database or external providers", async () => {
    const live = await fetch(api + "/health/live");
    assert.equal(live.status, 200);
    assert.match(live.headers.get("x-request-id"), /^[a-f0-9-]{36}$/);
    const readiness = await fetch(api + "/health/ready");
    assert.equal(readiness.status, 503);
    assert.deepEqual(await readiness.json(), { success: false, status: "unavailable" });
  });

  await t.test("admin and conversation routes require a valid session", async () => {
    for (const route of ["/admin/stats", "/ai/conversations", "/ai/conversations/unknown-session"]) {
      const response = await fetch(api + route);
      assert.equal(response.status, 401);
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.equal(response.headers.get("netlify-cdn-cache-control"), "no-store");
    }
    const expired = jwt.sign({ id: "5d9b8eb9da194c70b205d652" }, process.env.JWT_SECRET, { expiresIn: -1 });
    const response = await fetch(api + "/auth/me", { headers: { Cookie: `__Host-novatube_token=${expired}` } });
    assert.equal((await response.json()).user, null);
    assert.match(response.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Lax/i);
  });

  await t.test("credentialed CORS and request-origin validation use the same allowlist", async () => {
    const good = await post("/auth/logout", {});
    assert.equal(good.status, 200);
    assert.equal(good.headers.get("access-control-allow-origin"), allowed);
    assert.equal(good.headers.get("access-control-allow-credentials"), "true");
    assert.match(good.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Lax/i);
    const denied = await post("/auth/logout", {}, "https://other.example.test");
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("access-control-allow-origin"), null);
  });

  await t.test("registration rejects invalid data and an oversized JSON body", async () => {
    assert.equal((await post("/auth/register", { name: 3 })).status, 400);
    const tooLarge = await post("/auth/register", { name: "a".repeat(20_000) });
    assert.equal(tooLarge.status, 413);
    assert.match((await tooLarge.json()).message, /hajmi/i);
  });

  await t.test("login rate limits include Retry-After and retryAfterSeconds", async () => {
    for (let index = 0; index < 20; index++) {
      const response = await post("/auth/login", {});
      assert.equal(response.status, 400);
    }
    const response = await post("/auth/login", {});
    assert.equal(response.status, 429);
    const body = await response.json();
    assert.equal(body.retryAfterSeconds, Number(response.headers.get("retry-after")));
    assert.ok(body.retryAfterSeconds > 0);
  });
});
