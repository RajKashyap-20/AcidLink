import assert from "node:assert/strict";
import test from "node:test";
import { clearAuthCookie, createAuthCookie } from "../server/auth-cookie.js";

test("Vercel auth cookies are Secure even when NODE_ENV is unset", () => {
  const previousVercel = process.env.VERCEL;
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.VERCEL = "1";
  delete process.env.NODE_ENV;

  try {
    assert.match(createAuthCookie("token"), /; Secure$/);
    assert.equal(clearAuthCookie().every((cookie) => /; Secure$/.test(cookie)), true);
  } finally {
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});
