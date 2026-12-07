
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const { OAuth2Client } = require("google-auth-library");
const { sendVerificationLink, sendPasswordResetLink } = require("../services/mailService");
const { normalizeUsername, isValidEmail, validatePassword } = require("../utils/authValidation");

const emailErrorMessage = (error) => {
  const providerMessage = String(error.response || error.message || "");
  if (Number(error.responseCode) === 525 || /unauthorized ip address/i.test(providerMessage)) {
    return "Brevo ushbu server IP manzilidan email yuborishga ruxsat bermadi. Brevo sozlamalarida server IP manzilini ruxsat etilganlar ro'yxatiga qo'shing.";
  }
  if (Number(error.responseCode) === 535 || /authentication failed|invalid login/i.test(providerMessage)) {
    return "Brevo SMTP login yoki kaliti noto'g'ri. Brevo'dan yangi SMTP key oling (web API key emas), SMTP login bilan server/.env ni yangilang va backendni qayta ishga tushiring.";
  }
  return "Email yuborilmadi. SMTP va tasdiqlangan yuboruvchi email sozlamalarini tekshiring.";
};

const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET sozlanmagan");
  }

  return jwt.sign(
    { id: user._id, authVersion: user.authVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000
};

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  username: user.username,
  role: user.role,
  avatar: user.avatar,
  isEmailVerified: user.isEmailVerified
});

const createActionToken = () => {
  const token = crypto.randomBytes(32).toString("hex");
  return { token, hash: crypto.createHash("sha256").update(token).digest("hex") };
};

const createUniqueUsername = async (name) => {
  const base = normalizeUsername(name);
  if (!(await User.exists({ username: base }))) return base;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const suffix = crypto.randomInt(1000, 100000).toString();
    const candidate = `${base.slice(0, 30 - suffix.length - 1)}-${suffix}`;
    if (!(await User.exists({ username: candidate }))) return candidate;
  }
  throw new Error("Unikal username yaratilmadi");
};

exports.usernameAvailability = async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (name.length < 2 || name.length > 50) {
    return res.status(200).json({ success: true, available: false, message: "Ism 2-50 belgi orasida bo'lsin" });
  }
  const username = normalizeUsername(name);
  const email = String(req.body.email || "").trim().toLowerCase();
  const owner = await User.findOne({ username }).select("email");
  const available = !owner || (isValidEmail(email) && owner.email === email);
  return res.json({ success: true, available, username });
};

exports.register = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const passwordConfirm = String(req.body.passwordConfirm || req.body.confirmPassword || "");

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Email manzili noto'g'ri"
      });
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      return res.status(400).json({
        success: false,
        message: passwordError
      });
    }
    if (password !== passwordConfirm) {
      return res.status(400).json({ success: false, message: "Parollar bir-biriga mos emas" });
    }

    if (name.length < 2 || name.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Ism 2-50 belgi orasida bo'lsin"
      });
    }

    const existingUser = await User.findOne({ email }).select("+verificationResendAvailableAt");

    if (existingUser?.isEmailVerified) {
      return res.status(409).json({
        success: false,
        message: "Bu email allaqachon ro'yxatdan o'tgan"
      });
    }
    if (existingUser?.verificationResendAvailableAt && existingUser.verificationResendAvailableAt > new Date()) {
      const retryAfterSeconds = Math.ceil((existingUser.verificationResendAvailableAt - new Date()) / 1000);
      return res.status(429).json({
        success: false,
        message: `Tasdiqlash havolasini ${retryAfterSeconds} soniyadan keyin qayta yuboring`,
        retryAfterSeconds
      });
    }

    const username = normalizeUsername(name);
    const usernameOwner = await User.findOne({ username });
    if (usernameOwner && String(usernameOwner._id) !== String(existingUser?._id)) {
      return res.status(409).json({ success: false, message: "Bu taxallus band. Boshqasini tanlang." });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const { token, hash } = createActionToken();
    let user = existingUser;
    if (existingUser) {
      user.name = name;
      user.username = username;
      user.password = hashedPassword;
      user.emailVerificationToken = hash;
      user.emailVerificationExpires = new Date(Date.now() + 30 * 60 * 1000);
      user.verificationResendAvailableAt = new Date(Date.now() + 60_000);
    } else {
      user = new User({
        name,
        username,
        email,
        password: hashedPassword,
        emailVerificationToken: hash,
        emailVerificationExpires: new Date(Date.now() + 30 * 60 * 1000),
        verificationResendAvailableAt: new Date(Date.now() + 60_000),
        isEmailVerified: false
      });
    }
    await user.save();

    try {
      await sendVerificationLink({ email, name, token });
    } catch (error) {
      console.error("Tasdiqlash havolasi yuborilmadi:", error.message);
      user.emailVerificationToken = undefined;
      user.emailVerificationExpires = undefined;
      user.verificationResendAvailableAt = undefined;
      await user.save();
      return res.status(503).json({ success: false, message: emailErrorMessage(error) });
    }

    return res.status(201).json({
      success: true,
      message: "Tasdiqlash havolasi emailingizga yuborildi",
      requiresVerification: true,
      email
    });

  } catch (error) {
    console.error("Register xatosi:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: error.keyPattern?.username ? "Bu taxallus band. Boshqasini tanlang." : "Bu email allaqachon ro'yxatdan o'tgan"
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    return res.status(500).json({
      success: false,
      message: "Serverda xatolik yuz berdi"
    });
  }
};

exports.login = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email va parolni kiriting"
      });
    }

    const user = await User.findOne({ email }).select("+password +authVersion");

    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: "Email yoki parol noto'g'ri"
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Email yoki parol noto'g'ri"
      });
    }

    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        message: "Avval emailingizga yuborilgan havola orqali tasdiqlang"
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Hisobingiz vaqtincha bloklangan"
      });
    }

    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user);

    res.cookie("novatube_token", token, cookieOptions);

    return res.status(200).json({
      success: true,
      message: "Tizimga muvaffaqiyatli kirdingiz",
      user: publicUser(user)
    });

  } catch (error) {
    console.error("Login xatosi:", error);

    return res.status(500).json({
      success: false,
      message: "Serverda xatolik yuz berdi"
    });
  }
};

// UPDATE PROFILE
exports.updateProfile = async (req, res) => {
  const name = String(req.body.name || "").trim();
  let avatar = String(req.body.avatar || "").trim();
  if (name.length < 2 || name.length > 50) {
    return res.status(400).json({ success: false, message: "Ism 2-50 belgi orasida bo'lsin" });
  }

  if (avatar.startsWith("data:")) {
    const match = avatar.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match) {
      return res.status(400).json({ success: false, message: "Profil rasmi JPEG formatida bo'lishi kerak" });
    }
    const image = Buffer.from(match[1], "base64");
    const isJpeg = image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
    if (!isJpeg || image.length > 350 * 1024) {
      return res.status(400).json({ success: false, message: "Rasm noto'g'ri yoki siqilgan hajmi 350 KB dan katta" });
    }

    const directory = path.join(__dirname, "../uploads/profiles");
    const filename = `${req.user._id}-${crypto.randomBytes(8).toString("hex")}.jpg`;
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, filename), image, { flag: "wx" });
    avatar = `${req.protocol}://${req.get("host")}/uploads/profiles/${filename}`;
  } else if (avatar && !/^https?:\/\//i.test(avatar)) {
    return res.status(400).json({ success: false, message: "Rasm havolasi https:// yoki http:// bilan boshlansin" });
  }

  const previousAvatar = req.user.avatar;
  req.user.name = name;
  req.user.avatar = avatar;
  await req.user.save();

  const previousUpload = previousAvatar?.match(/^https?:\/\/[^/]+\/uploads\/profiles\/([a-f\d]{24}-[a-f\d]{16}\.jpg)$/i);
  if (previousUpload && previousAvatar !== avatar) {
    const previousPath = path.join(__dirname, "../uploads/profiles", previousUpload[1]);
    await fs.rm(previousPath, { force: true }).catch((error) => {
      console.error("Eski profil rasmini o'chirib bo'lmadi:", error.message);
    });
  }

  return res.json({ success: true, user: publicUser(req.user) });
};

exports.resendVerification = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Email manzilini kiriting" });
    }
    const user = await User.findOne({ email }).select("+verificationResendAvailableAt");
    if (!user || user.isEmailVerified) {
      return res.status(200).json({ success: true, message: "Agar email tasdiqlash kutilayotgan bo'lsa, havola yuborildi." });
    }

    if (user.verificationResendAvailableAt && user.verificationResendAvailableAt > new Date()) {
      const retryAfterSeconds = Math.ceil((user.verificationResendAvailableAt - new Date()) / 1000);
      return res.status(429).json({
        success: false,
        message: `Havolani ${retryAfterSeconds} soniyadan keyin qayta yuborish mumkin`,
        retryAfterSeconds
      });
    }

    const { token, hash } = createActionToken();
    user.emailVerificationToken = hash;
    user.emailVerificationExpires = new Date(Date.now() + 30 * 60 * 1000);
    user.verificationResendAvailableAt = new Date(Date.now() + 60_000);
    await user.save();
    try {
      await sendVerificationLink({ email, name: user.name, token });
    } catch (error) {
      console.error("Tasdiqlash havolasi qayta yuborilmadi:", error.message);
      user.emailVerificationToken = undefined;
      user.emailVerificationExpires = undefined;
      user.verificationResendAvailableAt = undefined;
      await user.save();
      return res.status(503).json({
        success: false,
        message: emailErrorMessage(error)
      });
    }

    return res.status(200).json({
      success: true,
      message: "Yangi tasdiqlash havolasi yuborildi",
      retryAfterSeconds: 60
    });
  } catch (error) {
    console.error("Tasdiqlash havolasini yuborish xatosi:", error.message);
    return res.status(503).json({
      success: false,
      message: emailErrorMessage(error)
    });
  }
};

exports.verifyEmail = async (req, res) => {
  try {
    const token = String(req.body.token || "").trim();
    if (!/^[a-f\d]{64}$/i.test(token)) {
      return res.status(400).json({ success: false, message: "Tasdiqlash havolasi noto'g'ri yoki muddati tugagan" });
    }
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOneAndUpdate({
      emailVerificationToken: hash,
      emailVerificationExpires: { $gt: new Date() },
      isEmailVerified: false
    }, {
      $set: { isEmailVerified: true, lastLogin: new Date() },
      $unset: {
        emailVerificationToken: "",
        emailVerificationExpires: "",
        verificationResendAvailableAt: ""
      }
    }, { new: true }).select("+authVersion");
    if (!user) {
      return res.status(400).json({ success: false, message: "Tasdiqlash havolasi noto'g'ri, muddati tugagan yoki ishlatilgan" });
    }
    if (!user.isActive) return res.status(403).json({ success: false, message: "Hisobingiz vaqtincha bloklangan" });

    const sessionToken = generateToken(user);
    res.cookie("novatube_token", sessionToken, cookieOptions);
    return res.status(200).json({
      success: true,
      message: "Email tasdiqlandi",
      user: publicUser(user)
    });
  } catch (error) {
    console.error("Email tasdiqlash xatosi:", error);
    return res.status(500).json({ success: false, message: "Serverda xatolik yuz berdi" });
  }
};

exports.googleLogin = async (req, res) => {
  const credential = String(req.body.credential || "");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({ success: false, message: "Google orqali kirish serverda sozlanmagan" });
  }
  if (!credential) return res.status(400).json({ success: false, message: "Google tokeni yuborilmadi" });

  let payload;
  try {
    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    payload = ticket.getPayload();
  } catch (error) {
    console.warn("Google ID token tekshiruvi muvaffaqiyatsiz:", error.message);
    return res.status(401).json({ success: false, message: "Google orqali kirib bo'lmadi. Qayta urinib ko'ring." });
  }
  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    return res.status(401).json({ success: false, message: "Google hisobini tasdiqlab bo'lmadi" });
  }

  try {
    const email = payload.email.trim().toLowerCase();
    let user = await User.findOne({ googleId: payload.sub }).select("+googleId +authVersion");
    if (!user) user = await User.findOne({ email }).select("+googleId +authVersion");
    if (user) {
      if (user.googleId && user.googleId !== payload.sub) {
        return res.status(409).json({ success: false, message: "Bu email boshqa Google hisobiga ulangan" });
      }
      user.googleId = payload.sub;
      user.isEmailVerified = true;
      user.emailVerificationToken = undefined;
      user.emailVerificationExpires = undefined;
      user.verificationResendAvailableAt = undefined;
      if (!user.username) user.username = await createUniqueUsername(payload.name || email.split("@")[0]);
      if (!user.name) user.name = String(payload.name || email.split("@")[0]).trim().slice(0, 50) || "NewTube foydalanuvchisi";
    } else {
      const name = String(payload.name || email.split("@")[0]).trim().slice(0, 50) || "NewTube foydalanuvchisi";
      user = new User({
        name,
        username: await createUniqueUsername(name),
        email,
        googleId: payload.sub,
        isEmailVerified: true
      });
    }
    if (!user.isActive) return res.status(403).json({ success: false, message: "Hisobingiz vaqtincha bloklangan" });
    user.lastLogin = new Date();
    await user.save();

    res.cookie("novatube_token", generateToken(user), cookieOptions);
    return res.json({ success: true, message: "Google orqali muvaffaqiyatli kirdingiz", user: publicUser(user) });
  } catch (error) {
    console.error("Google hisobini yaratish yoki topish xatosi:", error.message);
    return res.status(500).json({ success: false, message: "Google orqali kirishda server xatosi yuz berdi" });
  }
};

exports.forgotPassword = async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  if (!isValidEmail(email)) return res.status(400).json({ success: false, message: "Email manzili noto'g'ri" });
  const genericMessage = "Agar ushbu email hisobga tegishli bo'lsa, parolni tiklash havolasi yuboriladi.";
  try {
    const user = await User.findOne({ email }).select("+password +passwordResetToken +passwordResetExpires");
    if (!user?.isEmailVerified || !user.password) {
      return res.json({ success: true, message: genericMessage });
    }
    const { token, hash } = createActionToken();
    user.passwordResetToken = hash;
    user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
    try {
      await sendPasswordResetLink({ email, name: user.name, token });
    } catch (error) {
      user.passwordResetToken = undefined;
      user.passwordResetExpires = undefined;
      await user.save();
      console.error("Parol tiklash havolasi yuborilmadi:", error.message);
      return res.status(503).json({ success: false, message: emailErrorMessage(error) });
    }
    return res.json({ success: true, message: genericMessage });
  } catch (error) {
    console.error("Parol tiklash so'rovi xatosi:", error.message);
    return res.status(500).json({ success: false, message: "So'rovni bajarib bo'lmadi. Keyinroq urinib ko'ring." });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const token = String(req.body.token || "").trim();
    const password = String(req.body.password || "");
    const passwordConfirm = String(req.body.passwordConfirm || req.body.confirmPassword || "");
    const passwordError = validatePassword(password);
    if (passwordError) return res.status(400).json({ success: false, message: passwordError });
    if (password !== passwordConfirm) return res.status(400).json({ success: false, message: "Parollar bir-biriga mos emas" });
    if (!/^[a-f\d]{64}$/i.test(token)) {
      return res.status(400).json({ success: false, message: "Tiklash havolasi noto'g'ri yoki muddati tugagan" });
    }
    const hash = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOneAndUpdate({
      passwordResetToken: hash,
      passwordResetExpires: { $gt: new Date() }
    }, {
      $set: { password: await bcrypt.hash(password, 12) },
      $unset: { passwordResetToken: "", passwordResetExpires: "" },
      $inc: { authVersion: 1 }
    }, { new: true }).select("+authVersion");
    if (!user) return res.status(400).json({ success: false, message: "Tiklash havolasi noto'g'ri, muddati tugagan yoki ishlatilgan" });

    return res.json({ success: true, message: "Parol yangilandi. Endi yangi parol bilan kiring." });
  } catch (error) {
    console.error("Parol yangilash xatosi:", error.message);
    return res.status(500).json({ success: false, message: "Parolni yangilab bo'lmadi. Keyinroq urinib ko'ring." });
  }
};

// LOGOUT
exports.logout = (req, res) => {
  res.clearCookie("novatube_token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/"
  });

  return res.status(200).json({
    success: true,
    message: "Tizimdan muvaffaqiyatli chiqdingiz"
  });
};
