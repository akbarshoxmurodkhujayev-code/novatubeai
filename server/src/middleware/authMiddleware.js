const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { SESSION_COOKIE, clearSession } = require("../config/http");

const sessionFields = "name username email role avatar isActive isEmailVerified +authVersion";

function decodeSession(token) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET sozlanmagan");
  return jwt.verify(token, secret, { algorithms: ["HS256"], maxAge: "7d" });
}

async function resolveSession(req, res, next, optional) {
  const token = req.cookies[SESSION_COOKIE];
  const unauthorized = (message) => optional ? next() : res.status(401).json({ success: false, message });
  if (!token) return unauthorized("Avval tizimga kiring");

  let decoded;
  try {
    decoded = decodeSession(token);
  } catch (error) {
    if (!(error instanceof jwt.JsonWebTokenError)) return next(error);
  }

  const user = /^[a-f\d]{24}$/i.test(decoded?.id ?? "")
    ? await User.findById(decoded.id).select(sessionFields)
    : null;
  if (!user || !user.isActive || (decoded.authVersion || 0) !== (user.authVersion || 0)) {
    clearSession(res);
    return unauthorized("Sessiya yaroqsiz yoki muddati tugagan");
  }
  if (!user.isEmailVerified) {
    if (optional) return next();
    return res.status(403).json({ success: false, message: "Avval emailingizni tasdiqlang" });
  }
  const expectedAccount = req.get("X-Expected-Account");
  if (!optional && expectedAccount !== undefined && expectedAccount !== String(user._id)) {
    return res.status(409).json({ success: false, message: "Hisob o‘zgardi. Sahifani qayta oching." });
  }
  req.user = user;
  return next();
}

const protect = (req, res, next) => resolveSession(req, res, next, false);
const optionalAuth = (req, res, next) => resolveSession(req, res, next, true);
const adminOnly = (req, res, next) => req.user?.role === "admin"
  ? next()
  : res.status(403).json({ success: false, message: "Bu amal faqat administrator uchun" });

module.exports = { protect, optionalAuth, adminOnly };
