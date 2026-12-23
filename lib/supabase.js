import { createClient } from "@supabase/supabase-js";

let cachedClient = null;
let cachedSignature = "";

export function getSupabaseConfig() {
  const url = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "";
  return { url, key };
}

export function getSupabase() {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    throw new Error("Konfigurasi Supabase belum lengkap: set SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.");
  }
  const signature = `${url}|${key.length}|${key.slice(-8)}`;
  if (!cachedClient || cachedSignature !== signature) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: { "x-application-name": "tefa-bakery-dashboard" },
      },
    });
    cachedSignature = signature;
  }
  return cachedClient;
}
