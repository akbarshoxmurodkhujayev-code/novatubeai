const nodemailer = require("nodemailer");

const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;"
})[char]);

const createTransport = () => {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error("SMTP_HOST, SMTP_USER va SMTP_PASS sozlanishi kerak");
  }
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || "").toLowerCase() === "true",
    requireTLS: process.env.NODE_ENV === "production",
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
};

const getSender = () => {
  const sender = process.env.EMAIL_FROM || process.env.SMTP_FROM;
  if (!sender) throw new Error("EMAIL_FROM sozlanishi kerak");
  return sender;
};

const getClientUrl = () => {
  const url = new URL(String(process.env.CLIENT_URL || "").split(",")[0].trim());
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("CLIENT_URL noto'g'ri sozlangan");
  }
  return url.origin;
};

const sendActionLink = async ({ email, name, token, action, subject, heading, description }) => {
  const link = `${getClientUrl()}/${action}?token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(name);
  const transport = createTransport();
  await transport.sendMail({
    from: getSender(),
    to: email,
    subject,
    text: `Salom ${name}! ${description}\n\n${link}\n\nHavola 30 daqiqa amal qiladi. Agar bu so'rovni siz yubormagan bo'lsangiz, xatni e'tiborsiz qoldiring.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#201b38"><h2>${heading}</h2><p>Salom <b>${safeName}</b>!</p><p>${description}</p><p><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#7c5cff;color:#fff;text-decoration:none">${heading}</a></p><p>Havola 30 daqiqa amal qiladi. Agar bu so'rovni siz yubormagan bo'lsangiz, xatni e'tiborsiz qoldiring.</p></div>`
  });
};

const sendVerificationLink = ({ email, name, token }) => sendActionLink({
  email,
  name,
  token,
  action: "verify-email",
  subject: "NewTube AI - email manzilini tasdiqlang",
  heading: "Emailni tasdiqlash",
  description: "NewTube AI hisobingizni faollashtirish uchun quyidagi tugmani bosing."
});

const sendPasswordResetLink = ({ email, name, token }) => sendActionLink({
  email,
  name,
  token,
  action: "reset-password",
  subject: "NewTube AI - parolni tiklash",
  heading: "Parolni tiklash",
  description: "Parolingizni o'zgartirish uchun quyidagi tugmani bosing."
});

module.exports = { sendVerificationLink, sendPasswordResetLink };
