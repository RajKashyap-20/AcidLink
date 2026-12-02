import { connectToDatabase } from "../../server/db.js";
import { createEmailVerification, getEmailConfiguration, sendVerificationEmail } from "../../server/email-verification.js";
import { validateEmailAddress } from "../../server/auth-validation.js";
import { allowMethods, handleApiError, parseJsonBody, sendJson } from "../../server/http.js";
import User from "../../models/User.js";

const GENERIC_RESPONSE = {
  message: "If an unverified account exists for that address, check your inbox or try again shortly.",
};
const RESEND_COOLDOWN_MS = 60 * 1000;

export default async function resendVerification(req, res) {
  if (!allowMethods(req, res, ["POST"])) return;

  let email;
  try {
    email = validateEmailAddress(parseJsonBody(req.body).email);
  } catch (error) {
    return sendJson(res, 400, { error: error.message });
  }

  try {
    getEmailConfiguration();
  } catch (error) {
    return handleApiError(res, error, "Resend verification");
  }

  try {
    await connectToDatabase();
    const now = new Date();
    const verification = createEmailVerification();
    const user = await User.findOneAndUpdate(
      {
        email,
        emailVerified: { $ne: true },
        $or: [
          { emailVerificationSentAt: { $exists: false } },
          { emailVerificationSentAt: { $lte: new Date(now.getTime() - RESEND_COOLDOWN_MS) } },
        ],
      },
      {
        $set: {
          emailVerificationTokenHash: verification.tokenHash,
          emailVerificationExpiresAt: verification.expiresAt,
          emailVerificationSentAt: now,
        },
      },
      { new: true },
    ).select("+email");

    if (!user) {
      return sendJson(res, 200, GENERIC_RESPONSE);
    }

    try {
      await sendVerificationEmail(user.email, user.name, verification.token);
    } catch (error) {
      await User.updateOne(
        { _id: user._id, emailVerificationTokenHash: verification.tokenHash },
        { $unset: { emailVerificationSentAt: "" } },
      );
      console.error(`Resend verification email failed: ${error.name || "UnknownError"}`);
      return sendJson(res, 502, {
        error: "We could not send the verification email. Please try again later.",
        code: "EMAIL_DELIVERY_FAILED",
      });
    }
    return sendJson(res, 200, GENERIC_RESPONSE);
  } catch (error) {
    return handleApiError(res, error, "Resend verification");
  }
}
