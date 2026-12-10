const { once } = require("node:events");
const { StartupError, describeStartupError, runStartupStage, startupLog } = require("./config/startupDiagnostics");

function validateEnvironment() {
  require("dotenv").config({ quiet: true });
  const { production, hasClientOrigin, trustProxyHops } = require("./config/http");
  const { validateMongoUri } = require("./config/db");

  const secret = process.env.JWT_SECRET;
  if (!secret?.trim()) throw new StartupError("required_value_missing", "JWT_SECRET");
  if (production && Buffer.byteLength(secret) < 32) {
    throw new StartupError("secret_must_be_at_least_32_bytes", "JWT_SECRET");
  }
  if (production && /^(replace|change|your)/i.test(secret.trim())) {
    throw new StartupError("placeholder_secret", "JWT_SECRET");
  }
  if (production && !hasClientOrigin()) {
    throw new StartupError("at_least_one_valid_https_origin_required", "CLIENT_URL");
  }

  const proxyHops = trustProxyHops();
  validateMongoUri();
  const portValue = process.env.PORT || "5000";
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || port < 1 || port > 65535) {
    throw new StartupError("expected_integer_between_1_and_65535", "PORT");
  }
  return { port, proxyHops };
}

async function startServer() {
  const { port } = await runStartupStage("environment_validation", validateEnvironment,
    ({ proxyHops }) => ({ trustProxyHops: proxyHops }));
  const mongoose = require("mongoose");
  const { connectDB } = require("./config/db");

  await runStartupStage("mongodb_connection", connectDB, (details) => details);
  const seedAdmin = await runStartupStage("mongodb_user_collection_permissions", async () => {
    const admin = require("./config/seedAdmin");
    await admin.checkUserCollection();
    return admin.seedAdmin;
  }, () => ({ outcome: "readable_and_initialized" }));
  await seedAdmin();
  await runStartupStage("mongodb_video_archive_indexes", () => require("./models/VideoArchive").init());

  await runStartupStage("http_startup", async () => {
    const app = require("./app");
    const server = app.listen(port, "0.0.0.0");
    server.requestTimeout = 60_000;
    server.headersTimeout = 15_000;
    server.keepAliveTimeout = 5_000;
    await once(server, "listening");

    const shutdown = () => {
      if (app.locals.draining) return;
      app.locals.draining = true;
      const deadline = setTimeout(() => {
        server.closeAllConnections();
        process.exit(1);
      }, 20_000);
      server.close(async (error) => {
        try {
          await mongoose.disconnect();
          if (error) process.exitCode = 1;
        } catch {
          process.exitCode = 1;
        } finally {
          clearTimeout(deadline);
        }
      });
    };

    server.on("error", (error) => {
      startupLog("server_start_failed", "http_runtime", describeStartupError(error));
      process.exitCode = 1;
      shutdown();
    });
    process.once("SIGTERM", shutdown);
    process.once("SIGINT", shutdown);
  }, () => ({ port }));
  startupLog("server_listening", "http_startup", { port });
}

startServer().catch(async () => {
  process.exitCode = 1;
  try {
    await require("mongoose").disconnect();
  } catch {
    // Startup failure already has a sanitized diagnostic.
  }
});
