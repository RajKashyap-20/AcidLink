import {
  createHandlerResponse,
  readQuery,
  readRequestBody,
  sendJson,
} from "../middleware/http.js";

export async function handleApiRequest(req, res, routes, requestUrl, pathname) {
  const match = routes
    .map((route) => ({ route, values: route.regex.exec(pathname) }))
    .find(({ values }) => values);
  if (!match) {
    sendJson(res, 404, { error: "API route not found." });
    return;
  }

  try {
    req.params = Object.fromEntries(match.route.parameters.map((name, index) => {
      let value;
      try {
        value = decodeURIComponent(match.values[index + 1]);
      } catch {
        const error = new Error("Invalid route parameter.");
        error.statusCode = 400;
        throw error;
      }
      if (value.includes("/")) {
        const error = new Error("Invalid route parameter.");
        error.statusCode = 400;
        throw error;
      }
      return [name, value];
    }));
    req.query = { ...readQuery(requestUrl.searchParams), ...req.params };
    req.body = await readRequestBody(req);
    await match.route.handler(req, createHandlerResponse(res));
    if (!res.writableEnded) res.end();
  } catch (error) {
    if (res.headersSent) {
      console.error(`API request failed: ${error.name || "UnknownError"}`);
      res.destroy(error);
      return;
    }
    if (error.statusCode === 413 || error.statusCode === 400) {
      sendJson(res, error.statusCode, { error: error.message });
      return;
    }
    console.error(`API request failed: ${error.name || "UnknownError"}`);
    sendJson(res, 500, { error: "Something went wrong. Please try again later." });
  }
}
