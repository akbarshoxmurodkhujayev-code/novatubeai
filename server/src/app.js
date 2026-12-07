const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const { isAllowedOrigin } = require("./config/http");
const apiLimiter = require("./middleware/rateLimits");
const { requestContext, verifyBrowserOrigin } = require("./middleware/requestSecurity");
const { avatarDirectory } = require("./services/avatarStorage");

const app = express();
const trustedHops = process.env.TRUST_PROXY_HOPS || "0";
if (!/^[0-3]$/.test(trustedHops)) throw new Error("TRUST_PROXY_HOPS must be between 0 and 3");
app.set("trust proxy", Number(trustedHops));
app.locals.draining = false;

app.use(requestContext);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    callback(null, Boolean(origin && isAllowedOrigin(origin)));
  },
  credentials: true,
  exposedHeaders: ["Retry-After", "RateLimit", "RateLimit-Policy", "X-Request-Id"]
}));
app.use("/uploads/profiles", express.static(avatarDirectory, {
  fallthrough: false,
  maxAge: "1y",
  immutable: true,
  setHeaders(res) {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  }
}));

app.get(["/api/health", "/api/health/live"], (req, res) => {
  res.set("Cache-Control", "no-store").json({ success: true, status: "live" });
});
app.get("/api/health/ready", (req, res) => {
  const ready = !app.locals.draining && mongoose.connection.readyState === 1;
  res.set("Cache-Control", "no-store").status(ready ? 200 : 503)
    .json({ success: ready, status: ready ? "ready" : "unavailable" });
});

app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (app.locals.draining) return res.status(503).json({ success: false, message: "Xizmat vaqtincha band." });
  next();
});
app.use("/api", verifyBrowserOrigin);
app.use("/api", apiLimiter({ windowMs: 15 * 60 * 1000, limit: 1000 }));
app.use("/api", cookieParser());

const json = express.json({ limit: "32kb", inflate: false });
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/admin", json, require("./routes/adminRoutes"));
app.use("/api/yt", require("./routes/ytRoutes"));
app.use("/api/social", json, require("./routes/socialRoutes"));
app.use("/api/ai/conversations", require("./routes/aiConversationRoutes"));
app.use("/api/ai", require("./routes/aiRoutes"));

app.use((req, res) => {
  res.status(404).json({ success: false, message: "API manzili topilmadi" });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
  if (status >= 500) console.error(JSON.stringify({ event: "api_error", status, requestId: req.id, type: error.name }));
  const messages = {
    400: "So‘rov ma’lumotlari noto‘g‘ri.",
    404: "Manzil topilmadi.",
    413: "So‘rov hajmi ruxsat etilgan chegaradan katta.",
    415: "So‘rov formati qo‘llab-quvvatlanmaydi.",
    503: "Xizmat vaqtincha ishlamayapti."
  };
  res.set("Cache-Control", "no-store").status(status).json({
    success: false,
    message: messages[status] || "Serverda xatolik yuz berdi",
    requestId: req.id
  });
});

module.exports = app;
