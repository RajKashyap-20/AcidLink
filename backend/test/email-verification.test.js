import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmailVerification,
  getEmailConfiguration,
  hashEmailVerificationToken,
} from "../server/email-verification.js";

test("verification tokens are random, hashed, and expire", () => {
  const first = createEmailVerification();
  const second = createEmailVerification();

  assert.match(first.token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first.token, second.token);
  assert.equal(first.tokenHash, hashEmailVerificationToken(first.token));
  assert.match(first.tokenHash, /^[a-f0-9]{64}$/);
  assert.ok(first.expiresAt > new Date());
  assert.equal(hashEmailVerificationToken("invalid"), null);
});

test("email configuration rejects placeholders and accepts configured Gmail settings", () => {
  const keys = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "EMAIL_FROM_NAME",
    "EMAIL_FROM_ADDRESS",
    "FRONTEND_URL",
  ];
  const previous = new Map(keys.map((key) => [key, process.env[key]]));

  try {
    for (const key of keys) delete process.env[key];
    assert.throws(() => getEmailConfiguration(), { code: "EMAIL_CONFIGURATION_MISSING" });

    Object.assign(process.env, {
      SMTP_HOST: "smtp.gmail.com",
      SMTP_PORT: "587",
      SMTP_USER: "student@gmail.com",
      SMTP_PASSWORD: "gmail-app-password",
      EMAIL_FROM_NAME: "AcadLink",
      EMAIL_FROM_ADDRESS: "student@gmail.com",
      FRONTEND_URL: "http://localhost:5173",
    });
    assert.equal(getEmailConfiguration().port, 587);

    process.env.SMTP_PASSWORD = "your_gmail_app_password";
    assert.throws(() => getEmailConfiguration(), { code: "EMAIL_CONFIGURATION_MISSING" });
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
