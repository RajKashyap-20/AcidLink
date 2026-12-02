import { createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";

const TOKEN_LIFETIME_MS = 30 * 60 * 1000;

export function createEmailVerification() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashEmailVerificationToken(token),
    expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
  };
}

export function hashEmailVerificationToken(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return createHash("sha256").update(token).digest("hex");
}

export function getEmailConfiguration() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM_NAME, EMAIL_FROM_ADDRESS, FRONTEND_URL } = process.env;
  const port = Number(SMTP_PORT);
  let frontendUrl;

  try {
    frontendUrl = new URL(FRONTEND_URL);
  } catch {
    throw configurationError();
  }

  if (
    !SMTP_HOST ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !SMTP_USER ||
    !SMTP_PASSWORD ||
    SMTP_USER === "your_email@gmail.com" ||
    SMTP_PASSWORD === "your_gmail_app_password" ||
    !EMAIL_FROM_NAME ||
    !EMAIL_FROM_ADDRESS ||
    EMAIL_FROM_ADDRESS === "your_email@gmail.com" ||
    !["http:", "https:"].includes(frontendUrl.protocol) ||
    frontendUrl.username ||
    frontendUrl.password
  ) {
    throw configurationError();
  }

  return {
    host: SMTP_HOST,
    port,
    user: SMTP_USER,
    password: SMTP_PASSWORD,
    fromName: EMAIL_FROM_NAME,
    fromAddress: EMAIL_FROM_ADDRESS,
    frontendUrl,
  };
}

function configurationError() {
  const error = new Error("Email verification is not configured.");
  error.code = "EMAIL_CONFIGURATION_MISSING";
  return error;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

export async function sendVerificationEmail(email, name, token) {
  const config = getEmailConfiguration();
  const verificationUrl = new URL("/", config.frontendUrl);
  verificationUrl.searchParams.set("verifyEmail", token);
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port === 587,
    auth: {
      user: config.user,
      pass: config.password,
    },
  });
  const safeName = escapeHtml(name);

  await transporter.sendMail({
    from: { name: config.fromName, address: config.fromAddress },
    to: email,
    subject: "Verify your AcadLink email",
    text: `Hi ${name},\n\nVerify your AcadLink email within 30 minutes:\n${verificationUrl}\n\nIf you did not create an account, you can ignore this email.`,
    html: `<p>Hi ${safeName},</p><p>Verify your AcadLink email within 30 minutes:</p><p><a href="${verificationUrl}">Verify email address</a></p><p>If you did not create an account, you can ignore this email.</p>`,
  });
}
