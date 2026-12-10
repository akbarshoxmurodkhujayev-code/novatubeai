const assert = require("node:assert/strict");
const { once } = require("node:events");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { randomUUID, randomBytes, createHash } = require("node:crypto");
const { test } = require("node:test");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const enabled = process.env.NOVATUBE_TEST_LOCAL_DB === "1";
const oldPassword = "Local-Test-87!";
const newPassword = "Updated-Test-68!";
const createToken = () => {
  const token = randomBytes(32).toString("hex");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
};

test("real local MongoDB authentication and AI conversation ownership", { skip: !enabled }, async (t) => {
  const dbName = `novatube_test_${randomUUID().replaceAll("-", "")}`;
  process.env.JWT_SECRET = randomBytes(48).toString("hex");
  process.env.NODE_ENV = "test";
  process.env.TRUST_PROXY_HOPS = "0";
  await mongoose.connect("mongodb://127.0.0.1:27017", { dbName, serverSelectionTimeoutMS: 3000 });
  t.after(async () => {
    try {
      if (mongoose.connection.name === dbName && /^novatube_test_[a-f0-9]{32}$/.test(dbName)) {
        await mongoose.connection.dropDatabase();
      }
    } finally {
      await mongoose.disconnect();
    }
  });

  const User = require("../src/models/User");
  const AIConversation = require("../src/models/AIConversation");
  const VideoArchive = require("../src/models/VideoArchive");
  const app = require("../src/app");
  await Promise.all([User.init(), AIConversation.init(), VideoArchive.init()]);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); });

  const api = `http://127.0.0.1:${server.address().port}/api`;
  const send = (route, method = "GET", body, cookie) => fetch(api + route, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const login = async (email, password = oldPassword) => {
    const response = await send("/auth/login", "POST", { email, password });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  };

  const firstEmail = "first@example.test";
  const secondEmail = "second@example.test";
  const adminEmail = "admin@example.test";
  const verification = createToken();
  const expires = new Date(Date.now() + 60_000);
  const password = await bcrypt.hash(oldPassword, 4);
  const firstUser = await User.create({
    name: "First User", email: firstEmail, password, isEmailVerified: false,
    emailVerificationToken: verification.hash, emailVerificationExpires: expires
  });
  await User.create({ name: "Second User", email: secondEmail, password, isEmailVerified: true });
  await User.create({ name: "Test Operator", email: adminEmail, password, role: "admin", isEmailVerified: true });
  assert.equal((await send("/health/ready")).status, 200);

  const verifyBody = { token: verification.token, password: oldPassword };
  const verified = await send("/auth/verify-email", "POST", verifyBody);
  assert.equal(verified.status, 200);
  assert.equal(verified.headers.get("set-cookie"), null);
  assert.equal((await send("/auth/verify-email", "POST", verifyBody)).status, 400);
  let firstCookie = await login(firstEmail);
  const secondCookie = await login(secondEmail);
  const adminCookie = await login(adminEmail);
  assert.equal((await send("/admin/stats", "GET", undefined, firstCookie)).status, 403);
  assert.equal((await send("/admin/stats", "GET", undefined, adminCookie)).status, 200);

  const video = { id: "owner-video", title: "A videosi" };
  const archive = "/social/history";
  const channelId = "UC" + "a".repeat(22);
  assert.equal((await send(archive, "GET")).status, 401);
  assert.equal((await send(archive, "POST", { ...video, viewedAt: new Date(0), expiresAt: new Date(0) }, firstCookie)).status, 204);
  const stored = await VideoArchive.findOne({ user: firstUser._id, videoId: video.id }).lean();
  const hour = 3_600_000;
  assert.equal(stored.expiresAt - stored.viewedAt, 24 * hour);
  assert.ok(Date.now() - stored.viewedAt.getTime() < 60_000);
  assert.ok((await VideoArchive.collection.indexes()).some((index) => index.key.expiresAt === 1 && index.expireAfterSeconds === 0));
  const timestamp = Date.now();
  await VideoArchive.insertMany([23, 24, 96].map((age) => ({
    user: firstUser._id, videoId: "age" + age, video: { id: "age" + age, title: "Age " + age },
    viewedAt: new Date(timestamp - age * hour), expiresAt: new Date(timestamp + (24 - age) * hour)
  })));
  assert.equal((await send("/social/videos/" + video.id + "/like", "POST", {}, firstCookie)).status, 200);
  assert.equal((await send("/social/subscriptions/toggle", "POST", { channelId }, firstCookie)).status, 200);
  const logOut = await send("/auth/logout", "POST", {}, firstCookie);
  assert.equal(logOut.status, 200);
  assert.match(logOut.headers.get("set-cookie"), /Expires=Thu, 01 Jan 1970/);
  const accountB = await login(secondEmail);
  assert.deepEqual((await (await send(archive + "?userId=" + firstUser.id, "GET", undefined, accountB)).json()).items, []);
  assert.equal((await send(archive + "/" + video.id, "DELETE", undefined, accountB)).status, 404);
  assert.equal((await fetch(api + archive, { headers: { Cookie: accountB, "X-Expected-Account": firstUser.id } })).status, 409);
  assert.equal((await (await send("/social/videos/" + video.id + "/meta", "GET", undefined, accountB)).json()).liked, false);
  assert.deepEqual((await (await send("/social/subscriptions", "GET", undefined, accountB)).json()).subscriptions, []);
  firstCookie = await login(firstEmail);
  const again = await send(archive, "GET", undefined, firstCookie);
  assert.equal(again.headers.get("cache-control"), "no-store");
  assert.deepEqual((await again.json()).items.map(({ id }) => id), [video.id, "age23"]);
  assert.equal((await (await send("/social/videos/" + video.id + "/meta", "GET", undefined, firstCookie)).json()).liked, true);
  assert.equal((await (await send("/social/subscriptions", "GET", undefined, firstCookie)).json()).subscriptions.length, 1);

  await t.test("native Shorts upload, moderation, media and social ownership", async () => {
    const NativeShort = require("../src/models/NativeShort");
    const config = { CLOUDINARY_CLOUD_NAME: "test-cloud", CLOUDINARY_API_KEY: "test-key",
      CLOUDINARY_API_SECRET: "test-secret-value", CLOUDINARY_NATIVE_SHORTS_PRESET: "test-preset" };
    const upstream = global.fetch;
    let valid = true;
    let destroyed = false;
    t.mock.method(global, "fetch", (input, options) => {
      const url = new URL(input);
      if (url.hostname !== "api.cloudinary.com") return upstream(input, options);
      if (url.pathname.endsWith("/destroy")) {
        destroyed = true;
        return Promise.resolve(Response.json({ result: "ok" }));
      }
      assert.equal(options.redirect, "error");
      const public_id = decodeURIComponent(url.pathname.split("/").at(-1));
      return Promise.resolve(Response.json({ public_id, resource_type: "video", type: "authenticated", format: "mp4",
        video: { codec: valid ? "h264" : "hevc" }, audio: { codec: "aac" },
        bytes: 10000, duration: 17, width: 360, height: 640 }));
    });
    Object.assign(process.env, config);
    try {
      const root = "/native-shorts";
      const upload = root + "/admin/uploads";
      const payload = { title: "Tabiat lavhasi", rights: "owned", rightsConfirmed: true, bytes: 10000, hashtags: ["tabiat"] };
      assert.equal((await send(upload, "POST", payload, firstCookie)).status, 403);
      assert.equal((await send(upload, "POST", { ...payload, bytes: 99999999 }, adminCookie)).status, 400);
      assert.equal((await send(upload, "POST", { ...payload, rightsConfirmed: false }, adminCookie)).status, 400);
      assert.equal((await send(upload, "POST", { ...payload, rights: "licensed" }, adminCookie)).status, 400);
      const issued = await send(upload, "POST", payload, adminCookie);
      assert.equal(issued.status, 201);
      const ticket = await issued.json();
      assert.equal(ticket.fields.type, "authenticated");
      assert.equal(ticket.fields.overwrite, "false");
      assert.ok(!JSON.stringify(ticket).includes(config.CLOUDINARY_API_SECRET));
      const id = ticket.id;
      const manage = root + "/admin/videos/" + id;
      const media = root + "/media/" + id;
      const social = "/social/videos/native-" + id;
      const otherEmail = "other-admin@example.test";
      await User.create({ name: "Other Admin", email: otherEmail, password, role: "admin", isEmailVerified: true });
      const otherAdmin = await login(otherEmail);
      assert.equal((await send(manage + "/complete", "POST", {}, otherAdmin)).status, 404);
      assert.equal((await send(manage + "/complete", "POST", {}, adminCookie)).status, 200);
      assert.equal((await send(media + "?preview=1", "GET", undefined, otherAdmin)).status, 404);
      assert.equal((await send(media + "?preview=1", "GET", undefined, adminCookie)).status, 200);
      assert.equal((await send(media, "GET", undefined, firstCookie)).status, 404);
      assert.equal((await send(social + "/like", "POST", {}, firstCookie)).status, 404);
      assert.equal((await send(manage, "PATCH", { publish: true }, adminCookie)).status, 200);
      const feed = await (await send(root + "/feed", "GET", undefined, firstCookie)).json();
      assert.equal(feed.items[0].id, "native-" + id);
      assert.equal(feed.items[0].mediaUrl, undefined);
      const poster = await upstream(api + root + "/poster/" + id, { headers: { Cookie: firstCookie }, redirect: "manual" });
      assert.equal(poster.status, 302);
      assert.equal(new URL(poster.headers.get("location")).searchParams.get("format"), "jpg");
      const ready = await send(media, "GET", undefined, firstCookie);
      assert.equal(ready.headers.get("cache-control"), "no-store");
      const delivery = new URL((await ready.json()).mediaUrl);
      assert.equal(delivery.hostname, "api.cloudinary.com");
      assert.equal(delivery.searchParams.get("type"), "authenticated");
      assert.equal((await send(social + "/like", "POST", {}, firstCookie)).status, 200);
      assert.equal((await send(social + "/comments", "POST", { text: "Sinov" }, firstCookie)).status, 201);
      assert.equal((await send(archive, "POST", { id: "native-" + id, title: "Tampered" }, firstCookie)).status, 204);
      assert.equal((await VideoArchive.findOne({ user: firstUser.id, videoId: "native-" + id })).video.title, payload.title);
      assert.equal((await send("/social/subscriptions/toggle", "POST", { channelId: feed.items[0].channelId, channelTitle: "Fake" }, firstCookie)).status, 200);
      valid = false;
      const rejected = await (await send(upload, "POST", payload, adminCookie)).json();
      assert.equal((await send(root + "/admin/videos/" + rejected.id + "/complete", "POST", {}, adminCookie)).status, 422);
      assert.equal((await send(manage, "DELETE", undefined, otherAdmin)).status, 404);
      assert.equal((await send(manage, "DELETE", undefined, adminCookie)).status, 409);
      assert.equal((await send(media, "GET", undefined, firstCookie)).status, 404);
      await NativeShort.updateOne({ _id: id }, { uploadExpiresAt: new Date(0) });
      assert.equal((await send(manage, "DELETE", undefined, adminCookie)).status, 200);
      assert.equal(destroyed, true);
    } finally {
      for (const key of Object.keys(config)) delete process.env[key];
      global.fetch.mock.restore();
    }
  });

  const reset = createToken();
  await User.updateOne({ _id: firstUser._id }, { $set: { passwordResetToken: reset.hash, passwordResetExpires: expires } });
  const resetBody = { token: reset.token, password: newPassword, passwordConfirm: newPassword };
  assert.equal((await send("/auth/reset-password", "POST", resetBody)).status, 200);
  assert.equal((await send("/auth/reset-password", "POST", resetBody)).status, 400);
  assert.equal((await send("/ai/conversations", "GET", undefined, firstCookie)).status, 401);
  firstCookie = await login(firstEmail, newPassword);

  const route = "/ai/conversations/local-test-session";
  const conversation = { title: "First chat", messages: [{ role: "user", content: "Hello" }], updatedAt: Date.now() };
  assert.equal((await send(route, "PUT", conversation, firstCookie)).status, 200);
  assert.equal((await send(route, "GET", undefined, secondCookie)).status, 404);
  assert.equal((await send(route, "DELETE", undefined, secondCookie)).status, 404);
  assert.equal((await send(route, "PUT", { ...conversation, title: "Second chat" }, secondCookie)).status, 200);
  const stale = await send(route, "PUT", { ...conversation, title: "Stale", updatedAt: conversation.updatedAt - 1000 }, firstCookie);
  assert.equal(stale.status, 200);
  assert.equal((await stale.json()).conversation.title, "First chat");
  const firstPage = await send("/ai/conversations?view=all", "GET", undefined, firstCookie);
  assert.deepEqual((await firstPage.json()).conversations.map(({ title }) => title), ["First chat"]);
  assert.equal((await (await send(route, "GET", undefined, secondCookie)).json()).conversation.title, "Second chat");

  const sharedTimestamp = new Date(conversation.updatedAt - 5_000);
  await AIConversation.insertMany(Array.from({ length: 22 }, (_, index) => ({
    user: firstUser._id, externalId: `page-${index}`, clientUpdatedAt: sharedTimestamp
  })));
  const pageOne = await (await send("/ai/conversations?view=all", "GET", undefined, firstCookie)).json();
  assert.equal(pageOne.conversations.length, 20);
  assert.ok(pageOne.nextCursor);
  const pageTwo = await (await send(`/ai/conversations?view=all&cursor=${encodeURIComponent(pageOne.nextCursor)}`, "GET", undefined, firstCookie)).json();
  assert.equal(pageTwo.conversations.length, 3);
  assert.equal(pageTwo.nextCursor, null);
  const ids = [...pageOne.conversations, ...pageTwo.conversations].map(({ id }) => id);
  assert.equal(new Set(ids).size, 23);

  const runAdmin = async ({ reset = false, expectedDatabase = dbName, email = adminEmail } = {}) => {
    const script = path.resolve(__dirname, "../scripts/manageAdmin.js");
    const child = spawn(process.execPath, [script, ...(reset ? ["--reset"] : [])], {
      cwd: tmpdir(),
      windowsHide: true,
      env: {
        SystemRoot: process.env.SystemRoot,
        MONGO_URI: "mongodb://127.0.0.1:27017/" + dbName,
        MONGO_DB_NAME: expectedDatabase,
        ADMIN_EMAIL: email,
        ADMIN_PASSWORD: "Other-Test-99!"
      }
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.stdin.end(reset ? newPassword : "");
    const [code] = await once(child, "close");
    for (const privateValue of [email, newPassword, "Other-Test-99!"]) {
      assert.ok(!(stdout + stderr).includes(privateValue));
    }
    return { code, output: JSON.parse((stdout || stderr).trim()) };
  };
  const report = await runAdmin();
  assert.equal(report.code, 0);
  assert.equal(report.output.password, "does_not_match");
  const wrongDatabase = await runAdmin({ reset: true, expectedDatabase: "another_database" });
  assert.equal(wrongDatabase.code, 1);
  assert.equal(wrongDatabase.output.reason, "mongodb_database_name_does_not_match");
  const nonAdmin = await runAdmin({ reset: true, email: secondEmail });
  assert.equal(nonAdmin.code, 1);
  assert.equal(nonAdmin.output.reason, "account_is_not_admin");
  const rotated = await runAdmin({ reset: true });
  assert.equal(rotated.code, 0);
  assert.equal(rotated.output.event, "admin_password_reset_completed");
  assert.equal((await send("/admin/stats", "GET", undefined, adminCookie)).status, 401);
  assert.equal((await send("/auth/login", "POST", { email: adminEmail, password: oldPassword })).status, 401);
  const rotatedCookie = await login(adminEmail, newPassword);
  assert.equal((await send("/admin/stats", "GET", undefined, rotatedCookie)).status, 200);
});
