const { httpOrigin } = require("../config/http");
const { isValidEmail } = require("../utils/authValidation");

const SEND_EMAIL_URL = "https://api.brevo.com/v3/smtp/email";
const SENDERS_URL = "https://api.brevo.com/v3/senders";
const TIMEOUT_MS = 15_000;
const PRODUCTION_FRONTEND = new URL("https://novatubeai.netlify.app");
let blockedUntil = 0;

class EmailDeliveryError extends Error {
  constructor(reason, { providerStatus, retryAfterSeconds, deliveryUncertain = false } = {}) {
    super(reason);
    this.reason = reason;
    this.providerStatus = providerStatus;
    this.retryAfterSeconds = retryAfterSeconds;
    this.deliveryUncertain = deliveryUncertain;
  }
}

function emailFailureDetails(error) {
  if (!(error instanceof EmailDeliveryError)) return { reason: "unexpected_email_error" };
  return {
    reason: error.reason,
    providerStatus: error.providerStatus,
    retryAfterSeconds: error.retryAfterSeconds
  };
}

function brevoConfig() {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey) throw new EmailDeliveryError("missing_brevo_api_key");
  if (!from) throw new EmailDeliveryError("missing_email_from");

  const mailbox = /^([^<>]*)<([^<>]+)>$/.exec(from);
  const email = (mailbox?.[2] || from).trim();
  if (/[<>,]/.test(email) || /[\r\n]/.test(from) || !isValidEmail(email)) {
    throw new EmailDeliveryError("invalid_email_from");
  }
  const name = mailbox?.[1].trim().replace(/^"(.*)"$/, "$1");
  return { apiKey, sender: name ? { email, name } : { email } };
}

function retryDelay(headers) {
  const retryAfter = headers.get("retry-after");
  const seconds = retryAfter && (/^\d+$/.test(retryAfter)
    ? Number(retryAfter)
    : Math.ceil((Date.parse(retryAfter) - Date.now()) / 1000));
  const reset = headers.get("x-sib-ratelimit-reset");
  const resetSeconds = /^\d+$/.test(reset || "") ? Number(reset) : 0;
  return Math.min(86_400, Math.max(0, seconds || 0, resetSeconds) || 60);
}

function providerFailure(response) {
  const providerStatus = response.status;
  const details = { providerStatus, deliveryUncertain: providerStatus === 408 || providerStatus >= 500 || response.ok };
  if (providerStatus === 429) {
    return new EmailDeliveryError("brevo_rate_limited", { ...details, retryAfterSeconds: retryDelay(response.headers) });
  }
  if (providerStatus === 400) return new EmailDeliveryError("brevo_request_rejected", details);
  if (providerStatus === 401) return new EmailDeliveryError("brevo_authentication_failed", details);
  if (providerStatus === 403) return new EmailDeliveryError("brevo_access_denied", details);
  if (providerStatus === 402) return new EmailDeliveryError("brevo_account_or_credits_unavailable", details);
  if (providerStatus >= 500) return new EmailDeliveryError("brevo_unavailable", details);
  return new EmailDeliveryError("brevo_unexpected_status", details);
}

async function requestBrevo(url, apiKey, payload) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: payload ? "POST" : "GET",
      headers: {
        "api-key": apiKey,
        accept: "application/json",
        ...(payload ? { "content-type": "application/json" } : {})
      },
      body: payload ? JSON.stringify(payload) : undefined,
      redirect: "error",
      signal
    });
    return { response, signal };
  } catch {
    throw new EmailDeliveryError(signal.aborted ? "brevo_timeout" : "brevo_connection_failed", { deliveryUncertain: true });
  }
}

async function deliverEmail({ email, subject, textContent, htmlContent }) {
  const { apiKey, sender } = brevoConfig();
  const remaining = blockedUntil - Date.now();
  if (remaining > 0) {
    throw new EmailDeliveryError("brevo_rate_limited", { retryAfterSeconds: Math.ceil(remaining / 1000) });
  }
  const { response } = await requestBrevo(SEND_EMAIL_URL, apiKey, {
    sender, to: [{ email, contactPixelTrackingConsent: false }], subject, textContent, htmlContent
  });
  // Acknowledgement uses the status alone. Provider response bodies are never logged.
  const error = response.status === 201 ? null : providerFailure(response);
  if (error?.retryAfterSeconds) {
    blockedUntil = Math.max(blockedUntil, Date.now() + error.retryAfterSeconds * 1000);
  }
  void response.body?.cancel().catch(() => {});
  if (error) throw error;
}

async function verifyBrevoSender() {
  const { apiKey, sender } = brevoConfig();
  const { response, signal } = await requestBrevo(SENDERS_URL, apiKey);
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    throw providerFailure(response);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new EmailDeliveryError(signal.aborted ? "brevo_timeout" : "brevo_invalid_response");
  }
  const active = Array.isArray(data?.senders) && data.senders.some((item) =>
    item?.active === true && typeof item.email === "string" && item.email.toLowerCase() === sender.email.toLowerCase()
  );
  if (!active) throw new EmailDeliveryError("brevo_sender_not_active");
}

const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "\"": "&quot;",
  "'": "&#39;"
})[char]);

const getClientUrl = () => {
  if (process.env.NODE_ENV === "production") return PRODUCTION_FRONTEND.origin;
  const origin = httpOrigin((process.env.CLIENT_URL || "").split(",")[0].trim());
  if (!origin) {
    throw new EmailDeliveryError("invalid_email_client_url");
  }
  return origin;
};

const sendActionLink = async ({ email, name, token, action, subject, heading, description }) => {
  const link = `${getClientUrl()}/${action}?token=${encodeURIComponent(token)}`;
  const safeName = escapeHtml(name);
  await deliverEmail({
    email,
    subject,
    textContent: `Salom ${name}! ${description}\n\n${link}\n\nHavola 30 daqiqa amal qiladi. Agar bu so'rovni siz yubormagan bo'lsangiz, xatni e'tiborsiz qoldiring.`,
    htmlContent: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#201b38"><h2>${heading}</h2><p>Salom <b>${safeName}</b>!</p><p>${description}</p><p><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#7c5cff;color:#fff;text-decoration:none">${heading}</a></p><p>Havola 30 daqiqa amal qiladi. Agar bu so'rovni siz yubormagan bo'lsangiz, xatni e'tiborsiz qoldiring.</p></div>`
  });
};

const sendVerificationLink = ({ email, name, token }) => sendActionLink({
  email,
  name,
  token,
  action: "verify-email",
  subject: "NewTube AI - email manzilini tasdiqlang",
  heading: "Emailni tasdiqlash",
  description: "Hisobingizni faollashtirish uchun havolani ochib, ro‘yxatdan o‘tishda tanlagan parolingizni kiriting."
});

const sendPasswordResetLink = ({ email, name, token }) => sendActionLink({
  email,
  name,
  token,
  action: "reset-password",
  subject: "NewTube AI - parolni tiklash",
  heading: "Parolni tiklash",
  description: "Yangi parol o‘rnatish uchun havolani oching. Ro‘yxatdan o‘tish tugallanmagan bo‘lsa, bu amal emailingizni ham tasdiqlaydi."
});

module.exports = { sendVerificationLink, sendPasswordResetLink, EmailDeliveryError, emailFailureDetails, verifyBrevoSender };
