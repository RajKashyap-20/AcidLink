import { loadApiRoutes } from "../backend/src/routes/index.js";
import { readQuery } from "../backend/src/middleware/http.js";

const routes = await loadApiRoutes();

function createResponse(res) {
  return {
    setHeader: (name, value) => res.setHeader(name, value),
    status(statusCode) {
      res.statusCode = statusCode;
      return this;
    },
    json(body) {
      if (!res.headersSent) {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
      }
      return res.status(res.statusCode || 200).send(body);
    },
  };
}

export default async function handler(req, res) {
  const url = new URL(req.url, "http://localhost");
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const match = routes
    .map((route) => ({ route, values: route.regex.exec(pathname) }))
    .find(({ values }) => values);

  if (!match) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(404).send({ error: "API route not found." });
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
    req.query = { ...readQuery(url.searchParams), ...req.params };

    await match.route.handler(req, createResponse(res));
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }
    console.error(`API request failed: ${error.name || "UnknownError"}`);
    return res.status(500).json({ error: "Something went wrong. Please try again later." });
  }

  if (!res.writableEnded) return res.end();
  return res;
}
