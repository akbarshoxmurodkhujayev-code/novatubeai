const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeUsername, isValidEmail, validatePassword } = require("../src/utils/authValidation");

test("normalizes names into safe usernames", () => {
  assert.equal(normalizeUsername("  O'zbek Ali  "), "o-zbek-ali");
  assert.equal(normalizeUsername("Ali   Vali"), "ali-vali");
  assert.equal(normalizeUsername("🙂"), "user");
  assert.ok(normalizeUsername("a".repeat(45)).length <= 30);
});

test("validates email format", () => {
  assert.equal(isValidEmail("ali@example.uz"), true);
  assert.equal(isValidEmail("ali.example.uz"), false);
  assert.equal(isValidEmail("ali @example.uz"), false);
});

test("accepts strong passwords and rejects weak or oversized ones", () => {
  assert.equal(validatePassword("T0pSecret987"), "");
  assert.match(validatePassword("12345678"), /juda sodda/);
  assert.match(validatePassword("boringword1"), /harf, raqam/);
  assert.match(validatePassword("password123"), /juda sodda/);
  assert.match(validatePassword("x".repeat(129)), /72 bayt/);
  assert.match(validatePassword("New!93" + "ñ".repeat(34)), /72 bayt/);
});
