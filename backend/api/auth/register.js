import bcrypt from "bcryptjs";
import { connectToDatabase } from "../../server/db.js";
import { handleApiError, allowMethods, parseJsonBody, sendJson } from "../../server/http.js";
import { validateRegistration } from "../../server/auth-validation.js";
import { createEmailVerification, getEmailConfiguration, sendVerificationEmail } from "../../server/email-verification.js";
import User from "../../models/User.js";

export default async function register(req, res) {
  if (!allowMethods(req, res, ["POST"])) return;
  let values;
  try {
    values = validateRegistration(parseJsonBody(req.body));
  } catch (error) {
    return sendJson(res, 400, { error: error.message });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    return sendJson(res, 503, { error: "The authentication service is not configured yet." });
  }

  try {
    getEmailConfiguration();
  } catch (error) {
    return handleApiError(res, error, "Registration");
  }

  try {
    await connectToDatabase();
    const passwordHash = await bcrypt.hash(values.password, 12);
    const verification = createEmailVerification();
    const user = await User.create({
      name: values.name,
      email: values.email,
      passwordHash,
      emailVerified: false,
      emailVerificationTokenHash: verification.tokenHash,
      emailVerificationExpiresAt: verification.expiresAt,
      profilePictureUrl: values.profilePictureUrl,
      college: values.college,
      subjects: values.subjects,
    });
    try {
      await sendVerificationEmail(user.email, user.name, verification.token);
      user.emailVerificationSentAt = new Date();
      await user.save();
    } catch (error) {
      console.error(`Registration verification email failed: ${error.name || "UnknownError"}`);
      return sendJson(res, 502, {
        error: "Your account was created, but we could not send the verification email. Request a new email to continue.",
        code: "EMAIL_DELIVERY_FAILED",
      });
    }
    return sendJson(res, 201, {
      message: "We sent a verification link to your email address. Verify it before signing in.",
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) {
      return sendJson(res, 409, { error: "An account with this email already exists." });
    }
    return handleApiError(res, error, "Registration");
  }
}
