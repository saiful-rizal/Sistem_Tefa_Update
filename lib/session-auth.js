import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export function createSessionToken(username, secret, now = Date.now()) {
  if (!username || !secret) {
    throw new Error("Username dan secret sesi wajib tersedia.");
  }

  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS,
    })
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readSessionUsername(token, secret, now = Date.now()) {
  if (typeof token !== "string" || !secret) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  const expected = createHmac("sha256", secret).update(payload).digest();
  let supplied;
  try {
    supplied = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof decoded.sub !== "string" ||
      !decoded.sub ||
      !Number.isInteger(decoded.exp) ||
      decoded.exp <= Math.floor(now / 1000)
    ) {
      return null;
    }
    return decoded.sub;
  } catch {
    return null;
  }
}
