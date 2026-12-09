import crypto from "node:crypto";
import { isIP } from "node:net";
import { q } from "./db.js";

const isProduction = () => process.env.NODE_ENV === "production";
const sessionCookieName = () => isProduction() ? "__Host-elyon_session" : "elyon_session";
const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export function setSessionCookie(res, token) {
  res.cookie(sessionCookieName(), token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    maxAge: 12 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(sessionCookieName(), {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
  });
}

export function readSessionCookie(req) {
  const prefix = `${sessionCookieName()}=`;
  const entry = String(req.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return entry ? entry.slice(prefix.length) : "";
}

export function enforceSameOrigin(req, res, next) {
  if (safeMethods.has(req.method)) return next();
  if (req.get("sec-fetch-site") === "cross-site") {
    return res.status(403).json({ error: "Cross-site requests are not allowed" });
  }
  const configuredOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
  const sessionPresent = Boolean(readSessionCookie(req));
  const origin = req.get("origin");
  const referer = req.get("referer");
  let requestOrigin = origin;
  if (!requestOrigin && referer) {
    try { requestOrigin = new URL(referer).origin; } catch { requestOrigin = ""; }
  }
  if (requestOrigin && requestOrigin === configuredOrigin) return next();
  if (!requestOrigin && !sessionPresent) return next();
  return res.status(403).json({ error: "Request origin is not allowed" });
}

export function clientAddress(req) {
  if (process.env.TRUST_CLOUDFLARE_IP === "true") {
    const forwarded = req.get("cf-connecting-ip");
    if (forwarded && isIP(forwarded.trim())) return forwarded.trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

const subjectDigest = (scope, subject) => crypto
  .createHmac("sha256", process.env.OTP_SECRET)
  .update(`${scope}:${String(subject || "unknown").trim().toLowerCase().slice(0, 512)}`)
  .digest("hex");

export function rateLimit(scope, getSubject, maxRequests, windowSeconds) {
  return async (req, res, next) => {
    try {
      const keyHash = subjectDigest(scope, getSubject(req));
      const { rows } = await q(`
        INSERT INTO auth_rate_limits (scope, subject_hash, window_started_at, request_count)
        VALUES ($1, $2, now(), 1)
        ON CONFLICT (scope, subject_hash) DO UPDATE SET
          window_started_at = CASE
            WHEN auth_rate_limits.window_started_at <= now() - ($3 * interval '1 second') THEN now()
            ELSE auth_rate_limits.window_started_at
          END,
          request_count = CASE
            WHEN auth_rate_limits.window_started_at <= now() - ($3 * interval '1 second') THEN 1
            ELSE auth_rate_limits.request_count + 1
          END
        RETURNING request_count, window_started_at
      `, [scope, keyHash, windowSeconds]);
      const record = rows[0];
      if (record.request_count > maxRequests) {
        const elapsed = Math.max(0, Math.floor((Date.now() - new Date(record.window_started_at).getTime()) / 1000));
        const retryAfter = Math.max(1, windowSeconds - elapsed);
        res.set("Retry-After", String(retryAfter));
        return res.status(429).json({ error: "Too many attempts. Please try again later." });
      }
      if (Math.random() < 0.01) {
        void q("DELETE FROM auth_rate_limits WHERE window_started_at < now() - interval '1 day'").catch(() => {});
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export async function clearRateLimit(scope, subject) {
  await q("DELETE FROM auth_rate_limits WHERE scope=$1 AND subject_hash=$2", [scope, subjectDigest(scope, subject)]);
}
