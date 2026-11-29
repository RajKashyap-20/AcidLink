import { maxRequestBytes } from "../config/index.js";

export function readQuery(searchParams) {
  const query = {};
  for (const [key, value] of searchParams) {
    if (query[key] === undefined) query[key] = value;
    else if (Array.isArray(query[key])) query[key].push(value);
    else query[key] = [query[key], value];
  }
  return query;
}

export async function readRequestBody(req) {
  const declaredLength = Number(req.headers["content-length"]);
  if (declaredLength > maxRequestBytes) {
    const error = new Error("Request body is too large.");
    error.statusCode = 413;
    throw error;
  }

  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxRequestBytes) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function sendJson(res, statusCode, body) {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

export function createHandlerResponse(res) {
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
      res.end(JSON.stringify(body));
    },
  };
}
