import test from "node:test";
import assert from "node:assert/strict";
import { handleApiRequest } from "../lib/supabase-api.js";
import { createSessionToken } from "../lib/session-auth.js";

test("bootstrap requires a signed-in session", async () => {
  const result = await handleApiRequest({ method: "GET", pathname: "/api/bootstrap" });
  assert.equal(result.status, 401);
});

test("client-supplied actor headers cannot authorize writes", async () => {
  const result = await handleApiRequest({
    method: "POST",
    pathname: "/api/products",
    headers: { "x-actor-username": "admin.utama" },
    body: { actorUsername: "admin.utama", id: "P1", name: "Test" },
  });
  assert.equal(result.status, 401);
});

test("unknown routes remain not found without a session", async () => {
  const result = await handleApiRequest({ method: "GET", pathname: "/api/not-found" });
  assert.equal(result.status, 404);
});

test("a cashier session cannot create a production report", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const previousSecret = process.env.API_SESSION_SECRET;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://test.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
  process.env.API_SESSION_SECRET = "test-session-secret";
  globalThis.fetch = async () => new Response(JSON.stringify({
    id: 8,
    username: "kasir",
    name: "Kasir",
    role: "kasir",
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

  try {
    const token = createSessionToken("kasir", process.env.API_SESSION_SECRET);
    const result = await handleApiRequest({
      method: "POST",
      pathname: "/api/production-reports",
      headers: { authorization: `Bearer ${token}` },
      body: {},
    });
    assert.equal(result.status, 403);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
    if (previousSecret === undefined) delete process.env.API_SESSION_SECRET;
    else process.env.API_SESSION_SECRET = previousSecret;
  }
});
