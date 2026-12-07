import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, isVerified, roleOf, tokenHash, validateCredentials, validateProfile, verifyPassword } from "./auth.js";

test("signup normalizes email and validates fields", () => {
  assert.deepEqual(validateCredentials({ name: "  Eli  ", email: " ELI@Example.com ", password: "password123" }, true), { name: "Eli", email: "eli@example.com", password: "password123", role: "hiker" });
  assert.throws(() => validateCredentials({ name: "", email: "bad", password: "short" }, true));
});
test("profile edits normalize name and email and drop everything else", () => {
  assert.deepEqual(validateProfile({ name: " Bea ", email: " BEA@Example.com ", role: "operator", passwordHash: "x" }), { name: "Bea", email: "bea@example.com" });
  for (const input of [null, {}, { name: " ", email: "bea@example.com" }, { name: "Bea", email: "bad" }, { name: "x".repeat(81), email: "bea@example.com" }, { name: "Bea", email: { $ne: null } }])
    assert.throws(() => validateProfile(input));
});
test("signup accepts hiker and operator accounts only", () => {
  const base = { name: "Eli", email: "eli@example.com", password: "password123" };
  assert.equal(validateCredentials({ ...base, role: "operator" }, true).role, "operator");
  assert.throws(() => validateCredentials({ ...base, role: "admin" }, true));
  assert.equal(validateCredentials({ ...base, role: "admin" }).role, undefined);
});
test("accounts from before roles existed are operators", () => {
  assert.equal(roleOf({}), "operator");
  assert.equal(roleOf({ role: "hiker" }), "hiker");
  assert.equal(roleOf({ role: "admin" }), "admin");
});
test("password hashes verify without storing plaintext", async () => {
  const hash = await hashPassword("password123");
  assert.equal(hash.includes("password123"), false);
  assert.equal(await verifyPassword("password123", hash), true);
  assert.equal(await verifyPassword("wrong-password", hash), false);
  assert.equal(await verifyPassword("password123", "invalid"), false);
});
test("session token hash is deterministic", () => assert.equal(tokenHash("abc"), tokenHash("abc")));
test("admins can't sign up, and only operators marked unverified wait for an admin", () => {
  assert.throws(() => validateCredentials({ name: "Eli", email: "eli@example.com", password: "password123", role: "admin" }, true));
  assert.equal(isVerified({ role: "operator", verified: false }), false);
  assert.equal(isVerified({ role: "operator" }), true);
});
