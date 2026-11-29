import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import handler from "../../api/[[...path]].js";
import { loadApiRoutes } from "../src/routes/index.js";

const apiDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../api",
);

async function listApiFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nestedFiles = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listApiFiles(entryPath);
    return entry.isFile() && entry.name.endsWith(".js") ? [entryPath] : [];
  }));
  return nestedFiles.flat();
}

function routePatternFromFile(filePath) {
  const routeName = path.relative(apiDirectory, filePath)
    .split(path.sep)
    .join("/")
    .replace(/\.js$/, "");
  const segments = routeName.split("/");
  if (segments.at(-1) === "index") segments.pop();

  const expression = segments.map((segment) => {
    const parameter = /^\[([A-Za-z][A-Za-z0-9]*)\]$/.exec(segment);
    if (parameter) return "([^/]+)";
    return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("/");

  return `/api/${expression}`;
}

function createResponse() {
  return {
    headers: new Map(),
    headersSent: false,
    statusCode: 200,
    writableEnded: false,
    setHeader(name, value) {
      this.headers.set(name, value);
    },
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      this.headersSent = true;
      this.writableEnded = true;
      return this;
    },
    send(body) {
      this.body = body;
      this.headersSent = true;
      this.writableEnded = true;
      return this;
    },
    end() {
      this.writableEnded = true;
      return this;
    },
  };
}

test("all API handler files are included in the deployable route table", async () => {
  const [files, routes] = await Promise.all([
    listApiFiles(apiDirectory),
    loadApiRoutes(),
  ]);
  const expectedPatterns = files.map(routePatternFromFile).sort();
  const actualPatterns = routes.map((route) => route.pattern).sort();

  assert.deepEqual(actualPatterns, expectedPatterns);
});

test("Vercel catch-all dispatches API routes and reports unknown routes", async () => {
  const request = { method: "GET", headers: {}, url: "/api/auth/me" };
  const response = createResponse();
  await handler(request, response);

  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.body, { error: "Please sign in to continue." });

  const missingResponse = createResponse();
  await handler({ method: "GET", headers: {}, url: "/api/unknown" }, missingResponse);
  assert.equal(missingResponse.statusCode, 404);
  assert.deepEqual(missingResponse.body, { error: "API route not found." });
});
