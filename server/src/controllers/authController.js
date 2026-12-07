
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { production, httpOrigin, setSession, clearSession } = require("../config/http");
const { AVATAR_PATH, avatarImage, writeAvatar, removeOwnedAvatar } = require("../services/avatarStorage");
const { OAuth2Client } = require("google-auth-library");
const { sendVerificationLink, sendPasswordResetLink } = require("../services/mailService");
const { normalizeUsername, isValidEmail, validatePassword } = require("../utils/authValidation");

const emailErrorMessage = () => "Email yuborilmadi. Keyinroq qayta urinib ko‘ring.";
const googleClient = new OAuth2Client();

const generateToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET sozlanmagan");
  }

  return jwt.sign(
    { id: user._id, authVersion: user.authVersion || 0 },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "7d" }
  );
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
      return res.set("Retry-After", String(retryAfterSeconds)).status(429).json({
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
    const now = new Date();
    const registration = {
      name, username, password: hashedPassword, emailVerificationToken: hash,
      emailVerificationExpires: new Date(now.getTime() + 30 * 60 * 1000),
      verificationResendAvailableAt: new Date(now.getTime() + 60_000)
    };
    const user = existingUser
      ? await User.findOneAndUpdate({
        _id: existingUser._id, isEmailVerified: false,
        $or: [{ verificationResendAvailableAt: null }, { verificationResendAvailableAt: { $lte: now } }]
      }, { $set: registration }, { returnDocument: "after", runValidators: true })
      : await User.create({ ...registration, email, isEmailVerified: false });
    if (!user) {
      return res.status(409).json({ success: false, message: "Hisob holati o‘zgardi. So‘rovni qayta yuboring." });
    }

    try {
      await sendVerificationLink({ email, name, token });
    } catch (error) {
      console.error(JSON.stringify({ event: "auth_error", action: "Tasdiqlash havolasi yuborilmadi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));
      await User.updateOne({ _id: user._id, emailVerificationToken: hash }, {
        $unset: { emailVerificationToken: "", emailVerificationExpires: "", verificationResendAvailableAt: "" }
      });
      return res.status(503).json({ success: false, message: emailErrorMessage() });
    }

    return res.status(201).json({
      success: true,
      message: "Tasdiqlash havolasi emailingizga yuborildi",
      requiresVerification: true,
      email
    });

  } catch (error) {
    console.error(JSON.stringify({ event: "auth_error", action: "Register xatosi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: error.keyPattern?.username ? "Bu taxallus band. Boshqasini tanlang." : "Bu email allaqachon ro'yxatdan o'tgan"
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Kiritilgan ma’lumotlar noto‘g‘ri."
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

    setSession(res, token);

    return res.status(200).json({
      success: true,
      message: "Tizimga muvaffaqiyatli kirdingiz",
      user: publicUser(user)
    });

  } catch (error) {
    console.error(JSON.stringify({ event: "auth_error", action: "Login xatosi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));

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

  const origin = httpOrigin(process.env.PUBLIC_API_ORIGIN)
    || (process.env.RENDER_EXTERNAL_URL ? httpOrigin(process.env.RENDER_EXTERNAL_URL) : null)
    || (!production && httpOrigin(`${req.protocol}://${req.get("host")}`));
  const previousAvatar = req.user.avatar || "";
  const userId = String(req.user._id);
  let uploaded = false;
  if (avatar.startsWith("data:")) {
    const image = avatarImage(avatar);
    if (!image) {
      return res.status(400).json({ success: false, message: "512 × 512 va 350 KB gacha bo‘lgan JPEG rasm tanlang." });
    }
    if (!origin) return res.status(503).json({ success: false, message: "Rasm yuklash xizmati sozlanmagan." });
    const filename = await writeAvatar(userId, image);
    avatar = `${origin}${AVATAR_PATH}${filename}`;
    uploaded = true;
  } else if (avatar && (!httpOrigin(avatar) || avatar.length > 2048)) {
    return res.status(400).json({ success: false, message: "Rasm havolasi noto‘g‘ri." });
  } else if (avatar && avatar !== previousAvatar && origin && new URL(avatar).origin === origin
      && new URL(avatar).pathname.startsWith(AVATAR_PATH)) {
    return res.status(400).json({ success: false, message: "Mahalliy profil rasmi uchun fayl tanlang." });
  }

  let updated;
  try {
    updated = await User.findOneAndUpdate(
      { _id: req.user._id, isActive: true, avatar: previousAvatar || { $in: ["", null] } },
      { $set: { name, avatar } }, { returnDocument: "after", runValidators: true }
    );
  } catch (error) {
    if (uploaded && error.name === "ValidationError") await removeOwnedAvatar(avatar, userId, origin);
    throw error;
  }
  if (!updated) {
    if (uploaded) await removeOwnedAvatar(avatar, userId, origin);
    return res.status(409).json({ success: false, message: "Profil o‘zgargan. Sahifani yangilab qayta urinib ko‘ring." });
  }
  if (origin && previousAvatar !== avatar) await removeOwnedAvatar(previousAvatar, userId, origin);
  return res.json({ success: true, user: publicUser(updated) });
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
      return res.set("Retry-After", String(retryAfterSeconds)).status(429).json({
        success: false,
        message: `Havolani ${retryAfterSeconds} soniyadan keyin qayta yuborish mumkin`,
        retryAfterSeconds
      });
    }

    const { token, hash } = createActionToken();
    const now = new Date();
    const result = await User.updateOne({
      _id: user._id, isEmailVerified: false,
      $or: [{ verificationResendAvailableAt: null }, { verificationResendAvailableAt: { $lte: now } }]
    }, { $set: {
      emailVerificationToken: hash,
      emailVerificationExpires: new Date(now.getTime() + 30 * 60 * 1000),
      verificationResendAvailableAt: new Date(now.getTime() + 60_000)
    } });
    if (!result.matchedCount) {
      return res.set("Retry-After", "60").status(429).json({
        success: false, message: "Qayta tasdiqlashdan oldin biroz kuting.", retryAfterSeconds: 60
      });
    }
    try {
      await sendVerificationLink({ email, name: user.name, token });
    } catch (error) {
      console.error(JSON.stringify({ event: "auth_error", action: "Tasdiqlash havolasi qayta yuborilmadi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));
      await User.updateOne({ _id: user._id, emailVerificationToken: hash }, {
        $unset: { emailVerificationToken: "", emailVerificationExpires: "", verificationResendAvailableAt: "" }
      });
      return res.status(503).json({
        success: false,
        message: emailErrorMessage()
      });
    }

    return res.status(200).json({
      success: true,
      message: "Yangi tasdiqlash havolasi yuborildi",
      retryAfterSeconds: 60
    });
  } catch (error) {
    console.error(JSON.stringify({ event: "auth_error", action: "Tasdiqlash havolasini yuborish xatosi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));
    return res.status(503).json({
      success: false,
      message: emailErrorMessage()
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
    }, { returnDocument: "after" }).select("+authVersion");
    if (!user) {
      return res.status(400).json({ success: false, message: "Tasdiqlash havolasi noto'g'ri, muddati tugagan yoki ishlatilgan" });
    }
    if (!user.isActive) return res.status(403).json({ success: false, message: "Hisobingiz vaqtincha bloklangan" });

    const sessionToken = generateToken(user);
    setSession(res, sessionToken);
    return res.status(200).json({
      success: true,
      message: "Email tasdiqlandi",
      user: publicUser(user)
    });
  } catch (error) {
    console.error(JSON.stringify({ event: "auth_error", action: "Email tasdiqlash xatosi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));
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
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: clientId });
    payload = ticket.getPayload();
  } catch {
    console.warn("Google ID token tekshiruvi muvaffaqiyatsiz.");
    return res.status(401).json({ success: false, message: "Google orqali kirib bo'lmadi. Qayta urinib ko'ring." });
  }
  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    return res.status(401).json({ success: false, message: "Google hisobini tasdiqlab bo'lmadi" });
  }

  try {
    const email = payload.email.trim().toLowerCase();
    let user = await User.findOne({ googleId: payload.sub }).select("+googleId +authVersion +password");
    if (!user) {
      user = await User.findOne({ email }).select("+googleId +authVersion +password");
      const isGoogleHosted = email.endsWith("@gmail.com") || Boolean(payload.hd);
      if (user && (!isGoogleHosted || user.role === "admin")) {
        return res.status(409).json({ success: false, message: "Bu hisobga email va parol orqali kiring." });
      }
      if (user && !user.isEmailVerified) {
        user.password = undefined;
        user.authVersion = (user.authVersion || 0) + 1;
      }
    }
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

    setSession(res, generateToken(user));
    return res.json({ success: true, message: "Google orqali muvaffaqiyatli kirdingiz", user: publicUser(user) });
  } catch (error) {
    console.error(JSON.stringify({ event: "auth_error", action: "Google hisobini yaratish yoki topish xatosi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));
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
      await User.updateOne({ _id: user._id, passwordResetToken: hash }, {
        $unset: { passwordResetToken: "", passwordResetExpires: "" }
      });
      console.error(JSON.stringify({ event: "auth_error", action: "Parol tiklash havolasi yuborilmadi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));
      return res.status(503).json({ success: false, message: emailErrorMessage() });
    }
    return res.json({ success: true, message: genericMessage });
  } catch (error) {
    console.error(JSON.stringify({ event: "auth_error", action: "Parol tiklash so'rovi xatosi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));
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
    }, { returnDocument: "after" }).select("+authVersion");
    if (!user) return res.status(400).json({ success: false, message: "Tiklash havolasi noto'g'ri, muddati tugagan yoki ishlatilgan" });

    return res.json({ success: true, message: "Parol yangilandi. Endi yangi parol bilan kiring." });
  } catch (error) {
    console.error(JSON.stringify({ event: "auth_error", action: "Parol yangilash xatosi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));
    return res.status(500).json({ success: false, message: "Parolni yangilab bo'lmadi. Keyinroq urinib ko'ring." });
  }
};

// LOGOUT
exports.logout = (req, res) => {
  clearSession(res);

  return res.status(200).json({
    success: true,
    message: "Tizimdan muvaffaqiyatli chiqdingiz"
  });
};
