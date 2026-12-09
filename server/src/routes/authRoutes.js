
const express = require("express");
const apiLimiter = require("../middleware/rateLimits");
const authInput = require("../middleware/authInput");

const {
  register,
  usernameAvailability,
  verifyEmail,
  resendVerification,
  registrationStatus,
  googleLogin,
  forgotPassword,
  resetPassword,
  updateProfile,
  login,
  logout
} = require("../controllers/authController");

const {
  protect,
  optionalAuth
} = require("../middleware/authMiddleware");

const router = express.Router();

const loginLimiter = apiLimiter({ windowMs: 15 * 60 * 1000, limit: 20 });
const registrationLimiter = apiLimiter({ windowMs: 15 * 60 * 1000, limit: 15 });
const verificationLimiter = apiLimiter({ windowMs: 60 * 60 * 1000, limit: 10 });
const statusLimiter = apiLimiter({ windowMs: 60_000, limit: 90 });
const recoveryLimiter = apiLimiter({ windowMs: 60 * 60 * 1000, limit: 5 });
const availabilityLimiter = apiLimiter({ windowMs: 15 * 60 * 1000, limit: 60 });
const profileLimiter = apiLimiter({ windowMs: 15 * 60 * 1000, limit: 15, identity: true });
const json = express.json({ limit: "16kb", inflate: false });
const form = express.urlencoded({ limit: "16kb", extended: false, inflate: false });
const avatarJson = express.json({ limit: "480kb", inflate: false });

router.get("/config", (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({
    success: true,
    googleClientId: process.env.GOOGLE_CLIENT_ID || ""
  });
});

// CURRENT USER
router.get("/me", optionalAuth, (req, res) => {
  if (!req.user) {
    return res.status(200).json({ success: true, user: null });
  }
  return res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
      avatar: req.user.avatar,
      isEmailVerified: req.user.isEmailVerified
    }
  });
});

router.put("/profile", protect, profileLimiter, avatarJson, authInput("profile"), updateProfile);
router.post("/username-availability", availabilityLimiter, json, form, authInput("availability"), usernameAvailability);

// REGISTER
router.post("/register", registrationLimiter, json, form, authInput("register"), register);
router.post("/verify-email", verificationLimiter, json, form, authInput("verify"), verifyEmail);
router.post("/resend-verification", verificationLimiter, json, form, authInput("email"), resendVerification);
router.post("/registration-status", statusLimiter, json, authInput("registrationStatus"), registrationStatus);
router.post("/registration-resend", verificationLimiter, json, authInput("registrationStatus"), resendVerification);
router.post("/google", loginLimiter, json, form, authInput("google"), googleLogin);
router.post("/forgot-password", recoveryLimiter, json, form, authInput("email"), forgotPassword);
router.post("/reset-password", recoveryLimiter, json, form, authInput("reset"), resetPassword);

// LOGIN
router.post("/login", loginLimiter, json, form, authInput("login"), login);

// LOGOUT
router.post("/logout", logout);

module.exports = router;
