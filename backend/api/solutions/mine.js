import { requireAuthenticatedUser } from "../../server/auth.js";
import { connectToDatabase } from "../../server/db.js";
import { handleApiError, allowMethods, sendJson } from "../../server/http.js";
import Solution from "../../models/Solution.js";

export default async function mySolutions(req, res) {
  if (!allowMethods(req, res, ["GET"])) return;
  const userId = await requireAuthenticatedUser(req, res);
  if (!userId) return;

  try {
    await connectToDatabase();
    const solutions = await Solution.find({ author: userId })
      .select("problem author content imageUrl status createdAt")
      .populate({ path: "problem", select: "title" })
      .populate({ path: "author", select: "name profilePictureUrl" })
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .lean();

    return sendJson(res, 200, {
      solutions: solutions.map((solution) => ({
        id: solution._id.toString(),
        problemId: solution.problem?._id.toString() || "",
        problemTitle: solution.problem?.title || "Unavailable problem",
        author: solution.author
          ? {
              id: solution.author._id.toString(),
              name: solution.author.name,
              profilePictureUrl: solution.author.profilePictureUrl || "",
            }
          : null,
        content: solution.content,
        imageUrl: solution.imageUrl || "",
        status: solution.status,
        createdAt: solution.createdAt,
      })),
    });
  } catch (error) {
    return handleApiError(res, error, "My solutions");
  }
}
