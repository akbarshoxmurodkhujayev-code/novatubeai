import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { authRequestMessage, currentPasswordError, emailValidationError, newPasswordError } from "../src/components/auth/authFormValidation.js";

const require = createRequire(import.meta.url);
const { isValidEmail, normalizeEmail, validatePassword } = require("../../server/src/utils/authValidation.js");

test("auth form accepts the same new passwords as the server, including UTF-8 limits", () => {
  for (const password of ["", "short1!", "abcdefgh", "Abcxyz123", "letters1!", "Password123!",
    "Strong1!" + "é".repeat(32), "Strong1!" + "é".repeat(33)]) {
    assert.equal(Boolean(newPasswordError(password)), Boolean(validatePassword(password)));
  }
  assert.equal(currentPasswordError("old-legacy"), "");
  assert.ok(currentPasswordError("é".repeat(37)));
});

test("email validation accepts normalized addresses and rejects malformed ones", () => {
  for (const email of [" Visitor@Example.TEST ", "", "a@b", "test @example.test", "name@example.test"]) {
    assert.equal(!emailValidationError(email), isValidEmail(normalizeEmail(email)));
  }
  assert.ok(emailValidationError("a".repeat(320) + "@example.test"));
});

test("existing API messages, timeouts and network errors get appropriate feedback", () => {
  const message = "Bu email uchun ro‘yxatdan o‘tish tugallanmagan.";
  assert.equal(authRequestMessage({ response: { status: 409, data: { message } } }, "fallback"), message);
  assert.match(authRequestMessage({ code: "ECONNABORTED", request: {} }, "fallback"), /kechikdi/);
  assert.match(authRequestMessage({ request: {} }, "fallback"), /Internet/);
  assert.equal(authRequestMessage({ response: { status: 500, data: "<html>" } }, "fallback"), "fallback");
});
