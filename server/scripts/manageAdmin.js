require("dotenv").config({ quiet: true });

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../src/models/User");
const { connectDB } = require("../src/config/db");
const { isValidEmail, normalizeEmail, passwordValidationIssue } = require("../src/utils/authValidation");
const { StartupError, describeStartupError } = require("../src/config/startupDiagnostics");

async function readReplacementPassword() {
  if (process.stdin.isTTY) throw new StartupError("password_must_be_provided_through_private_stdin");
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 256) throw new StartupError("invalid_password_input");
    chunks.push(chunk);
  }
  const password = Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
  const issue = passwordValidationIssue(password);
  if (issue) throw new StartupError(issue);
  return password;
}

async function run() {
  const args = process.argv.slice(2);
  const reset = args.length === 1 && args[0] === "--reset";
  if (args.length && !reset) throw new StartupError("unsupported_admin_command_arguments");

  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  if (!isValidEmail(email)) throw new StartupError("invalid_email_format", "ADMIN_EMAIL");
  if (reset && !process.env.MONGO_DB_NAME?.trim()) {
    throw new StartupError("expected_database_name_required_for_reset", "MONGO_DB_NAME");
  }
  const replacement = reset ? await readReplacementPassword() : null;
  await connectDB({ initializeModels: false });
  const user = await User.findOne({ email }).select("role isActive isEmailVerified +password").lean();
  const status = !user ? "account_missing"
    : user.role !== "admin" ? "account_is_not_admin"
      : !user.isActive ? "account_inactive"
        : !user.isEmailVerified ? "email_unverified" : "active_verified_admin";

  if (!reset) {
    const configuredPassword = process.env.ADMIN_PASSWORD;
    const password = !user || user.role !== "admin" ? "not_checked"
      : !user.password ? "password_not_set"
        : !configuredPassword ? "admin_password_not_configured"
          : await bcrypt.compare(configuredPassword, user.password) ? "matches" : "does_not_match";
    console.info(JSON.stringify({ event: "admin_check_completed", status, password }));
    return;
  }

  if (status !== "active_verified_admin") throw new StartupError(status);
  const result = await User.updateOne({
    _id: user._id, role: "admin", isActive: true, isEmailVerified: true, password: user.password ?? null
  }, {
    $set: { password: await bcrypt.hash(replacement, 12) },
    $unset: { passwordResetToken: "", passwordResetExpires: "" },
    $inc: { authVersion: 1 }
  });
  if (result.matchedCount !== 1) throw new StartupError("admin_account_changed");
  console.info(JSON.stringify({ event: "admin_password_reset_completed" }));
}

run().catch((error) => {
  console.error(JSON.stringify({ event: "admin_command_failed", ...describeStartupError(error) }));
  process.exitCode = 1;
}).finally(() => mongoose.disconnect().catch(() => { process.exitCode = 1; }));
