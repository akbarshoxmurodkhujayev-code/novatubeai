const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { test } = require("node:test");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

test("an incomplete account can recover by email without losing its profile", {
  skip: process.env.NOVATUBE_TEST_LOCAL_DB !== "1"
}, async (t) => {
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.CLIENT_URL = "https://frontend.example.test";
  process.env.BREVO_API_KEY = "mock-recovery-key";
  process.env.EMAIL_FROM = "support@example.test";
  process.env.TRUST_PROXY_HOPS = "0";

  const dbName = "novatube_recovery_test_" + randomUUID().replaceAll("-", "");
  await mongoose.connect("mongodb://127.0.0.1:27017", { dbName, serverSelectionTimeoutMS: 3000 });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName && /^novatube_recovery_test_[a-f0-9]{32}$/.test(dbName)) {
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await mongoose.disconnect();
    }
  });

  const User = require("../src/models/User");
  const app = require("../src/app");
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  await once(server, "listening");
  await User.init();

  const sent = [];
  const diagnostics = [];
  t.mock.method(console, "info", (line) => diagnostics.push(JSON.parse(line)));
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url !== "https://api.brevo.com/v3/smtp/email") return realFetch(url, options);
    sent.push(JSON.parse(options.body));
    return Response.json({ messageId: "mock-recovery-message" }, { status: 201 });
  });
  const post = (route, body) => fetch("http://127.0.0.1:" + server.address().port + "/api/auth" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const latestLink = () => new URL(sent.at(-1).textContent.match(/https:\/\/\S+/)[0]);

  const oldPassword = "Forgotten-Test-37!";
  const newPassword = "Recovered-Test-42!";
  const profile = {
    email: "pending@example.test",
    name: "Pending Profile",
    username: "pendingprofile",
    role: "user"
  };
  const oldHash = await bcrypt.hash(oldPassword, 4);
  const pending = await User.create({ ...profile, password: oldHash, isEmailVerified: false });
  const storedUser = () => User.findById(pending.id)
    .select("+password +emailVerificationToken +emailVerificationExpires +verificationResendAvailableAt +passwordResetToken +passwordResetExpires +authVersion").lean();

  const login = (email, password) => post("/login", { email, password });
  const denied = await login(profile.email, oldPassword);
  assert.equal(denied.status, 401);
  const genericDenial = await denied.json();
  const inactiveEmail = "inactive@example.test";
  await User.create({ name: "Inactive Fixture", email: inactiveEmail, password: oldHash, isEmailVerified: true, isActive: false });
  for (const response of [
    await login("missing@example.test", oldPassword),
    await login(profile.email, newPassword),
    await login(inactiveEmail, oldPassword)
  ]) {
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), genericDenial);
  }
  assert.deepEqual(diagnostics.filter(({ event }) => event === "auth_login_denied").map(({ reason }) => reason),
    ["email_unverified", "account_missing", "invalid_password", "account_inactive"]);
  assert.ok(diagnostics.every((entry) => !JSON.stringify(entry).includes(oldPassword) && !JSON.stringify(entry).includes(profile.email)));
  assert.equal((await post("/resend-verification", { email: profile.email })).status, 200);
  const verificationLink = latestLink();
  assert.equal(verificationLink.pathname, "/verify-email");
  const verificationToken = verificationLink.searchParams.get("token");
  assert.equal((await post("/verify-email", { token: verificationToken })).status, 400);
  assert.equal((await post("/verify-email", { token: verificationToken, password: newPassword })).status, 400);

  const requestReset = () => post("/forgot-password", { email: profile.email });
  const reset = (token) => post("/reset-password", { token, password: newPassword, passwordConfirm: newPassword });
  assert.equal((await requestReset()).status, 200);
  const expiredLink = latestLink();
  assert.equal(expiredLink.pathname, "/reset-password");
  const expiredToken = expiredLink.searchParams.get("token");
  await User.updateOne({ _id: pending.id }, { $set: { passwordResetExpires: new Date(0) } });
  assert.equal((await reset(expiredToken)).status, 400);
  const beforeReset = await storedUser();
  assert.equal(beforeReset.password, oldHash);
  assert.equal(beforeReset.isEmailVerified, false);

  assert.equal((await requestReset()).status, 200);
  const resetToken = latestLink().searchParams.get("token");
  assert.notEqual(resetToken, expiredToken);
  const recovered = await reset(resetToken);
  assert.equal(recovered.status, 200);
  assert.equal(recovered.headers.get("set-cookie"), null);
  assert.equal((await reset(resetToken)).status, 400);
  assert.equal((await post("/verify-email", { token: verificationToken, password: oldPassword })).status, 400);

  const current = await storedUser();
  for (const [field, value] of Object.entries(profile)) assert.equal(current[field], value);
  assert.equal(current.isEmailVerified, true);
  assert.equal(current.authVersion, 1);
  for (const field of ["passwordResetToken", "passwordResetExpires", "emailVerificationToken", "emailVerificationExpires", "verificationResendAvailableAt"]) {
    assert.equal(current[field], undefined);
  }
  assert.equal(await User.countDocuments({ email: profile.email }), 1);
  assert.equal((await login(profile.email, oldPassword)).status, 401);
  assert.equal((await login(profile.email, newPassword)).status, 200);

  const account = { name: "Same Name", password: newPassword, passwordConfirm: newPassword };
  const wrongConfirmation = await post("/register", { ...account, email: "invalid@example.test", passwordConfirm: oldPassword });
  assert.equal(wrongConfirmation.status, 400);
  assert.match((await wrongConfirmation.json()).message, /mos emas/);
  const invalidName = await post("/register", { ...account, name: "x".repeat(51), email: "invalid@example.test" });
  assert.equal(invalidName.status, 400);
  assert.match((await invalidName.json()).message, /Ism/);
  const duplicateEmail = await post("/register", { ...account, email: profile.email.toUpperCase() });
  assert.equal(duplicateEmail.status, 409);

  const emails = ["same-first@example.test", "same-second@example.test"];
  const registrations = await Promise.all(emails.map((email) => post("/register", { ...account, email })));
  assert.deepEqual(registrations.map((response) => response.status), [201, 201]);
  const accounts = await User.find({ email: { $in: emails } }).select("name username");
  assert.equal(accounts.length, 2);
  assert.equal(new Set(accounts.map(({ username }) => username)).size, 2);
  assert.ok(accounts.every(({ name, username }) => name === account.name && username.startsWith("same-name")));
});
