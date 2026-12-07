const { z } = require("zod");

const text = (max) => z.string().max(max);
const email = text(320);
const password = text(256);
const token = text(128);
const name = text(50);
const confirmation = { passwordConfirm: password.optional(), confirmPassword: password.optional() };

const schemas = {
  profile: z.object({ name, avatar: text(480_000).optional() }),
  availability: z.object({ name, email: email.optional() }),
  register: z.object({ name, email, password, ...confirmation }),
  verify: z.object({ token }),
  email: z.object({ email }),
  google: z.object({ credential: text(8192) }),
  login: z.object({ email, password }),
  reset: z.object({ token, password, ...confirmation })
};

function authInput(kind) {
  return (req, res, next) => {
    const parsed = schemas[kind].safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Kiritilgan ma’lumotlarni tekshiring." });
    req.body = parsed.data;
    next();
  };
}

module.exports = authInput;
