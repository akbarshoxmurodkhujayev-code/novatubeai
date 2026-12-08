const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { isValidEmail, normalizeEmail, passwordValidationIssue } = require("../utils/authValidation");
const { StartupError, runStartupStage } = require("./startupDiagnostics");

const adminStage = "admin_configuration_validation";

function readAdminSeedConfig() {
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    return {
      enabled: false,
      reason: !email && !password ? "optional_admin_seed_not_configured" : "optional_admin_seed_incomplete",
      variable: !email && !password ? undefined : !email ? "ADMIN_EMAIL" : "ADMIN_PASSWORD"
    };
  }

  if (!isValidEmail(email)) throw new StartupError("invalid_email_format", "ADMIN_EMAIL");
  return { enabled: true, email, password, name: (process.env.ADMIN_NAME || "Admin").trim() };
}

function validateNewAdmin({ password, name }) {
  const issue = passwordValidationIssue(password);
  if (issue) throw new StartupError(issue, "ADMIN_PASSWORD");
  if (name.length < 2 || name.length > 50) throw new StartupError("name_must_have_2_to_50_characters", "ADMIN_NAME");
}

async function seedAdmin() {
  const config = await runStartupStage(adminStage, readAdminSeedConfig, (result) => ({
    step: "read_configuration",
    outcome: result.enabled ? "configured" : "skipped",
    reason: result.reason,
    variable: result.variable
  }));
  if (!config.enabled) {
    await runStartupStage("admin_account_creation", () => "skipped", (outcome) => ({ outcome, reason: config.reason }));
    return;
  }

  const findExisting = () => User.findOne({ email: config.email }).select("role +password").lean();
  const existing = await runStartupStage("admin_account_lookup", findExisting);
  if (existing) {
    const reason = existing.role === "admin" ? "admin_already_exists" : "email_already_belongs_to_non_admin";
    if (existing.role === "admin") {
      await runStartupStage("admin_password_check", async () => {
        if (!existing.password) return "password_not_set";
        return await bcrypt.compare(config.password, existing.password) ? "matches" : "does_not_match";
      }, (outcome) => ({ outcome }));
    }
    await runStartupStage("admin_account_creation", () => "skipped", (outcome) => ({ outcome, reason }));
    return;
  }

  await runStartupStage(adminStage, () => validateNewAdmin(config), () => ({ step: "validate_new_account" }));
  await runStartupStage("admin_account_creation", async () => {
    try {
      await User.create({
        name: config.name,
        email: config.email,
        password: await bcrypt.hash(config.password, 12),
        role: "admin",
        isEmailVerified: true
      });
      return "created";
    } catch (error) {
      if (error.code !== 11000) throw error;
      const concurrent = await findExisting();
      if (concurrent?.role !== "admin") throw error;
      return "already_created";
    }
  }, (outcome) => ({ outcome }));
}

async function checkUserCollection() {
  await User.findOne().select("_id").lean();
  await User.init();
}

module.exports = { checkUserCollection, seedAdmin, readAdminSeedConfig, validateNewAdmin };
