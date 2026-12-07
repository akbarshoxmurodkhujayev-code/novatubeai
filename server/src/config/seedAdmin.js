const bcrypt = require("bcryptjs");
const User = require("../models/User");

// Server har ishga tushganda: admin hisobi bo'lmasa yaratadi.
module.exports = async function seed() {
  const email = (process.env.ADMIN_EMAIL || "admin@gmail.com").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    console.warn("ADMIN_PASSWORD sozlanmagan, admin hisobi avtomatik yaratilmaydi.");
    return;
  }

  const existing = await User.findOne({ email });
  if (!existing) {
    await User.create({
      name: process.env.ADMIN_NAME || "Admin",
      email,
      password: await bcrypt.hash(password, 12),
      role: "admin",
      isEmailVerified: true
    });
    console.log(`Admin hisobi yaratildi: ${email}`);
  } else if (existing.role !== "admin") {
    console.warn(`${email} allaqachon oddiy foydalanuvchi sifatida mavjud. Uni bazada o'chiring yoki role'ni admin qiling.`);
  }
};
