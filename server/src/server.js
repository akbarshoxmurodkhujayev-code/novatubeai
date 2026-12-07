require("dotenv").config({ quiet: true });

const mongoose = require("mongoose");
const app = require("./app");
const connectDB = require("./config/db");
const seed = require("./config/seedAdmin");
const { production, hasClientOrigin } = require("./config/http");

async function startServer() {
  const secret = process.env.JWT_SECRET;
  if (!secret || (production && (Buffer.byteLength(secret) < 32 || /^replace|^change|^your/i.test(secret)))) {
    console.error(JSON.stringify({ event: "server_invalid_config", variable: "JWT_SECRET" }));
    throw new Error("Invalid JWT_SECRET");
  }
  if (production && !hasClientOrigin()) {
    console.error(JSON.stringify({ event: "server_invalid_config", variable: "CLIENT_URL" }));
    throw new Error("Invalid CLIENT_URL");
  }
  await connectDB();
  await seed();
  const server = app.listen(Number(process.env.PORT || 5000), "0.0.0.0", () => {
    console.info(JSON.stringify({ event: "server_listening" }));
  });
  server.requestTimeout = 60_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;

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
  server.once("error", () => {
    process.exitCode = 1;
    console.error(JSON.stringify({ event: "server_listen_failed" }));
    shutdown();
  });
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

startServer().catch(async (error) => {
  console.error(JSON.stringify({ event: "server_start_failed", type: error.name, code: Number(error.code) || undefined }));
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
