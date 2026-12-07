const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { isValidEmail, validatePassword } = require("../utils/authValidation");

// Server har ishga tushganda: admin hisobi bo'lmasa yaratadi.
module.exports = async function seed() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn("ADMIN_EMAIL va ADMIN_PASSWORD berilsa, admin hisobi avtomatik yaratiladi.");
    return;
  }

  const existing = await User.findOne({ email });
  if (!existing) {
    if (!isValidEmail(email) || validatePassword(password)) throw new Error("Invalid admin seed configuration");
    await User.create({
      name: process.env.ADMIN_NAME || "Admin",
      email,
      password: await bcrypt.hash(password, 12),
      role: "admin",
      isEmailVerified: true
    });
    console.info(JSON.stringify({ event: "admin_seed_created" }));
  } else if (existing.role !== "admin") {
    console.warn(JSON.stringify({ event: "admin_seed_existing_user" }));
  }
};
