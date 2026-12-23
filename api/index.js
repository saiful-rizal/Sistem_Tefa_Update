import { handleApiRequest } from "../lib/supabase-api.js";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Actor-Username",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

async function readJsonBody(request) {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") {
    return {};
  }
  const text = await request.text();
  if (!text || !text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    try {
      const url = new URL(request.url);
      const body = await readJsonBody(request);
      if (body === null) {
        return jsonResponse({ error: "Body JSON tidak valid." }, 400);
      }

      const result = await handleApiRequest({
        method: request.method,
        pathname: url.pathname,
        body,
        headers: request.headers,
      });
      return jsonResponse(result.body, result.status);
    } catch (error) {
      console.error("[API ERROR]", error && error.message ? error.message : error);
      return jsonResponse({ error: "Terjadi kesalahan pada server." }, 500);
    }
  },
};
