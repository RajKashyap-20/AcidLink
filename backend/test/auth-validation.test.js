import assert from "node:assert/strict";
import test from "node:test";
import { validateEmailAddress, validateLogin, validateRegistration } from "../server/auth-validation.js";

test("registration normalizes email and requires matching secure passwords", () => {
  const result = validateRegistration({
    name: "  Sam Student ",
    email: " SAM@EXAMPLE.EDU ",
    password: "a-secure-password",
    confirmPassword: "a-secure-password",
  });

  assert.equal(result.name, "Sam Student");
  assert.equal(result.email, "sam@example.edu");
  assert.throws(() => validateRegistration({
    name: "Sam Student",
    email: "sam@example.edu",
    password: "short",
    confirmPassword: "short",
  }), /at least 8 characters/);
  assert.throws(() => validateRegistration({
    name: "Sam Student",
    email: "sam@example.edu",
    password: "a-secure-password",
    confirmPassword: "a-different-password",
  }), /Passwords do not match/);
});

test("login normalizes email and rejects malformed credentials", () => {
  assert.deepEqual(validateLogin({
    email: " SAM@EXAMPLE.EDU ",
    password: "passphrase",
  }), {
    email: "sam@example.edu",
    password: "passphrase",
  });
  assert.throws(() => validateLogin({ email: "not-an-email", password: "passphrase" }), /valid email/);
});

test("email validation normalizes addresses for verification resend requests", () => {
  assert.equal(validateEmailAddress(" Student@Example.edu "), "student@example.edu");
  assert.throws(() => validateEmailAddress("not-an-email"), /valid email/);
});
