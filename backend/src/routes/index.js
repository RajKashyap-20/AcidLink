import adminProblem from "../../api/admin/problems.js";
import adminProblemById from "../../api/admin/problems/[problemId].js";
import adminSolutions from "../../api/admin/solutions.js";
import adminSolutionById from "../../api/admin/solutions/[solutionId].js";
import adminStats from "../../api/admin/stats.js";
import adminUsers from "../../api/admin/users.js";
import adminUserById from "../../api/admin/users/[userId].js";
import login from "../../api/auth/login.js";
import logout from "../../api/auth/logout.js";
import currentUser from "../../api/auth/me.js";
import register from "../../api/auth/register.js";
import resendVerification from "../../api/auth/resend-verification.js";
import verifyEmail from "../../api/auth/verify-email.js";
import conversationById from "../../api/conversations/[conversationId].js";
import conversationMessages from "../../api/conversations/[conversationId]/messages.js";
import conversations from "../../api/conversations/index.js";
import notificationById from "../../api/notifications/[notificationId].js";
import notifications from "../../api/notifications/index.js";
import readAllNotifications from "../../api/notifications/read-all.js";
import problemById from "../../api/problems/[problemId].js";
import problemReaction from "../../api/problems/[problemId]/reaction.js";
import problemSolutions from "../../api/problems/[problemId]/solutions.js";
import problems from "../../api/problems/index.js";
import profileById from "../../api/profile/[userId].js";
import myProfile from "../../api/profile/me.js";
import solutionDecision from "../../api/solutions/[solutionId]/decision.js";
import mySolutions from "../../api/solutions/mine.js";
import imageUpload from "../../api/uploads/image.js";

function createRoute(routeName, handler) {
  const segments = routeName.split("/");
  if (segments.at(-1) === "index") segments.pop();

  const parameters = [];
  const expression = segments.map((segment) => {
    const parameter = /^\[([A-Za-z][A-Za-z0-9]*)\]$/.exec(segment);
    if (parameter) {
      parameters.push(parameter[1]);
      return "([^/]+)";
    }
    return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("/");

  return {
    handler,
    parameters,
    pattern: `/api/${expression}`,
    regex: new RegExp(`^/api/${expression}/?$`),
  };
}

const routeDefinitions = [
  ["admin/problems", adminProblem],
  ["admin/problems/[problemId]", adminProblemById],
  ["admin/solutions", adminSolutions],
  ["admin/solutions/[solutionId]", adminSolutionById],
  ["admin/stats", adminStats],
  ["admin/users", adminUsers],
  ["admin/users/[userId]", adminUserById],
  ["auth/login", login],
  ["auth/logout", logout],
  ["auth/me", currentUser],
  ["auth/register", register],
  ["auth/resend-verification", resendVerification],
  ["auth/verify-email", verifyEmail],
  ["conversations/[conversationId]", conversationById],
  ["conversations/[conversationId]/messages", conversationMessages],
  ["conversations", conversations],
  ["notifications/[notificationId]", notificationById],
  ["notifications", notifications],
  ["notifications/read-all", readAllNotifications],
  ["problems/[problemId]", problemById],
  ["problems/[problemId]/reaction", problemReaction],
  ["problems/[problemId]/solutions", problemSolutions],
  ["problems", problems],
  ["profile/[userId]", profileById],
  ["profile/me", myProfile],
  ["solutions/[solutionId]/decision", solutionDecision],
  ["solutions/mine", mySolutions],
  ["uploads/image", imageUpload],
];

const routes = routeDefinitions.map(([routeName, handler]) => createRoute(routeName, handler));
routes.sort((left, right) => (
  left.parameters.length - right.parameters.length ||
  right.pattern.length - left.pattern.length
));

export async function loadApiRoutes() {
  return routes;
}
