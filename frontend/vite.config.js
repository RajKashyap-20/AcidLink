import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectDirectory = fileURLToPath(new URL("..", import.meta.url));
const backendEnvFile = path.join(projectDirectory, "backend", ".env");

function backendApiPlugin() {
  return {
    name: "acadlink-backend-api",
    async configureServer(server) {
      if (existsSync(backendEnvFile)) process.loadEnvFile(backendEnvFile);

      const [{ handleApiRequest }, { loadApiRoutes }] = await Promise.all([
        import("../backend/src/controllers/api-controller.js"),
        import("../backend/src/routes/index.js"),
      ]);
      const routes = await loadApiRoutes();

      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url, "http://localhost").pathname;
        if (pathname !== "/api" && !pathname.startsWith("/api/")) {
          next();
          return;
        }

        const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
        handleApiRequest(
          req,
          res,
          routes,
          requestUrl,
          requestUrl.pathname.replace(/\/+$/, "") || "/",
        ).catch((error) => {
          console.error(`API middleware failed: ${error.name || "UnknownError"}`);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ error: "Something went wrong. Please try again later." }));
          } else {
            res.destroy(error);
          }
        });
      });
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react(), backendApiPlugin()],
  build: {
    outDir: fileURLToPath(new URL("../dist", import.meta.url)),
    emptyOutDir: true,
  },
});
