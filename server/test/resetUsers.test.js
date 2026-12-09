const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const { test } = require("node:test");
const { promisify } = require("node:util");
const { mongo: { MongoClient, ObjectId, BSON } } = require("mongoose");
const { accountSnapshot, checkedTarget, deleteOrdinaryUsers } = require("../scripts/resetUsers");

const exec = promisify(execFile);
const entrypoint = path.resolve(__dirname, "../scripts/resetUsers.js");

test("reset target requires matching explicit host and database without exposing URI credentials", () => {
  const uri = "mongodb+srv://operator:mock-secret%40example@cluster.example.test/novatube?retryWrites=true";
  const target = { host: "cluster.example.test", database: "novatube" };
  assert.deepEqual(checkedTarget(uri, target), target);
  assert.throws(() => checkedTarget(uri, { ...target, database: "test" }), /mos kelishi/);
  assert.throws(() => checkedTarget(uri, { ...target, host: "other.example.test" }), /mos kelishi/);
  assert.throws(() => checkedTarget(uri.replace("/novatube?", "/?"), target), /baza nomi/);
  assert.throws(() => checkedTarget(uri.replace("/novatube?", "/admin?"), { ...target, database: "admin" }), /mos kelishi/);
});

test("execution refuses a noninteractive terminal before connecting", async () => {
  const host = "unreachable.example.test";
  const env = { SystemRoot: process.env.SystemRoot, RESET_MONGO_URI: "mongodb://operator:mock-secret@" + host + "/novatube" };
  await assert.rejects(exec(process.execPath, [entrypoint, "--host", host, "--database", "novatube", "--execute"], { env }),
    (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /interaktiv terminal/);
      assert.ok(!error.stderr.includes("mock-secret"));
      assert.equal(error.stdout, "");
      return true;
    });
});

test("dry-run reports dependencies and a simulated reset retains admin records byte-for-byte", {
  skip: process.env.NOVATUBE_TEST_LOCAL_DB !== "1"
}, async (t) => {
  const database = "novatube_reset_test_" + randomUUID().replaceAll("-", "");
  const host = "127.0.0.1:27017";
  const uri = "mongodb://" + host + "/" + database;
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 });
  await client.connect();
  const db = client.db();
  t.after(async () => {
    try {
      if (/^novatube_reset_test_[a-f0-9]{32}$/.test(db.databaseName)) await db.dropDatabase();
    } finally {
      await client.close();
    }
  });

  const users = db.collection("users");
  const ordinary = { _id: new ObjectId(), role: "user", isEmailVerified: true, avatar: "/uploads/profiles/example.jpg" };
  const unverified = { _id: new ObjectId(), role: "user", isEmailVerified: false };
  const admin = { _id: new ObjectId(), role: "admin", isEmailVerified: true, password: "mock-hash-value", authVersion: 4 };
  const unknown = { _id: new ObjectId(), role: ["user", "admin"], isEmailVerified: true };
  await users.insertMany([ordinary, unverified, admin, unknown]);

  const ownedCollections = ["aiconversations", "aimemories", "aiworkspaceitems", "subscriptions", "comments", "likes"];
  for (const name of ownedCollections) {
    await db.collection(name).insertMany([{ user: unverified._id }, { user: ordinary._id }, { user: admin._id }, { user: new ObjectId() }]);
  }

  const env = { SystemRoot: process.env.SystemRoot, RESET_MONGO_URI: uri };
  const { stdout } = await exec(process.execPath, [entrypoint, "--host", host, "--database", database], { env });
  const [target, preview] = stdout.trim().split(/\r?\n/).map(JSON.parse);
  assert.deepEqual(target, { event: "reset_target", mode: "dry-run", host, database, collection: "users" });
  assert.equal(preview.event, "reset_preview");
  assert.equal(preview.ordinary, 2);
  assert.equal(preview.unverified, 1);
  assert.equal(preview.unverifiedOrdinary, 1);
  assert.equal(preview.administrators, 1);
  assert.equal(preview.otherRoles, 1);
  assert.equal(preview.avatarReferences, 1);
  assert.deepEqual(preview.uniqueDisplayNameIndexes, []);
  assert.deepEqual(preview.related.map(({ collection }) => collection).sort(), ownedCollections.toSorted());
  assert.ok(preview.related.every(({ potentialOrphans, existingOrphans }) => potentialOrphans === 1 && existingOrphans === 1));
  assert.ok(!stdout.includes(admin.password));
  assert.equal(await users.countDocuments(), 4);

  // The actual MongoDB filter runs as a read on the disposable test database.
  // Only the in-memory representation receives deletion effects.
  const fixture = db.collection("reset_simulation");
  const pending = Array.from({ length: 5 }, () => ({ _id: new ObjectId(), role: "user", isEmailVerified: false }));
  await fixture.insertMany([...pending, admin]);
  const retained = new Map((await fixture.find().sort({ _id: 1 }).toArray()).map((user) => [String(user._id), user]));
  const session = { withTransaction: (callback) => callback() };
  const simulatedClient = { withSession: (callback) => callback(session) };
  const simulatedUsers = {
    find() {
      return { sort: () => [...retained.values()].map((user) => BSON.serialize(user)) };
    },
    async deleteMany(filter, { collation }) {
      assert.deepEqual(filter._id.$in, pending.map(({ _id }) => _id));
      const matching = await fixture.find(filter, { collation }).toArray();
      for (const user of matching) retained.delete(String(user._id));
      return { deletedCount: matching.length };
    }
  };
  const reviewed = await accountSnapshot(fixture);
  await assert.rejects(deleteOrdinaryUsers(simulatedClient, simulatedUsers, { ...reviewed, fingerprint: "stale" }), /mos emas/);
  await assert.rejects(deleteOrdinaryUsers(simulatedClient, simulatedUsers, {
    ...reviewed, ids: [new ObjectId(), ...reviewed.ids.slice(1)]
  }), /mos emas/);
  retained.get(String(pending[0]._id)).isEmailVerified = true;
  await assert.rejects(deleteOrdinaryUsers(simulatedClient, simulatedUsers, reviewed), /tarkibi mos kelmadi/);
  retained.get(String(pending[0]._id)).isEmailVerified = false;
  assert.equal(retained.size, 6);
  assert.equal(await deleteOrdinaryUsers(simulatedClient, simulatedUsers, reviewed), 5);
  assert.deepEqual([...retained.values()], [admin]);
  assert.equal(await users.countDocuments(), 4);
  assert.equal(await fixture.countDocuments(), 6);
});
