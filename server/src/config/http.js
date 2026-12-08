const { StartupError } = require("./startupDiagnostics");

const production = process.env.NODE_ENV === "production";
const SESSION_COOKIE = "novatube_token";
const SESSION_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function httpOrigin(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

const allowedOrigins = new Set((process.env.CLIENT_URL || (production ? "" : "http://localhost:5173"))
  .split(",").map((value) => httpOrigin(value.trim()))
  .filter((origin) => origin && (!production || origin.startsWith("https://"))));
const localhost = /^http:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/;

function isAllowedOrigin(origin) {
  return allowedOrigins.has(origin) || (!production && localhost.test(origin));
}

function trustProxyHops() {
  const value = process.env.TRUST_PROXY_HOPS || "0";
  if (!/^[0-3]$/.test(value)) throw new StartupError("expected_integer_between_0_and_3", "TRUST_PROXY_HOPS");
  return Number(value);
}

function cookieOptions() {
  const sameSite = production && process.env.SESSION_COOKIE_SAME_SITE === "none" ? "none" : "lax";
  return { httpOnly: true, secure: production, sameSite, partitioned: sameSite === "none", path: "/" };
}

function setSession(res, token) {
  const options = cookieOptions();
  if (options.partitioned) res.clearCookie(SESSION_COOKIE, { ...options, partitioned: false });
  res.cookie(SESSION_COOKIE, token, { ...options, maxAge: SESSION_AGE_MS });
}

function clearSession(res) {
  const options = cookieOptions();
  res.clearCookie(SESSION_COOKIE, options);
  if (production) res.clearCookie(SESSION_COOKIE, { ...options, sameSite: "none", partitioned: !options.partitioned });
}

module.exports = { production, SESSION_COOKIE, httpOrigin, isAllowedOrigin, trustProxyHops, hasClientOrigin: () => allowedOrigins.size > 0, setSession, clearSession };
