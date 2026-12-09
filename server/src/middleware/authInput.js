const { z } = require("zod");

const text = (max) => z.string().max(max);
const email = text(320);
const password = text(256);
const currentPassword = password.refine((value) => Buffer.byteLength(value, "utf8") <= 72);
const token = text(128);
const name = text(50);
const confirmation = { passwordConfirm: password.optional(), confirmPassword: password.optional() };

const schemas = {
  profile: z.object({ name, avatar: text(480_000).optional() }),
  availability: z.object({ name, email: email.optional() }),
  register: z.object({ name, email, password, ...confirmation }),
  verify: z.object({ token, password: currentPassword.refine((value) => value.length > 0) }),
  email: z.object({ email }),
  registrationStatus: z.object({ statusId: z.string().regex(/^[a-f\d]{64}$/) }),
  google: z.object({ credential: text(8192) }),
  login: z.object({ email, password: currentPassword }),
  reset: z.object({ token, password, ...confirmation })
};

const fieldMessages = {
  name: "Ism 2–50 belgi orasida bo‘lsin.",
  email: "Email manzilini to‘g‘ri kiriting (ko‘pi bilan 320 belgi).",
  password: "Parolni kiriting (ko‘pi bilan 72 bayt).",
  passwordConfirm: "Parolni to‘g‘ri takrorlang.",
  confirmPassword: "Parolni to‘g‘ri takrorlang.",
  token: "Havola yaroqsiz. Yangi havola so‘rang."
};

function authInput(kind) {
  return (req, res, next) => {
    const parsed = schemas[kind].safeParse(req.body);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      const message = kind === "verify" && field === "password"
        ? "Avvalgi parolingizni kiriting (ko‘pi bilan 72 bayt)."
        : fieldMessages[field] || "Kiritilgan ma’lumotlarni tekshiring.";
      return res.status(400).json({ success: false, message });
    }
    req.body = parsed.data;
    next();
  };
}

module.exports = authInput;
