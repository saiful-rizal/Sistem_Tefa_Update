import test from "node:test";
import assert from "node:assert/strict";
import { createSessionToken, readSessionUsername, SESSION_TTL_SECONDS } from "../lib/session-auth.js";

const secret = "test-session-secret";
const now = Date.UTC(2026, 11, 23, 0, 0, 0);

test("session tokens validate their username and expiration", () => {
  const token = createSessionToken("kasir", secret, now);
  assert.equal(readSessionUsername(token, secret, now), "kasir");
  assert.equal(
    readSessionUsername(token, secret, now + SESSION_TTL_SECONDS * 1000),
    null
  );
});

test("session tokens reject tampering and a different secret", () => {
  const token = createSessionToken("kasir", secret, now);
  const [payload, signature] = token.split(".");
  const replacement = signature[0] === "a" ? "b" : "a";
  assert.equal(readSessionUsername(`${payload}.${replacement}${signature.slice(1)}`, secret, now), null);
  assert.equal(readSessionUsername(token, "different-secret", now), null);
});

test("session tokens reject malformed values", () => {
  assert.equal(readSessionUsername("invalid", secret, now), null);
  assert.equal(readSessionUsername("", secret, now), null);
  assert.equal(readSessionUsername(null, secret, now), null);
});
