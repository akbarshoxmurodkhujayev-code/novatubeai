const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFile, spawn } = require("node:child_process");
const { randomBytes, randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { mkdtemp, rmdir } = require("node:fs/promises");
const { createServer } = require("node:net");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");
const { setTimeout: delay } = require("node:timers/promises");
const mongoose = require("mongoose");
const { describeStartupError } = require("../src/config/startupDiagnostics");

const exec = promisify(execFile);
const entrypoint = path.resolve(__dirname, "../src/server.js");

async function startupOptions(t, overrides) {
  const cwd = await mkdtemp(path.join(tmpdir(), "novatube-startup-"));
  t.after(() => rmdir(cwd));
  const env = {
    // A separate working directory and explicit test variables avoid loading the project's .env.
    SystemRoot: process.env.SystemRoot,
    NODE_ENV: "production",
    JWT_SECRET: randomBytes(32).toString("hex"),
    CLIENT_URL: "https://frontend.example.test",
    MONGO_URI: "mongodb://127.0.0.1:27017",
    TRUST_PROXY_HOPS: "0",
    ...overrides
  };
  return { cwd, env, windowsHide: true };
}

async function runStartup(t, overrides) {
  const options = await startupOptions(t, overrides);
  const { env } = options;
  try {
    await exec(process.execPath, [entrypoint], { ...options, timeout: 18_000 });
  } catch (error) {
    assert.equal(error.code, 1, error.stderr);
    const output = error.stdout + "\n" + error.stderr;
    const events = output.split(/\r?\n/).filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
    const failure = events.find(({ event }) => event === "server_start_failed");
    assert.ok(failure, "Expected a structured startup failure");
    assert.ok(!output.includes(env.JWT_SECRET));
    assert.ok(!output.includes(env.MONGO_URI));
    if (env.ADMIN_PASSWORD) assert.ok(!output.includes(env.ADMIN_PASSWORD));
    if (env.ADMIN_EMAIL) assert.ok(!output.includes(env.ADMIN_EMAIL));
    return { failure, events };
  }
  assert.fail("Expected startup to exit with a failure");
}

test("environment failures include the exact variable and no configuration values", async (t) => {
  const scenarios = [
    [{ JWT_SECRET: "short-test-value" }, "JWT_SECRET", "secret_must_be_at_least_32_bytes"],
    [{ CLIENT_URL: "http://frontend.example.test" }, "CLIENT_URL", "at_least_one_valid_https_origin_required"],
    [{ TRUST_PROXY_HOPS: "true" }, "TRUST_PROXY_HOPS", "expected_integer_between_0_and_3"],
    [{ MONGO_URI: "redacted-test-input" }, "MONGO_URI", "expected_mongodb_connection_uri"],
    [{ PORT: "65536" }, "PORT", "expected_integer_between_1_and_65535"]
  ];
  for (const [env, variable, reason] of scenarios) {
    const { failure } = await runStartup(t, env);
    assert.equal(failure.stage, "environment_validation");
    assert.equal(failure.variable, variable);
    assert.equal(failure.reason, reason);
  }
});

test("driver diagnostics classify Atlas errors without copying raw messages", () => {
  assert.deepEqual(describeStartupError({ code: 8000, message: "bad auth: private driver detail" }),
    { reason: "mongodb_authentication_failed", code: 8000 });
  const nested = { name: "MongooseServerSelectionError", reason: { servers: new Map([
    ["not-for-logs", { error: { code: 13, message: "private driver detail" } }]
  ]) } };
  assert.deepEqual(describeStartupError(nested), { reason: "mongodb_permission_denied", code: 13 });
  assert.deepEqual(describeStartupError({ code: "secret-shaped-value", message: "private driver detail" }),
    { reason: "unexpected_startup_error" });
});

test("admin bootstrap diagnosis and HTTP binding with real MongoDB", {
  skip: process.env.NOVATUBE_TEST_LOCAL_DB !== "1"
}, async (t) => {
  const dbName = `novatube_startup_test_${randomUUID().replaceAll("-", "")}`;
  const MONGO_URI = `mongodb://127.0.0.1:27017/${dbName}`;
  const client = new mongoose.mongo.MongoClient(MONGO_URI);
  await client.connect();
  t.after(async () => {
    try {
      if (/^novatube_startup_test_[a-f0-9]{32}$/.test(dbName)) await client.db(dbName).dropDatabase();
    } finally {
      await client.close();
    }
  });
  const busyPort = createServer();
  busyPort.listen(0, "0.0.0.0");
  await once(busyPort, "listening");
  t.after(() => busyPort.listening && new Promise((resolve) => busyPort.close(resolve)));

  const base = { MONGO_URI, PORT: String(busyPort.address().port), ADMIN_EMAIL: "starter@example.test" };
  const invalid = await runStartup(t, { ...base, ADMIN_PASSWORD: "password-test-only-55!" });
  assert.equal(invalid.failure.stage, "admin_configuration_validation");
  assert.equal(invalid.failure.variable, "ADMIN_PASSWORD");
  assert.equal(invalid.failure.reason, "password_too_common");
  assert.ok(invalid.events.some(({ stage, event }) => stage === "mongodb_user_collection_permissions" && event === "server_start_stage_completed"));
  const users = client.db(dbName).collection("users");
  assert.equal(await users.countDocuments(), 0);

  const valid = await runStartup(t, { ...base, ADMIN_PASSWORD: "Local-bootstrap-85!" });
  assert.equal(valid.failure.stage, "http_startup");
  assert.equal(valid.failure.reason, "http_port_in_use");
  assert.ok(valid.events.some(({ stage, outcome }) => stage === "admin_account_creation" && outcome === "created"));
  assert.equal((await users.findOne({ email: base.ADMIN_EMAIL })).role, "admin");

  const restart = await runStartup(t, { ...base, ADMIN_PASSWORD: "password-test-only-55!" });
  assert.equal(restart.failure.stage, "http_startup");
  assert.ok(restart.events.some(({ stage, reason }) => stage === "admin_account_creation" && reason === "admin_already_exists"));
  assert.equal(await users.countDocuments(), 1);

  await new Promise((resolve) => busyPort.close(resolve));
  const options = await startupOptions(t, { ...base, ADMIN_PASSWORD: "password-test-only-55!" });
  const healthy = spawn(process.execPath, [entrypoint], options);
  let output = "";
  healthy.stdout.on("data", (chunk) => { output += chunk; });
  healthy.stderr.resume();
  try {
    const deadline = Date.now() + 8_000;
    while (!output.includes('"event":"server_listening"') && healthy.exitCode === null && Date.now() < deadline) {
      await delay(50);
    }
    assert.ok(output.includes('"event":"server_listening"'));
    const readiness = await fetch(`http://127.0.0.1:${base.PORT}/api/health/ready`);
    assert.equal(readiness.status, 200);
    assert.deepEqual(await readiness.json(), { success: true, status: "ready" });
  } finally {
    if (healthy.exitCode === null && healthy.signalCode === null) {
      const exited = once(healthy, "exit");
      healthy.kill();
      await exited;
    }
  }
});
