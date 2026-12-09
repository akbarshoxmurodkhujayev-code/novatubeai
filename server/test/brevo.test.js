const assert = require("node:assert/strict");
const { once } = require("node:events");
const { createServer, request } = require("node:http");
const { createHash, randomBytes, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const mongoose = require("mongoose");

const ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const testKey = "mock-key-for-transport-tests";
const senderEmail = "support@example.test";
process.env.NODE_ENV = "production";
process.env.BREVO_API_KEY = testKey;
process.env.EMAIL_FROM = '"NewTube AI" <support@example.test>';
process.env.CLIENT_URL = "https://frontend.example.test";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.TRUST_PROXY_HOPS = "0";

const { sendVerificationLink, sendPasswordResetLink, emailFailureDetails, verifyBrevoSender } = require("../src/services/mailService");

const sample = { email: "visitor@example.test", name: "Test <Guest> & Team", token: "test+token" };
const accepted = () => Response.json({ messageId: "test-message-id" }, { status: 201 });
const hash = (token) => createHash("sha256").update(token).digest("hex");

test("requests Brevo with the verified sender, both templates, and a bounded timeout", async (t) => {
  const requests = [];
  const timeout = t.mock.method(AbortSignal, "timeout");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, ENDPOINT);
    assert.equal(options.method, "POST");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers["api-key"], testKey);
    assert.equal(options.headers["content-type"], "application/json");
    assert.ok(options.signal instanceof AbortSignal);
    requests.push(JSON.parse(options.body));
    return accepted();
  });

  await sendVerificationLink(sample);
  await sendPasswordResetLink(sample);
  for (const [index, action] of ["verify-email", "reset-password"].entries()) {
    const message = requests[index];
    assert.deepEqual(message.sender, { email: senderEmail, name: "NewTube AI" });
    assert.deepEqual(message.to, [{ email: sample.email, contactPixelTrackingConsent: false }]);
    const url = new URL(message.textContent.match(/https:\/\/\S+/)[0]);
    assert.equal(url.origin, "https://novatubeai.netlify.app");
    assert.ok(message.htmlContent.includes(`href="${url.href}"`));
    assert.equal(url.pathname, "/" + action);
    assert.equal(url.searchParams.get("token"), sample.token);
    assert.match(message.htmlContent, /Test &lt;Guest&gt; &amp; Team/);
    assert.match(message.htmlContent, /30 daqiqa/);
  }
  assert.deepEqual(timeout.mock.calls.map((call) => call.arguments[0]), [15_000, 15_000]);
});

test("classifies provider rejection and timeout without exposing the provider response", async (t) => {
  const transport = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ message: "private provider text " + testKey + " " + sample.token }, { status: 401 }));
  await assert.rejects(sendVerificationLink(sample), (error) => {
    assert.deepEqual(emailFailureDetails(error), {
      reason: "brevo_authentication_failed", providerStatus: 401, retryAfterSeconds: undefined
    });
    assert.equal(error.deliveryUncertain, false);
    assert.equal(error.message, "brevo_authentication_failed");
    return true;
  });
  transport.mock.restore();

  t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort());
  const timedOut = t.mock.method(globalThis, "fetch", async (_url, options) => options.signal.throwIfAborted());
  await assert.rejects(sendVerificationLink(sample), { reason: "brevo_timeout", deliveryUncertain: true });
  assert.equal(timedOut.mock.callCount(), 1);
});

test("a failed Brevo connection produces only a sanitized error and makes no fallback request", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("private provider detail " + testKey + " " + sample.token);
  });
  await assert.rejects(sendVerificationLink(sample), (error) => {
    assert.equal(error.message, "brevo_connection_failed");
    assert.deepEqual(emailFailureDetails(error), {
      reason: "brevo_connection_failed", providerStatus: undefined, retryAfterSeconds: undefined
    });
    assert.equal(error.deliveryUncertain, true);
    return true;
  });
  assert.equal(request.mock.callCount(), 1);
});

test("verifies the active sender through a read-only Brevo request", async (t) => {
  const check = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.brevo.com/v3/senders");
    assert.equal(options.method, "GET");
    assert.equal(options.headers["api-key"], testKey);
    return Response.json({ senders: [{ email: senderEmail.toUpperCase(), active: true }] });
  });
  await verifyBrevoSender();
  assert.equal(check.mock.callCount(), 1);
});

test("honors Brevo 429 without resending and allows requests after the cooldown", async (t) => {
  let now = Date.now() - 60_000;
  t.mock.method(Date, "now", () => now);
  let calls = 0;
  const transport = t.mock.method(globalThis, "fetch", async () => calls++ === 0
    ? new Response("private payload", { status: 429, headers: { "Retry-After": "3", "x-sib-ratelimit-reset": "5" } })
    : accepted());
  await assert.rejects(sendVerificationLink(sample), { reason: "brevo_rate_limited", retryAfterSeconds: 5 });
  await assert.rejects(sendPasswordResetLink(sample), { reason: "brevo_rate_limited", retryAfterSeconds: 5 });
  assert.equal(transport.mock.callCount(), 1);
  now += 5_001;
  await sendPasswordResetLink(sample);
  assert.equal(transport.mock.callCount(), 2);
});

test("auth flows through a local reverse proxy with mock Brevo and MongoDB", {
  skip: process.env.NOVATUBE_TEST_LOCAL_DB !== "1"
}, async (t) => {
  const dbName = "novatube_mail_test_" + randomUUID().replaceAll("-", "");
  await mongoose.connect("mongodb://127.0.0.1:27017", { dbName, serverSelectionTimeoutMS: 3000 });

  const User = require("../src/models/User");
  const app = require("../src/app");
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    try {
      if (mongoose.connection.name === dbName && /^novatube_mail_test_[a-f0-9]{32}$/.test(dbName)) {
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await mongoose.disconnect();
    }
  });
  await User.init();

  const sent = [];
  const logs = [];
  t.mock.method(console, "info", (line) => logs.push(line));
  let providerStatus = 201;
  t.mock.method(console, "warn", (line) => logs.push(line));
  t.mock.method(console, "error", (line) => logs.push(line));
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url !== ENDPOINT) return realFetch(url, options);
    assert.equal(options.headers["api-key"], testKey);
    sent.push(JSON.parse(options.body));
    return providerStatus === 201 ? accepted() : new Response("sensitive provider response", {
      status: providerStatus,
      headers: { "Retry-After": "12" }
    });
  });
  const proxy = createServer((incoming, outgoing) => {
    const upstream = request({ hostname: "127.0.0.1", port: server.address().port,
      path: incoming.url, method: incoming.method, headers: incoming.headers }, (reply) => {
      outgoing.writeHead(reply.statusCode, reply.headers);
      reply.pipe(outgoing);
    });
    upstream.on("error", () => { outgoing.writeHead(502); outgoing.end(); });
    incoming.pipe(upstream);
  });
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  t.after(() => { proxy.closeAllConnections(); return new Promise((resolve) => proxy.close(resolve)); });
  const base = "http://127.0.0.1:" + proxy.address().port + "/api/auth";
  const post = (route, body) => fetch(base + route, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  const readToken = (message) => new URL(message.textContent.match(/https:\/\/\S+/)[0]).searchParams.get("token");
  const identity = { name: "Brevo Flow Tester", email: "brevo-flow@example.test" };
  const password = "Local-Test-87!";
  const credentials = { ...identity, password, passwordConfirm: password };
  const verificationFields = "+emailVerificationToken +emailVerificationExpires +verificationResendAvailableAt";

  providerStatus = 401;
  const initial = await post("/register", credentials);
  assert.equal(initial.status, 503);
  const saved = await User.findOne({ email: identity.email }).select(verificationFields + " +password");
  assert.equal(saved.isEmailVerified, false);
  assert.equal(saved.emailVerificationToken, undefined);
  const initialHash = saved.password;
  sent.length = 0;
  providerStatus = 201;
  const other = "Different-Test-47!";
  const conflict = await post("/register", { ...credentials, password: other, passwordConfirm: other });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).code, "registration_recovery_required");
  assert.equal(sent.length, 0);

  const registration = await post("/register", { ...credentials, name: "Retry Display Name", email: identity.email.toUpperCase() });
  assert.equal(registration.status, 201);
  assert.equal(registration.headers.get("set-cookie"), null);
  const { statusId, expiresAt, resendAt, state } = await registration.json();
  assert.match(statusId, /^[a-f\d]{64}$/);
  assert.equal(state, "pending");
  assert.ok(Date.parse(resendAt) < Date.parse(expiresAt));
  const checkStatus = (key = statusId) => post("/registration-status", { statusId: key });
  const initialStatus = await checkStatus();
  assert.equal(initialStatus.headers.get("cache-control"), "no-store");
  assert.deepEqual(Object.keys(await initialStatus.json()).sort(), ["expiresAt", "resendAt", "serverNow", "state"]);
  assert.equal((await checkStatus("0".repeat(64))).status, 404);
  assert.equal((await post("/registration-status", { email: identity.email })).status, 400);
  const firstToken = readToken(sent[0]);
  assert.notEqual(statusId, firstToken);
  const pending = await User.findOne({ email: identity.email }).select(verificationFields + " +password +registrationStatusHash");
  assert.equal(pending.registrationStatusHash, hash(statusId));
  assert.equal(pending.password, initialHash);
  assert.equal(pending.name, saved.name);
  assert.equal(pending.username, saved.username);
  assert.equal(pending.isEmailVerified, false);
  assert.equal(pending.emailVerificationToken, hash(firstToken));
  const lifetime = pending.emailVerificationExpires.getTime() - Date.now();
  assert.ok(lifetime > 29 * 60_000 && lifetime <= 30 * 60_000);
  const unverified = await post("/login", { email: identity.email, password });
  const missingAccount = await post("/login", { email: "unknown@example.test", password });
  const wrongPassword = await post("/login", { email: identity.email, password: other });
  assert.deepEqual([unverified.status, missingAccount.status, wrongPassword.status], [401, 401, 401]);
  const deniedBody = await unverified.json();
  assert.deepEqual(await missingAccount.json(), deniedBody);
  assert.deepEqual(await wrongPassword.json(), deniedBody);
  assert.equal((await post("/resend-verification", { email: identity.email })).status, 429);

  await User.updateOne({ _id: pending._id }, { $set: { verificationResendAvailableAt: null, emailVerificationExpires: new Date(0) } });
  assert.equal((await (await checkStatus()).json()).state, "expired");
  assert.equal((await post("/verify-email", { token: firstToken, password })).status, 400);
  const resent = await post("/registration-resend", { statusId });
  assert.equal(resent.status, 200);
  const resendBody = await resent.json();
  assert.equal(resendBody.state, "pending");
  assert.ok(Date.parse(resendBody.expiresAt) >= Date.parse(expiresAt));
  const secondToken = readToken(sent[1]);
  assert.notEqual(secondToken, firstToken);
  assert.equal((await post("/verify-email", { token: firstToken, password })).status, 400);
  const scanner = await fetch(base + "/verify-email?token=" + secondToken);
  assert.equal(scanner.status, 404);
  assert.equal((await (await checkStatus()).json()).state, "pending");
  const verified = await realFetch(base + "/verify-email", {
    method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "Mock mobile browser" },
    body: JSON.stringify({ token: secondToken, password })
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.headers.get("set-cookie"), null);
  const observed = await checkStatus();
  assert.equal(observed.headers.get("set-cookie"), null);
  assert.equal((await observed.json()).state, "verified");
  assert.equal((await (await fetch(base + "/me")).json()).user, null);
  await User.updateOne({ _id: pending._id }, { $set: { registrationStatusExpires: new Date(0) } });
  assert.equal((await checkStatus()).status, 404);
  const loggedIn = await fetch(base + "/login", {
    method: "POST", headers: { Origin: process.env.CLIENT_URL, "Content-Type": "application/json" },
    body: JSON.stringify({ email: " " + identity.email.toUpperCase() + " ", password })
  });
  assert.equal(loggedIn.status, 200);
  assert.equal(loggedIn.headers.get("access-control-allow-origin"), process.env.CLIENT_URL);
  assert.equal(loggedIn.headers.get("access-control-allow-credentials"), "true");
  const sessionCookie = loggedIn.headers.getSetCookie().find((cookie) => /^__Host-novatube_token=[^;]/.test(cookie));
  for (const attribute of ["Path=/", "HttpOnly", "Secure", "SameSite=Lax"]) assert.ok(sessionCookie.split("; ").includes(attribute));
  assert.ok(!/; (?:Domain=|Partitioned)/i.test(sessionCookie));
  const cookieHeader = sessionCookie.split(";")[0];
  const userId = (await loggedIn.json()).user.id;
  for (let reload = 0; reload < 2; reload++) {
    const session = await fetch(base + "/me", { headers: { Cookie: cookieHeader } });
    assert.equal(session.headers.get("cache-control"), "no-store");
    assert.equal(session.headers.get("netlify-cdn-cache-control"), "no-store");
    assert.equal((await session.json()).user.id, userId);
  }
  const capabilities = await fetch(base.replace("/auth", "/ai/capabilities"), { headers: { Cookie: cookieHeader } });
  assert.equal(capabilities.status, 200);
  process.env.OPENROUTER_API_KEY = "test-only-ai-key";
  const ai = require("../src/controllers/aiController");
  let finishStream;
  const streamGate = new Promise((resolve) => { finishStream = resolve; });
  const model = t.mock.method(ai, "generateCompletion", async ({ onDelta }) => {
    onDelta("Birinchi ");
    await streamGate;
    onDelta("javob");
    return "Birinchi javob";
  });
  try {
    const chat = await fetch(base.replace("/auth", "/ai/chat"), {
      method: "POST",
      headers: { Cookie: cookieHeader, Origin: process.env.CLIENT_URL, "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Test" }] }),
      signal: AbortSignal.timeout(5000)
    });
    assert.equal(chat.status, 200);
    assert.match(chat.headers.get("content-type"), /application\/x-ndjson/);
    assert.equal(chat.headers.get("netlify-cdn-cache-control"), "no-store");
    const reader = chat.body.getReader();
    const decoder = new TextDecoder();
    assert.equal(decoder.decode((await reader.read()).value), '{"delta":"Birinchi "}\n');
    finishStream();
    let rest = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      rest += decoder.decode(value);
    }
    assert.deepEqual(rest.trim().split("\n").map(JSON.parse), [{ delta: "javob" }, { done: true }]);
  } finally {
    finishStream();
    model.mock.restore();
    delete process.env.OPENROUTER_API_KEY;
  }

  const logout = await fetch(base + "/logout", { method: "POST", headers: { Origin: process.env.CLIENT_URL, Cookie: cookieHeader } });
  assert.equal(logout.status, 200);
  const cleared = logout.headers.getSetCookie()[0];
  assert.match(cleared, /^__Host-novatube_token=;/);
  assert.match(cleared, /Expires=Thu, 01 Jan 1970.*HttpOnly; Secure; SameSite=Lax/i);
  const signedOut = await fetch(base + "/me");
  assert.equal((await signedOut.json()).user, null);
  assert.equal((await post("/verify-email", { token: secondToken, password })).status, 400);

  assert.equal((await post("/forgot-password", { email: identity.email })).status, 200);
  const resetToken = readToken(sent[2]);
  const reset = { token: resetToken, password: "Updated-Test-78!", passwordConfirm: "Updated-Test-78!" };
  assert.equal((await post("/reset-password", reset)).status, 200);
  assert.equal((await post("/reset-password", reset)).status, 400);

  providerStatus = 502;
  const uncertainAccount = { ...credentials, name: "Uncertain Delivery", email: "uncertain@example.test" };
  assert.equal((await post("/register", uncertainAccount)).status, 503);
  const uncertainToken = readToken(sent[3]);
  const uncertain = await User.findOne({ email: uncertainAccount.email }).select(verificationFields);
  assert.equal(uncertain.isEmailVerified, false);
  assert.equal(uncertain.emailVerificationToken, hash(uncertainToken));

  providerStatus = 429;
  const limitedAccount = { ...credentials, name: "Limited Delivery", email: "limited@example.test" };
  const limited = await post("/register", limitedAccount);
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "12");
  assert.equal((await limited.json()).retryAfterSeconds, 12);
  const rejected = await User.findOne({ email: limitedAccount.email }).select(verificationFields);
  assert.equal(rejected.isEmailVerified, false);
  assert.equal(rejected.emailVerificationToken, undefined);
  assert.equal((await post("/verify-email", { token: readToken(sent[4]), password })).status, 400);

  const existing = await post("/forgot-password", { email: identity.email });
  const missing = await post("/forgot-password", { email: "nobody@example.test" });
  assert.equal(existing.status, 200);
  assert.equal(missing.status, 200);
  assert.deepEqual(await existing.json(), await missing.json());
  assert.equal(sent.length, 5);
  const databaseFailure = t.mock.method(User, "findOne", () => ({
    select() { throw new mongoose.mongo.MongoServerError({ message: "private database diagnostic", code: 13 }); }
  }));
  try {
    const failed = await post("/login", { email: identity.email, password });
    assert.equal(failed.status, 500);
    assert.equal((await failed.json()).message, "Serverda xatolik yuz berdi");
  } finally {
    databaseFailure.mock.restore();
  }
  const recorded = logs.map((line) => JSON.parse(line));
  assert.ok(recorded.some((entry) => entry.event === "auth_login_failed" && entry.reason === "database_error"));
  assert.ok(recorded.some((entry) => entry.flow === "registration" && entry.providerStatus === 429));
  for (const reason of ["email_unverified", "account_missing", "invalid_password"]) {
    assert.ok(recorded.some((entry) => entry.event === "auth_login_denied" && entry.reason === reason));
  }
  for (const secret of [testKey, identity.email, limitedAccount.email, uncertainToken, "sensitive provider response", "private database diagnostic"]) {
    assert.ok(!logs.join("\n").includes(secret));
  }
});
