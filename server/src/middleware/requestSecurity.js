const { randomUUID } = require("node:crypto");
const { httpOrigin, isAllowedOrigin } = require("../config/http");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function requestContext(req, res, next) {
  req.id = randomUUID();
  res.set("X-Request-Id", req.id);
  const start = performance.now();
  res.once("finish", () => {
    if (res.statusCode < 500 && process.env.LOG_HTTP_REQUESTS !== "true") return;
    console.info(JSON.stringify({
      event: "http_request", requestId: req.id, method: req.method,
      route: req.route?.path, status: res.statusCode,
      durationMs: Math.round(performance.now() - start)
    }));
  });
  next();
}

function verifyBrowserOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get("Origin");
  const referer = req.get("Referer");
  const fetchSite = req.get("Sec-Fetch-Site");
  const trusted = origin ? isAllowedOrigin(origin) : referer ? isAllowedOrigin(httpOrigin(referer)) : !fetchSite;
  if (trusted) return next();
  res.status(403).json({ success: false, message: "So‘rov manbasiga ruxsat berilmadi." });
}

module.exports = { requestContext, verifyBrowserOrigin };
