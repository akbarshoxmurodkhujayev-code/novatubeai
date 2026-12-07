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

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));

const validatePassword = (password) => {
  const value = String(password || "");
  if (value.length < 8 || value.length > 128) return "Parol 8-128 belgi orasida bo'lsin";
  if (/^(.)\1+$/.test(value) || /(password|qwerty|123456|abcdef|letmein|welcome|admin|iloveyou|abc123)/i.test(value)) {
    return "Bu parol juda sodda. Boshqa parol tanlang";
  }
  const characterTypes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(value)).length;
  if (!/[a-zA-Z]/.test(value) || !/\d/.test(value) || characterTypes < 3) {
    return "Parolda harf, raqam va katta harf yoki maxsus belgi bo'lsin";
  }
  return "";
};

module.exports = { normalizeUsername, isValidEmail, validatePassword };
