const jwt = require("jsonwebtoken");
const User = require("../models/User");

const protect = async (req, res, next) => {
  try {
    const token = req.cookies.novatube_token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Avval tizimga kiring"
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    const user = await User.findById(decoded.id).select("+authVersion");

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "Foydalanuvchi topilmadi yoki hisob faol emas"
      });
    }
    if ((decoded.authVersion || 0) !== (user.authVersion || 0)) {
      return res.status(401).json({ success: false, message: "Sessiya bekor qilingan. Qayta kiring." });
    }
    if (!user.isEmailVerified) {
      return res.status(403).json({ success: false, message: "Avval emailingizni tasdiqlang" });
    }

    req.user = user;

    next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Sessiya yaroqsiz yoki muddati tugagan"
    });
  }
};

const optionalAuth = async (req, res, next) => {
  const token = req.cookies.novatube_token;
  if (!token) return next();
  if (!process.env.JWT_SECRET) return next(new Error("JWT_SECRET sozlanmagan"));

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error.name !== "JsonWebTokenError" && error.name !== "TokenExpiredError") {
      return next(error);
    }
    res.clearCookie("novatube_token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/"
    });
    return next();
  }

  try {
    const user = await User.findById(decoded.id).select("+authVersion");
    if (
      user &&
      user.isActive &&
      user.isEmailVerified &&
      (decoded.authVersion || 0) === (user.authVersion || 0)
    ) {
      req.user = user;
      return next();
    }
    res.clearCookie("novatube_token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/"
    });
    return next();
  } catch (error) {
    return next(error);
  }
};

// Faqat adminlar uchun
const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === "admin") {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: "Bu amal faqat administrator uchun"
  });
};

module.exports = {
  protect,
  optionalAuth,
  adminOnly
};