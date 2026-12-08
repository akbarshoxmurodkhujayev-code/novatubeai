const normalizeUsername = (name) => {
  const username = String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-_.]+|[-_.]+$/g, "")
    .slice(0, 30);
  return username || "user";
};

const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));

const passwordValidationIssue = (password) => {
  const value = String(password || "");
  if (value.length < 8) return "password_too_short";
  if (Buffer.byteLength(value, "utf8") > 72) return "password_exceeds_bcrypt_byte_limit";
  if (/^(.)\1+$/.test(value) || /(password|qwerty|123456|abcdef|letmein|welcome|admin|iloveyou|abc123)/i.test(value)) {
    return "password_too_common";
  }
  const characterTypes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(value)).length;
  if (!/[a-zA-Z]/.test(value) || !/\d/.test(value) || characterTypes < 3) {
    return "password_complexity_not_met";
  }
  return null;
};

const passwordMessages = {
  password_too_short: "Parol kamida 8 belgi va ko‘pi bilan 72 bayt bo‘lsin.",
  password_exceeds_bcrypt_byte_limit: "Parol kamida 8 belgi va ko‘pi bilan 72 bayt bo‘lsin.",
  password_too_common: "Bu parol juda sodda. Boshqa parol tanlang",
  password_complexity_not_met: "Parolda harf, raqam va katta harf yoki maxsus belgi bo'lsin"
};

const validatePassword = (password) => passwordMessages[passwordValidationIssue(password)] || "";

module.exports = { normalizeUsername, normalizeEmail, isValidEmail, passwordValidationIssue, validatePassword };
