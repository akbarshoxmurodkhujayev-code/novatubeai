const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const commonPassword = /password|qwerty|123456|abcdef|letmein|welcome|admin|iloveyou|abc123/i;
const passwordBytes = (value) => new TextEncoder().encode(value).length;

export const passwordRequirements = "Kamida 8 belgi, ko‘pi bilan 72 bayt. Harf va raqam bilan birga katta-kichik harflarni aralashtiring yoki maxsus belgi qo‘shing.";
export const passwordMismatch = "Parollar bir-biriga mos emas.";

export function emailValidationError(email) {
  return email.length > 320 || !emailPattern.test(email.trim().toLowerCase())
    ? "Email manzilini to‘g‘ri kiriting (ko‘pi bilan 320 belgi)."
    : "";
}

export function currentPasswordError(password) {
  if (!password) return "Parolni kiriting.";
  return passwordBytes(password) > 72 ? "Parol ko‘pi bilan 72 bayt bo‘lsin." : "";
}

export function newPasswordError(password) {
  if (password.length < 8 || passwordBytes(password) > 72) {
    return "Parol kamida 8 belgi va ko‘pi bilan 72 bayt bo‘lsin.";
  }
  if (/^(.)\1+$/.test(password) || commonPassword.test(password)) return "Bu parol juda sodda. Boshqa parol tanlang.";
  const characterTypes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(password)).length;
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password) || characterTypes < 3) {
    return "Parolda harf, raqam va katta harf yoki maxsus belgi bo‘lsin.";
  }
  return "";
}

export function authRequestMessage(error, fallback) {
  const message = error.response?.data?.message;
  if (typeof message === "string" && message.trim()) return message;
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
    return "Server javobi kechikdi. Qayta urinib ko‘ring.";
  }
  if (error.request && !error.response) return "Server bilan bog‘lanib bo‘lmadi. Internet aloqasini tekshiring.";
  return fallback;
}
