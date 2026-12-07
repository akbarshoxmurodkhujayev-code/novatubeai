
const express = require("express");
const rateLimit = require("express-rate-limit");

const {
  register,
  usernameAvailability,
  verifyEmail,
  resendVerification,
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

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: {
    success: false,
    message: "Juda ko'p urinish. Birozdan keyin qayta urinib ko'ring."
  }
});
const verificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: { success: false, message: "Juda ko'p tasdiqlash urinishlari. Keyinroq qayta urinib ko'ring." }
});
const recoveryLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { success: false, message: "Juda ko'p urinish. Bir soatdan keyin qayta urinib ko'ring." }
});
const availabilityLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  message: { success: false, message: "Juda ko'p tekshiruv. Keyinroq qayta urinib ko'ring." }
});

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

router.put("/profile", protect, updateProfile);
router.post("/username-availability", availabilityLimiter, usernameAvailability);

// REGISTER
router.post("/register", authLimiter, register);
router.post("/verify-email", verificationLimiter, verifyEmail);
router.post("/resend-verification", verificationLimiter, resendVerification);
router.post("/google", authLimiter, googleLogin);
router.post("/forgot-password", recoveryLimiter, forgotPassword);
router.post("/reset-password", recoveryLimiter, resetPassword);

// LOGIN
router.post("/login", authLimiter, login);

// LOGOUT
router.post("/logout", logout);

module.exports = router;
