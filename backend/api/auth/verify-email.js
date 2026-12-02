import { connectToDatabase } from "../../server/db.js";
import { hashEmailVerificationToken } from "../../server/email-verification.js";
import { allowMethods, handleApiError, parseJsonBody, sendJson } from "../../server/http.js";
import User from "../../models/User.js";

export default async function verifyEmail(req, res) {
  if (!allowMethods(req, res, ["POST"])) return;

  let tokenHash;
  try {
    tokenHash = hashEmailVerificationToken(parseJsonBody(req.body).token);
  } catch (error) {
    return sendJson(res, 400, { error: error.message });
  }
  if (!tokenHash) {
    return sendJson(res, 400, { error: "This verification link is invalid or has expired." });
  }

  try {
    await connectToDatabase();
    const user = await User.findOneAndUpdate(
      {
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: { $gt: new Date() },
        emailVerified: { $ne: true },
      },
      {
        $set: { emailVerified: true },
        $unset: {
          emailVerificationTokenHash: "",
          emailVerificationExpiresAt: "",
          emailVerificationSentAt: "",
        },
      },
      { new: true },
    ).select("_id");

    if (!user) {
      return sendJson(res, 400, { error: "This verification link is invalid or has expired." });
    }
    return sendJson(res, 200, { message: "Your email is verified. You can now sign in." });
  } catch (error) {
    return handleApiError(res, error, "Email verification");
  }
}
