const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

function apiLimiter({ windowMs, limit, identity = false, skip }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    ...(skip ? { skip } : {}),
    ...(identity ? {
      keyGenerator: (req) => req.user ? `user:${req.user._id}` : `ip:${ipKeyGenerator(req.ip)}`
    } : {}),
    handler(req, res) {
      const reset = req.rateLimit.resetTime?.getTime() ?? Date.now() + windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
      res.set("Retry-After", String(retryAfterSeconds));
      res.status(429).json({
        success: false,
        message: "Juda ko‘p so‘rov yuborildi. Birozdan keyin qayta urinib ko‘ring.",
        retryAfterSeconds
      });
    }
  });
}

module.exports = apiLimiter;
