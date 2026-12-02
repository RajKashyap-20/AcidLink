import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { connectToDatabase } from "./db.js";
import { handleApiError } from "./http.js";
import User from "../models/User.js";

const AUTH_COOKIE = "acadlink_token";
const LEGACY_AUTH_COOKIE = "peersolve_token";

function readCookie(req, name) {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;

  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator < 0) continue;
    if (cookie.slice(0, separator).trim() === name) {
      return cookie.slice(separator + 1).trim();
    }
  }
  return null;
}

function readUserId(req) {
  const token = readCookie(req, AUTH_COOKIE) || readCookie(req, LEGACY_AUTH_COOKIE);
  const secret = process.env.JWT_SECRET;
  if (!token || !secret || secret.length < 32) return null;

  try {
    const payload = jwt.verify(token, secret);
    if (
      payload &&
      typeof payload === "object" &&
      typeof payload.sub === "string" &&
      mongoose.isObjectIdOrHexString(payload.sub)
    ) {
      return payload.sub;
    }
  } catch {
    return null;
  }
  return null;
}

export async function requireAuthenticatedUser(req, res) {
  const userId = readUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Please sign in to continue." });
    return null;
  }

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    res.status(503).json({ error: "The service is not configured yet." });
    return null;
  }

  try {
    await connectToDatabase();
    const user = await User.findById(userId).select("+isSuspended +emailVerified").lean();
    if (!user) {
      res.status(401).json({ error: "Please sign in to continue." });
      return null;
    }
    if (user.emailVerified !== true) {
      res.status(403).json({ error: "Please verify your email before continuing." });
      return null;
    }
    if (user.isSuspended) {
      res.status(403).json({ error: "This account is suspended. Contact support for assistance." });
      return null;
    }
    return userId;
  } catch (error) {
    return handleApiError(res, error, "Authentication");
  }
}

export function getOptionalAuthenticatedUser(req) {
  return readUserId(req);
}
