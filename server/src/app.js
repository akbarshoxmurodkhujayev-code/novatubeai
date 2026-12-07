
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");
const path = require("path");

const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const ytRoutes = require("./routes/ytRoutes");
const socialRoutes = require("./routes/socialRoutes");
const aiRoutes = require("./routes/aiRoutes");
const aiConversationRoutes = require("./routes/aiConversationRoutes");

const app = express();

// Google Identity Services uses its hosted script, iframe, and token endpoints.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "script-src": ["'self'", "https://accounts.google.com/gsi/client"],
      "frame-src": ["'self'", "https://accounts.google.com/gsi/", "https://www.youtube.com", "https://www.youtube-nocookie.com"],
      "connect-src": ["'self'", "https://accounts.google.com/gsi/"],
      "img-src": ["'self'", "data:", "https:"]
    }
  }
}));

// CORS sozlamalari
const allowed = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((url) => url.trim());

const localhost = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;

app.use(
  cors({
    origin: (origin, callback) => {
      const isAllowed =
        !origin ||
        allowed.includes(origin) ||
        (process.env.NODE_ENV !== "production" &&
          localhost.test(origin));

      if (isAllowed) {
        return callback(null, true);
      }

      return callback(new Error("CORS ruxsat bermadi"));
    },
    credentials: true,
  })
);

// Middleware
app.use("/api/ai", express.json({ limit: "8mb" }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use("/uploads/profiles", express.static(path.join(__dirname, "uploads/profiles"), {
  fallthrough: false,
  maxAge: "1y",
  immutable: true,
  setHeaders: (response) => {
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  }
}));

// Rate limit
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1000,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Juda ko'p so'rov yuborildi. Keyinroq urinib ko'ring.",
    },
  })
);

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/yt", ytRoutes);
app.use("/api/social", socialRoutes);
app.use("/api/ai/conversations", aiConversationRoutes);
app.use("/api/ai", aiRoutes);

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "NewTube AI API ishlayapti",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API manzili topilmadi",
  });
});

// Global error handler
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  console.error("Server xatosi:", err.message);

  res.status(err.status || 500).json({
    success: false,
    message:
      err.status && err.status < 500
        ? err.message
        : "Serverda xatolik yuz berdi",
  });
});

module.exports = app;
