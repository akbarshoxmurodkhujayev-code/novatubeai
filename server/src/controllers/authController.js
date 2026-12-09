
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { production, httpOrigin, setSession, clearSession } = require("../config/http");
const { AVATAR_PATH, avatarImage, writeAvatar, removeOwnedAvatar } = require("../services/avatarStorage");
const { OAuth2Client } = require("google-auth-library");
const { sendVerificationLink, sendPasswordResetLink, EmailDeliveryError, emailFailureDetails } = require("../services/mailService");
const { normalizeUsername, normalizeEmail, isValidEmail, validatePassword } = require("../utils/authValidation");

const emailErrorMessage = () => "Email yuborilmadi. Keyinroq qayta urinib ko‘ring.";
const googleClient = new OAuth2Client();
// A fixed non-account hash keeps password checks comparable for missing accounts.
const NO_ACCOUNT_HASH = bcrypt.hashSync("no-account-password-check", 12);
const LOGIN_FAILURE = "Email yoki parol noto‘g‘ri yoki hisobga hozir kirib bo‘lmaydi.";

function loginDiagnostic(req, reason, failure = false) {
  console[failure ? "error" : "info"](JSON.stringify({
    event: failure ? "auth_login_failed" : "auth_login_denied", requestId: req.id, reason
  }));
}

function logDeliveryFailure(req, flow, error) {
  console.warn(JSON.stringify({
    event: "email_delivery_failed", provider: "brevo", flow, requestId: req.id,
    ...emailFailureDetails(error)
  }));
}

async function handleVerificationDeliveryFailure(req, res, flow, userId, hash, error) {
  logDeliveryFailure(req, flow, error);
  if (error instanceof EmailDeliveryError && !error.deliveryUncertain) {
    await User.updateOne({ _id: userId, emailVerificationToken: hash }, {
      $unset: { emailVerificationToken: "", emailVerificationExpires: "", verificationResendAvailableAt: "" }
    });
  }
  const { retryAfterSeconds } = emailFailureDetails(error);
  if (retryAfterSeconds) {
    return res.set("Retry-After", String(retryAfterSeconds)).status(429).json({
      success: false,
      message: "Email yuborish vaqtincha cheklangan. Birozdan keyin qayta urinib ko‘ring.",
      retryAfterSeconds
    });
  }
  return res.status(503).json({ success: false, message: emailErrorMessage() });
}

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

const verificationWindow = 30 * 60 * 1000;
const registrationStatusWindow = 24 * 60 * 60 * 1000;
const verificationFields = "+emailVerificationExpires +verificationResendAvailableAt";

const registrationStatusFilter = (statusId) => ({
  registrationStatusHash: crypto.createHash("sha256").update(statusId).digest("hex"),
  registrationStatusExpires: { $gt: new Date() }
});

function verificationState(user) {
  const now = Date.now();
  return {
    state: user.isEmailVerified ? "verified" : user.emailVerificationExpires > now ? "pending" : "expired",
    expiresAt: user.emailVerificationExpires ?? null,
    resendAt: user.verificationResendAvailableAt ?? null,
    serverNow: now
  };
}

function invalidRegistrationStatus(res) {
  return res.status(404).json({ success: false, message: "Ro‘yxatdan o‘tish holati topilmadi." });
}

exports.registrationStatus = async (req, res) => {
  res.set("Cache-Control", "no-store");
  const user = await User.findOne({ ...registrationStatusFilter(req.body.statusId), isActive: true })
    .select("isEmailVerified " + verificationFields).lean();
  if (!user) return invalidRegistrationStatus(res);
  return res.json(verificationState(user));
};

const createUniqueUsername = async (name) => {
  const base = normalizeUsername(name);
  if (!(await User.exists({ username: base }))) return base;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const suffix = crypto.randomBytes(6).readUIntBE(0, 6).toString(36);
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
  const email = normalizeEmail(req.body.email);
  const owner = await User.findOne({ username }).select("email");
  const available = !owner || (isValidEmail(email) && owner.email === email);
  return res.json({ success: true, available, username });
};

exports.register = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = normalizeEmail(req.body.email);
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

    const existingUser = await User.findOne({ email }).select("+password +verificationResendAvailableAt");

    if (existingUser && (existingUser.isEmailVerified || !existingUser.isActive)) {
      return res.status(409).json({
        success: false,
        message: "Bu email allaqachon ro'yxatdan o'tgan"
      });
    }
    if (existingUser?.verificationResendAvailableAt && existingUser.verificationResendAvailableAt > new Date()) {
      const retryAfterSeconds = Math.ceil((existingUser.verificationResendAvailableAt - new Date()) / 1000);
      return res.set("Retry-After", String(retryAfterSeconds)).status(429).json({
        success: false,
        code: "registration_recovery_required",
        message: `Tasdiqlash havolasini ${retryAfterSeconds} soniyadan keyin qayta yuboring yoki email orqali parolni tiklang.`,
        retryAfterSeconds
      });
    }

    if (existingUser && (!existingUser.password || !await bcrypt.compare(password, existingUser.password))) {
      return res.status(409).json({
        success: false,
        code: "registration_recovery_required",
        message: "Bu email uchun ro‘yxatdan o‘tish tugallanmagan. Havolani qayta yuboring yoki emailingiz orqali yangi parol o‘rnating."
      });
    }

    const { token, hash } = createActionToken();
    const now = new Date();
    const status = createActionToken();
    const registration = {
      registrationStatusHash: status.hash,
      registrationStatusExpires: new Date(now.getTime() + registrationStatusWindow),
      emailVerificationToken: hash,
      emailVerificationExpires: new Date(now.getTime() + verificationWindow),
      verificationResendAvailableAt: new Date(now.getTime() + 60_000)
    };
    let user;
    if (existingUser) {
      user = await User.findOneAndUpdate({
        _id: existingUser._id, isActive: true, isEmailVerified: false, password: existingUser.password,
        $or: [{ verificationResendAvailableAt: null }, { verificationResendAvailableAt: { $lte: now } }]
      }, { $set: registration }, { returnDocument: "after", runValidators: true });
    } else {
      const hashedPassword = await bcrypt.hash(password, 12);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const username = await createUniqueUsername(name);
        try {
          user = await User.create({ ...registration, name, username, password: hashedPassword, email, isEmailVerified: false });
          break;
        } catch (error) {
          // The unique index still protects concurrent registrations with the same name.
          if (error.code !== 11000 || !error.keyPattern?.username || attempt === 2) throw error;
        }
      }
    }
    if (!user) {
      return res.status(409).json({ success: false, message: "Hisob holati o‘zgardi. So‘rovni qayta yuboring." });
    }

    try {
      await sendVerificationLink({ email, name: user.name, token });
    } catch (error) {
      return await handleVerificationDeliveryFailure(req, res, "registration", user._id, hash, error);
    }

    return res.set("Cache-Control", "no-store").status(201).json({
      success: true,
      message: "Tasdiqlash havolasi emailingizga yuborildi",
      requiresVerification: true,
      email,
      statusId: status.token,
      ...verificationState(registration)
    });

  } catch (error) {
    console.error(JSON.stringify({ event: "auth_error", action: "Register xatosi", requestId: req.id, code: Number(error.responseCode || error.code) || undefined }));

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: error.keyPattern?.username
          ? "Taxallus ajratilmadi. Bir ozdan keyin qayta urinib ko‘ring."
          : "Bu email bilan hisob mavjud. Kirish yoki parolni tiklash sahifasidan foydalaning."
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
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || "");

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email va parolni kiriting"
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Email manzilini to‘g‘ri kiriting." });
    }

    const user = await User.findOne({ email }).select("+password +authVersion");

    const matches = await bcrypt.compare(password, user?.password || NO_ACCOUNT_HASH);
    const denialReason = !user ? "account_missing"
      : !user.password ? "password_not_set"
        : !matches ? "invalid_password"
          : !user.isEmailVerified ? "email_unverified"
            : !user.isActive ? "account_inactive" : null;
    if (denialReason) {
      loginDiagnostic(req, denialReason);
      return res.status(401).json({ success: false, message: LOGIN_FAILURE });
    }

    const updated = await User.updateOne({
      _id: user._id, password: user.password, isActive: true, isEmailVerified: true
    }, { $set: { lastLogin: new Date() } });
    if (updated.matchedCount !== 1) {
      loginDiagnostic(req, "account_changed");
      return res.status(401).json({ success: false, message: LOGIN_FAILURE });
    }

    const token = generateToken(user);

    setSession(res, token);

    return res.status(200).json({
      success: true,
      message: "Tizimga muvaffaqiyatli kirdingiz",
      user: publicUser(user)
    });

  } catch (error) {
    const databaseError = error instanceof mongoose.Error || error?.name?.startsWith("Mongo");
    loginDiagnostic(req, databaseError ? "database_error" : "internal_error", true);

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
    const statusId = req.body.statusId;
    const email = normalizeEmail(req.body.email);
    if (!statusId && !isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Email manzilini kiriting" });
    }
    const filter = statusId ? registrationStatusFilter(statusId) : { email };
    if (statusId) res.set("Cache-Control", "no-store");
    const user = await User.findOne(filter).select(verificationFields);
    if (statusId && (!user || !user.isActive)) return invalidRegistrationStatus(res);
    if (statusId && user.isEmailVerified) return res.json(verificationState(user));
    if (!user || !user.isActive || user.isEmailVerified) {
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
    const nextLink = {
      emailVerificationToken: hash,
      emailVerificationExpires: new Date(now.getTime() + verificationWindow),
      verificationResendAvailableAt: new Date(now.getTime() + 60_000)
    };
    const result = await User.updateOne({
      ...(statusId ? registrationStatusFilter(statusId) : {}),
      _id: user._id, isActive: true, isEmailVerified: false,
      $or: [{ verificationResendAvailableAt: null }, { verificationResendAvailableAt: { $lte: now } }]
    }, { $set: nextLink });
    if (!result.matchedCount) {
      return res.set("Retry-After", "60").status(429).json({
        success: false, message: "Qayta tasdiqlashdan oldin biroz kuting.", retryAfterSeconds: 60
      });
    }
    try {
      await sendVerificationLink({ email: user.email, name: user.name, token });
    } catch (error) {
      return await handleVerificationDeliveryFailure(req, res, "verification_resend", user._id, hash, error);
    }

    return res.status(200).json({
      success: true,
      message: "Yangi tasdiqlash havolasi yuborildi",
      retryAfterSeconds: 60,
      ...(statusId ? verificationState(nextLink) : {})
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
    const pending = await User.findOne({
      emailVerificationToken: hash,
      emailVerificationExpires: { $gt: new Date() },
      isEmailVerified: false,
      isActive: true
    }).select("+password");
    if (!pending) {
      return res.status(400).json({ success: false, message: "Tasdiqlash havolasi yaroqsiz. Yangi havola so‘rang." });
    }
    if (!pending.password || !await bcrypt.compare(req.body.password, pending.password)) {
      return res.status(400).json({
        success: false,
        message: "Avvalgi parol mos kelmadi. Parol esingizda bo‘lmasa, emailingiz orqali yangisini o‘rnating."
      });
    }

    const user = await User.findOneAndUpdate({
      _id: pending._id,
      password: pending.password,
      isActive: true,
      emailVerificationToken: hash,
      emailVerificationExpires: { $gt: new Date() },
      isEmailVerified: false
    }, {
      $set: { isEmailVerified: true },
      $unset: {
        emailVerificationToken: "",
        emailVerificationExpires: "",
        verificationResendAvailableAt: "",
        passwordResetToken: "",
        passwordResetExpires: ""
      }
    }, { returnDocument: "after", projection: { _id: 1 } });
    if (!user) {
      return res.status(400).json({ success: false, message: "Tasdiqlash havolasi noto'g'ri, muddati tugagan yoki ishlatilgan" });
    }
    return res.set("Cache-Control", "no-store").json({
      success: true,
      message: "Email muvaffaqiyatli tasdiqlandi!"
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
    const email = normalizeEmail(payload.email);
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

const emailRecoveryAccount = {
  isActive: true,
  $or: [{ isEmailVerified: { $ne: true } }, { password: { $type: "string", $ne: "" } }]
};

exports.forgotPassword = async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!isValidEmail(email)) return res.status(400).json({ success: false, message: "Email manzili noto'g'ri" });
  const genericMessage = "Agar ushbu email hisobga tegishli bo'lsa, parolni tiklash havolasi yuboriladi.";
  try {
    const { token, hash } = createActionToken();
    const user = await User.findOneAndUpdate({ email, ...emailRecoveryAccount }, {
      $set: { passwordResetToken: hash, passwordResetExpires: new Date(Date.now() + 30 * 60 * 1000) }
    }).select("name");
    if (!user) return res.json({ success: true, message: genericMessage });
    try {
      await sendPasswordResetLink({ email, name: user.name, token });
    } catch (error) {
      logDeliveryFailure(req, "password_recovery", error);
      if (error instanceof EmailDeliveryError && !error.deliveryUncertain) {
        try {
          await User.updateOne({ _id: user._id, passwordResetToken: hash }, {
            $unset: { passwordResetToken: "", passwordResetExpires: "" }
          });
        } catch {
          console.error(JSON.stringify({ event: "email_token_cleanup_failed", flow: "password_recovery", requestId: req.id }));
        }
      }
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
    const tokenFilter = () => ({
      ...emailRecoveryAccount,
      passwordResetToken: hash,
      passwordResetExpires: { $gt: new Date() }
    });
    const pending = await User.findOne(tokenFilter()).select("_id");
    if (!pending) return res.status(400).json({ success: false, message: "Tiklash havolasi yaroqsiz. Yangi havola so‘rang." });
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.findOneAndUpdate({ _id: pending._id, ...tokenFilter() }, {
      $set: { password: passwordHash, isEmailVerified: true },
      $unset: {
        passwordResetToken: "", passwordResetExpires: "",
        emailVerificationToken: "", emailVerificationExpires: "", verificationResendAvailableAt: ""
      },
      $inc: { authVersion: 1 }
    }, { returnDocument: "after" });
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
