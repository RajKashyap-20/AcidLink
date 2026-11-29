import path from "node:path";
import { fileURLToPath } from "node:url";

export const backendDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export const projectDirectory = path.resolve(backendDirectory, "..");
export const buildDirectory = path.join(projectDirectory, "dist");
export const envFile = path.join(backendDirectory, ".env");
export const maxRequestBytes = 5 * 1024 * 1024;
export const isDevelopment = process.argv.includes("--dev");
export const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".gif", "image/gif"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webp", "image/webp"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
]);
