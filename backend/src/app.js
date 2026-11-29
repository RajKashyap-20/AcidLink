import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import {
  buildDirectory,
  contentTypes,
  isDevelopment,
  projectDirectory,
} from "./config/index.js";
import { handleApiRequest } from "./controllers/api-controller.js";
import { sendJson } from "./middleware/http.js";
import { loadApiRoutes } from "./routes/index.js";

async function serveStaticFile(req, res, pathname) {
  if (!existsSync(buildDirectory)) {
    sendJson(res, 503, { error: "Frontend build not found. Run npm run build first." });
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { error: "Invalid URL path." });
    return;
  }

  const requestedPath = path.resolve(buildDirectory, `.${decodedPath}`);
  const withinBuildDirectory = requestedPath === buildDirectory ||
    requestedPath.startsWith(`${buildDirectory}${path.sep}`);
  if (!withinBuildDirectory) {
    sendJson(res, 400, { error: "Invalid URL path." });
    return;
  }

  let filePath = requestedPath;
  try {
    if (!(await stat(filePath)).isFile()) filePath = path.join(buildDirectory, "index.html");
  } catch {
    if (path.extname(decodedPath) || decodedPath.startsWith("/assets/")) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }
    filePath = path.join(buildDirectory, "index.html");
  }

  try {
    const fileInfo = await stat(filePath);
    res.statusCode = 200;
    res.setHeader(
      "Content-Type",
      contentTypes.get(path.extname(filePath).toLowerCase()) || "application/octet-stream",
    );
    res.setHeader(
      "Cache-Control",
      path.basename(filePath) === "index.html" ? "no-cache" : "public, max-age=31536000, immutable",
    );
    res.setHeader("Content-Length", fileInfo.size);
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(filePath).pipe(res);
  } catch (error) {
    console.error(`Static file request failed: ${error.name || "UnknownError"}`);
    sendJson(res, 500, { error: "Could not serve the requested page." });
  }
}

export async function startServer() {
  const apiRoutes = await loadApiRoutes();
  let viteServer;
  const server = createServer(async (req, res) => {
    let requestUrl;
    try {
      requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    } catch {
      sendJson(res, 400, { error: "Invalid request URL." });
      return;
    }

    const pathname = requestUrl.pathname.replace(/\/+$/, "") || "/";
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      await handleApiRequest(req, res, apiRoutes, requestUrl, pathname);
      return;
    }

    if (isDevelopment && viteServer) {
      viteServer.middlewares(req, res, (error) => {
        if (error) {
          console.error(`Vite request failed: ${error.name || "UnknownError"}`);
          sendJson(res, 500, { error: "Could not serve the development page." });
        } else if (!res.writableEnded) {
          res.statusCode = 404;
          res.end("Not found");
        }
      });
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      sendJson(res, 405, { error: "Method not allowed." });
      return;
    }
    await serveStaticFile(req, res, pathname);
  });

  if (isDevelopment) {
    const { createServer: createViteServer } = await import("vite");
    viteServer = await createViteServer({
      configFile: path.join(projectDirectory, "frontend", "vite.config.js"),
      server: {
        middlewareMode: true,
        hmr: { server },
      },
      appType: "spa",
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || "0.0.0.0";
  server.listen(port, host, () => {
    console.log(`AcadLink server listening at http://${host}:${port}`);
  });

  async function closeServer() {
    if (viteServer) await viteServer.close();
    server.close(() => process.exit(0));
  }

  process.on("SIGINT", closeServer);
  process.on("SIGTERM", closeServer);
  return server;
}
