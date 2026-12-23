import crypto from "node:crypto";
import { getSupabase } from "./supabase.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { seedDatabase } from "./seed.js";
import {
  insertBatches,
  insertProductionReport,
  insertRows,
  insertSalesEntries,
  insertStockLogs,
  parseJson,
  updateBatchRemaining,
  updateMaterialStocks,
  upsertSetting,
} from "./db-ops.js";

export const ALLOWED_SETTING_KEYS = new Set([
  "params",
  "approved_plan",
  "notif_prefs",
  "frekuensi_ovr",
  "peramalan_cfg",
]);

const USER_ROLES = new Set(["utama", "produksi", "kasir"]);

const DELETE_TARGET_TABLES = {
  order: "pesanan_pelanggan",
  realisasi: "laporan_produksi",
  run: "proses_produksi",
  log: "riwayat_stok_bahan",
  request: "pengajuan_bahan",
};

const DELETE_TARGET_COLUMNS = {
  order: ["id", "act", "product_id", "emoji", "tint", "sub", "deadline", "qty", "status", "st", "note", "payment_method", "recording_method", "created_at"],
  realisasi: ["id", "report_date", "day_name", "quantities_json", "reject_qty", "note", "created_by", "created_at"],
  run: ["id", "run_date", "product_id", "product_name", "kg", "units", "started_at", "finished_at", "current_stage", "status", "started_by", "stages_json", "created_at"],
  log: ["id", "log_date", "material_id", "type", "qty", "note", "created_at"],
  request: ["id", "req_date", "requested_by", "material_id", "qty", "reason", "status", "decided_by", "created_at"],
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const ok = (body, status = 200) => ({ status, body });

function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

function normalizePath(raw) {
  let p = String(raw || "/");
  if (/^https?:\/\//i.test(p)) {
    try {
      p = new URL(p).pathname;
    } catch {
      /* biarkan path apa adanya */
    }
  }
  p = p.split("?")[0].split("#")[0];
  if (p === "/api") p = "/";
  else if (p.startsWith("/api/")) p = p.slice(4);
  if (!p.startsWith("/")) p = "/" + p;
  if (p.length > 1) p = p.replace(/\/+$/, "") || "/";
  return p;
}

function normalizeBody(body) {
  if (body === undefined || body === null || body === "") return {};
  if (typeof body === "string") {
    try {
      return JSON.parse(body);
    } catch {
      throw new HttpError(400, "Body JSON tidak valid.");
    }
  }
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(body)) {
    return normalizeBody(body.toString("utf8"));
  }
  return body;
}

async function selectOne(table, columns, column, value) {
  const { data, error } = await getSupabase()
    .from(table)
    .select(columns)
    .eq(column, value)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function verifyAdminActor(username, password) {
  if (!username || !password) return null;
  const uname = String(username).trim().toLowerCase();
  const user = await selectOne("pengguna", "username, name, role, password_hash", "username", uname);
  if (!user || user.role !== "utama") return null;
  if (!verifyPassword(String(password), user.password_hash)) return null;
  return { username: user.username, name: user.name };
}

async function requireAdminActor(adminUsername, adminPassword, message) {
  const actor = await verifyAdminActor(adminUsername, adminPassword);
  if (!actor) throw new HttpError(403, message);
  return actor;
}

/* -------------------------------------------------------------------------- */
/* Bootstrap                                                                  */
/* -------------------------------------------------------------------------- */

const mapProduct = (r) => ({
  id: r.id,
  name: r.name,
  price: Number(r.price),
  hpp: Number(r.hpp),
  margin: Number(r.margin),
  oven: Number(r.oven),
  mixer: Number(r.mixer),
  sdm: Number(r.sdm),
  dmin: Number(r.dmin),
  dmax: Number(r.dmax),
  shelfDays: Number(r.shelf_days),
  beratAdonan: Number(r.berat_adonan),
  bom: parseJson(r.bom_json, {}),
});

const mapMaterial = (r) => ({
  id: r.id,
  name: r.name,
  unit: r.unit,
  category: r.category,
  stock: Number(r.stock),
  price: Number(r.price),
  minStock: Number(r.min_stock),
  shelfDays: Number(r.shelf_days),
});

function mapArchivedData(targetType, data) {
  if (!data) return {};
  if (targetType === "order") {
    return {
      id: data.id,
      act: data.act,
      productId: data.product_id || undefined,
      emoji: data.emoji || "",
      tint: data.tint || "#FDE8E8",
      sub: data.sub,
      deadline: data.deadline,
      qty: Number(data.qty),
      status: data.status,
      st: data.st,
      note: data.note || "",
      paymentMethod: data.payment_method,
      recordingMethod: data.recording_method,
    };
  }
  if (targetType === "realisasi") {
    return {
      id: data.id,
      date: data.report_date,
      day: data.day_name,
      ...parseJson(data.quantities_json, {}),
      reject: Number(data.reject_qty),
      note: data.note || "",
      by: data.created_by,
    };
  }
  if (targetType === "run") {
    return {
      id: data.id,
      date: data.run_date,
      productId: data.product_id,
      productName: data.product_name,
      kg: Number(data.kg),
      units: Number(data.units),
      startedAt: data.started_at,
      finishedAt: data.finished_at || undefined,
      current: Number(data.current_stage),
      status: data.status,
      by: data.started_by,
      stages: parseJson(data.stages_json, []),
    };
  }
  if (targetType === "log") {
    return {
      id: data.id,
      date: data.log_date,
      materialId: data.material_id,
      type: data.type,
      qty: Number(data.qty),
      note: data.note || "",
    };
  }
  if (targetType === "request") {
    return {
      id: data.id,
      date: data.req_date,
      by: data.requested_by,
      materialId: data.material_id,
      qty: Number(data.qty),
      reason: data.reason || "-",
      status: data.status,
      decidedBy: data.decided_by || undefined,
    };
  }
  return {};
}

export async function fetchBootstrapState() {
  const sb = getSupabase();
  const [
    settingsRows,
    productRows,
    materialRows,
    logRows,
    orderRows,
    reportRows,
    requestRows,
    batchRows,
    saleRows,
    wasteRows,
    trxRows,
    runRows,
    auditRows,
    deleteRows,
    deletedRows,
    userRows,
  ] = await Promise.all([
    sb.from("pengaturan_aplikasi").select("setting_key, value_json").then(unwrap),
    sb.from("produk").select("*").order("sort_order", { ascending: true }).order("seq", { ascending: true }).then(unwrap),
    sb.from("bahan_baku").select("*").order("sort_order", { ascending: true }).order("seq", { ascending: true }).then(unwrap),
    sb.from("riwayat_stok_bahan").select("*").order("seq", { ascending: false }).limit(100).then(unwrap),
    sb.from("pesanan_pelanggan").select("*").order("seq", { ascending: false }).limit(100).then(unwrap),
    sb.from("laporan_produksi").select("*").order("seq", { ascending: false }).limit(200).then(unwrap),
    sb.from("pengajuan_bahan").select("*").order("seq", { ascending: false }).limit(200).then(unwrap),
    sb.from("batch_produk_jadi").select("*").order("seq", { ascending: false }).limit(300).then(unwrap),
    sb.from("penjualan").select("*").order("seq", { ascending: false }).limit(1000).then(unwrap),
    sb.from("roti_terbuang").select("*").order("seq", { ascending: false }).limit(300).then(unwrap),
    sb.from("transaksi_kasir").select("*").order("seq", { ascending: false }).limit(1000).then(unwrap),
    sb.from("proses_produksi").select("*").order("seq", { ascending: false }).limit(200).then(unwrap),
    sb.from("log_aktivitas").select("*").order("seq", { ascending: false }).limit(200).then(unwrap),
    sb.from("permintaan_hapus_data").select("*").order("seq", { ascending: false }).limit(200).then(unwrap),
    sb.from("arsip_hapus_data").select("*").order("seq", { ascending: false }).limit(500).then(unwrap),
    sb.from("pengguna").select("username, email, name, role").then(unwrap),
  ]);

  const settings = Object.fromEntries(
    (settingsRows || []).map((row) => [row.setting_key, parseJson(row.value_json, null)])
  );

  const users = [...(userRows || [])].sort((a, b) => {
    const aPermanent = a.username === "admin.utama" ? 0 : 1;
    const bPermanent = b.username === "admin.utama" ? 0 : 1;
    if (aPermanent !== bPermanent) return aPermanent - bPermanent;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });

  return {
    params: settings.params || {},
    approved: settings.approved_plan ?? null,
    notifPrefs: settings.notif_prefs || { deadline: true, lowStock: true, solver: true },
    frekuensiOvr: settings.frekuensi_ovr || {},
    peramalanCfg: settings.peramalan_cfg || {
      focusProductId: "ALL",
      trendPct: 0,
      horizonDays: 7,
      safetyPct: 10,
      customDailyTotal: "",
    },
    products: (productRows || []).map(mapProduct),
    materials: (materialRows || []).map(mapMaterial),
    logs: (logRows || []).map((r) => ({
      id: r.id,
      date: r.log_date,
      materialId: r.material_id,
      type: r.type,
      qty: Number(r.qty),
      note: r.note || "",
    })),
    orders: (orderRows || []).map((r) => ({
      id: r.id,
      act: r.act,
      productId: r.product_id || undefined,
      emoji: r.emoji || "",
      tint: r.tint || "#FDE8E8",
      sub: r.sub,
      deadline: r.deadline,
      qty: Number(r.qty),
      status: r.status,
      st: r.st,
      note: r.note || "",
      paymentMethod: r.payment_method,
      recordingMethod: r.recording_method,
    })),
    realisasi: (reportRows || []).map((r) => ({
      id: r.id,
      date: r.report_date,
      day: r.day_name,
      ...parseJson(r.quantities_json, {}),
      reject: Number(r.reject_qty),
      note: r.note || "",
      by: r.created_by,
    })),
    requests: (requestRows || []).map((r) => ({
      id: r.id,
      date: r.req_date,
      by: r.requested_by,
      materialId: r.material_id,
      qty: Number(r.qty),
      reason: r.reason || "-",
      status: r.status,
      decidedBy: r.decided_by || undefined,
    })),
    batches: (batchRows || []).map((r) => ({
      id: r.id,
      productId: r.product_id,
      date: r.batch_date,
      qty: Number(r.qty),
      remaining: Number(r.remaining),
    })),
    sales: (saleRows || []).map((r) => ({
      id: r.id,
      date: r.sale_date,
      productId: r.product_id,
      qty: Number(r.qty),
      by: r.sold_by,
      trxId: r.trx_id || undefined,
    })),
    waste: (wasteRows || []).map((r) => ({
      id: r.id,
      date: r.waste_date,
      productId: r.product_id,
      qty: Number(r.qty),
      by: r.recorded_by,
    })),
    trx: (trxRows || []).map((r) => ({
      id: r.id,
      date: r.trx_date,
      ts: r.ts,
      items: parseJson(r.items_json, []),
      total: Number(r.total),
      method: r.method,
      paid: Number(r.paid),
      change: Number(r.change_amount),
      ref: r.ref || "",
      by: r.cashier_by,
      noStock: Boolean(r.no_stock),
    })),
    runs: (runRows || []).map((r) => ({
      id: r.id,
      date: r.run_date,
      productId: r.product_id,
      productName: r.product_name,
      kg: Number(r.kg),
      units: Number(r.units),
      startedAt: r.started_at,
      finishedAt: r.finished_at || undefined,
      current: Number(r.current_stage),
      status: r.status,
      by: r.started_by,
      stages: parseJson(r.stages_json, []),
    })),
    audit: (auditRows || []).map((r) => ({
      id: r.id,
      ts: r.ts,
      user: r.user_name,
      role: r.role_label,
      action: r.action,
      detail: r.detail || "",
      denied: Boolean(r.denied),
    })),
    deleteRequests: (deleteRows || []).map((r) => ({
      id: r.id,
      targetType: r.target_type,
      targetLabel: r.target_label,
      targetId: r.target_id,
      summary: r.summary || "",
      reason: r.reason || "",
      requestedBy: r.requested_by,
      requestedRole: r.requested_role,
      requestedAt: r.requested_at,
      status: r.status,
      decidedBy: r.decided_by || null,
      decidedAt: r.decided_at || null,
    })),
    deletedRecords: (deletedRows || []).map((r) => ({
      id: r.id,
      requestId: r.request_id || null,
      targetType: r.target_type,
      targetLabel: r.target_label,
      targetId: r.target_id,
      summary: r.summary || "",
      reason: r.reason || "",
      requestedBy: r.requested_by,
      requestedRole: r.requested_role,
      deletedBy: r.deleted_by,
      deletedAt: r.deleted_at,
      data: mapArchivedData(r.target_type, parseJson(r.data_json, {})),
      restoredBy: r.restored_by || null,
      restoredAt: r.restored_at || null,
    })),
    users: users.map((r) => ({
      username: r.username,
      email: r.email,
      name: r.name,
      role: r.role,
      isPermanent: r.username === "admin.utama",
    })),
  };
}

/* -------------------------------------------------------------------------- */
/* Arsip hapus data                                                           */
/* -------------------------------------------------------------------------- */

async function archiveAndDelete(details) {
  const table = DELETE_TARGET_TABLES[details.targetType];
  if (!table) throw new HttpError(400, "Tipe target hapus tidak valid.");

  const sb = getSupabase();
  const { data: row, error: selectError } = await sb
    .from(table)
    .select("*")
    .eq("id", details.targetId)
    .maybeSingle();
  if (selectError) throw selectError;
  if (!row) return null;

  const deletedAt = details.deletedAt || new Date().toISOString();
  const archive = {
    id: details.archiveId || crypto.randomUUID(),
    requestId: details.requestId || null,
    targetType: details.targetType,
    targetLabel: details.targetLabel || details.targetType,
    targetId: details.targetId,
    summary: details.summary || "",
    reason: details.reason || "",
    requestedBy: details.requestedBy || details.deletedBy || "-",
    requestedRole: details.requestedRole || "Admin Utama",
    deletedBy: details.deletedBy || "-",
    deletedAt,
    data: row,
    restoredBy: null,
    restoredAt: null,
  };

  const { error: archiveError } = await sb.from("arsip_hapus_data").insert({
    id: archive.id,
    request_id: archive.requestId,
    target_type: archive.targetType,
    target_label: archive.targetLabel,
    target_id: archive.targetId,
    summary: archive.summary,
    reason: archive.reason,
    requested_by: archive.requestedBy,
    requested_role: archive.requestedRole,
    deleted_by: archive.deletedBy,
    deleted_at: archive.deletedAt,
    data_json: archive.data,
  });
  if (archiveError) throw archiveError;

  const { error: deleteError } = await sb.from(table).delete().eq("id", details.targetId);
  if (deleteError) throw deleteError;

  return archive;
}

async function restoreArchivedRecord(archive) {
  const table = DELETE_TARGET_TABLES[archive.target_type];
  const columns = DELETE_TARGET_COLUMNS[archive.target_type];
  if (!table || !columns) throw new HttpError(400, "Tipe arsip tidak dapat dipulihkan.");

  const row = parseJson(archive.data_json, null);
  if (!row || row.id !== archive.target_id) throw new HttpError(400, "Data arsip tidak valid.");

  const existing = await selectOne(table, "id", "id", archive.target_id);
  if (existing) {
    throw new HttpError(409, "Item dengan ID yang sama sudah ada. Data tidak ditimpa.");
  }

  const restoreColumns = columns.filter((column) => column in row);
  const insertRow = {};
  for (const column of restoreColumns) {
    insertRow[column] = row[column];
  }

  const { error } = await getSupabase().from(table).insert(insertRow);
  if (error) throw error;
}

/* -------------------------------------------------------------------------- */
/* Route handlers                                                             */
/* -------------------------------------------------------------------------- */

async function healthRoute() {
  try {
    const sb = getSupabase();
    const { error } = await sb.from("pengguna").select("id").limit(1);
    if (error) {
      return ok({ ok: false, database: "postgresql", provider: "supabase", error: error.message }, 503);
    }
    return ok({ ok: true, database: "postgresql", provider: "supabase" });
  } catch (error) {
    return ok({ ok: false, database: "postgresql", provider: "supabase", error: error.message }, 503);
  }
}

async function loginRoute({ body }) {
  const { username, password } = body || {};
  if (!username) throw new HttpError(400, "Username atau email wajib diisi.");

  const sb = getSupabase();
  const identifier = String(username).trim().toLowerCase();
  const columns = "id, username, email, password_hash, role, name";

  const { data: byUsername, error: usernameError } = await sb
    .from("pengguna")
    .select(columns)
    .eq("username", identifier)
    .limit(1);
  if (usernameError) throw usernameError;
  let user = byUsername && byUsername[0];

  if (!user) {
    const { data: byEmail, error: emailError } = await sb
      .from("pengguna")
      .select(columns)
      .eq("email", identifier)
      .limit(1);
    if (emailError) throw emailError;
    user = byEmail && byEmail[0];
  }

  if (!user) throw new HttpError(401, "Username/email atau kata sandi salah.");
  if (!verifyPassword(String(password || ""), user.password_hash)) {
    throw new HttpError(401, "Username/email atau kata sandi salah.");
  }

  return ok({ user: { username: user.username, role: user.role, name: user.name } });
}

async function createUserRoute({ body }) {
  const { username, email, name, role, password, adminUsername, adminPassword } = body || {};
  await requireAdminActor(
    adminUsername,
    adminPassword,
    "Konfirmasi dengan username dan kata sandi Admin Utama yang valid."
  );

  const safeUsername = String(username || "").trim().toLowerCase();
  const safeEmail = String(email || "").trim().toLowerCase();
  const safeName = String(name || "").trim();
  if (!/^[a-z0-9._-]{3,32}$/.test(safeUsername)) {
    throw new HttpError(400, "Username harus 3-32 karakter: huruf kecil, angka, titik, garis bawah, atau strip.");
  }
  if (safeUsername === "admin.utama") {
    throw new HttpError(409, "Username admin.utama sudah dicadangkan untuk akun permanen.");
  }
  if (safeEmail.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail)) {
    throw new HttpError(400, "Alamat email wajib valid dan maksimal 191 karakter.");
  }
  if (!safeName || safeName.length > 120 || !USER_ROLES.has(role)) {
    throw new HttpError(400, "Nama dan peran akun harus diisi dengan benar.");
  }
  if (typeof password !== "string" || password.length < 8) {
    throw new HttpError(400, "Kata sandi harus memiliki minimal 8 karakter.");
  }

  const sb = getSupabase();
  const { data: dupUsername, error: dupUsernameError } = await sb
    .from("pengguna")
    .select("username")
    .in("username", [safeUsername, safeEmail])
    .limit(1);
  if (dupUsernameError) throw dupUsernameError;
  const { data: dupEmail, error: dupEmailError } = await sb
    .from("pengguna")
    .select("username")
    .in("email", [safeUsername, safeEmail])
    .limit(1);
  if (dupEmailError) throw dupEmailError;
  if ((dupUsername && dupUsername.length) || (dupEmail && dupEmail.length)) {
    throw new HttpError(409, "Username atau email sudah digunakan.");
  }

  const { error } = await sb.from("pengguna").insert({
    username: safeUsername,
    email: safeEmail,
    password_hash: hashPassword(password),
    role,
    name: safeName,
  });
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Username atau email sudah digunakan.");
    throw error;
  }

  return ok(
    { user: { username: safeUsername, email: safeEmail, name: safeName, role, isPermanent: false } },
    201
  );
}

async function deleteUserRoute({ params, body }) {
  const username = String(params[0] || "").trim().toLowerCase();
  const { adminUsername, adminPassword } = body || {};
  await requireAdminActor(
    adminUsername,
    adminPassword,
    "Konfirmasi dengan username dan kata sandi Admin Utama yang valid."
  );
  if (username === "admin.utama") {
    throw new HttpError(403, "Akun Admin Utama permanen tidak dapat dihapus.");
  }

  const { data, error } = await getSupabase()
    .from("pengguna")
    .delete()
    .eq("username", username)
    .select("username");
  if (error) throw error;
  if (!data || data.length === 0) throw new HttpError(404, "Akun tidak ditemukan.");
  return ok({ ok: true });
}

async function saveSettingRoute({ params, body }) {
  const key = params[0];
  if (!ALLOWED_SETTING_KEYS.has(key)) throw new HttpError(400, "Setting key tidak valid.");
  await upsertSetting(key, body?.value ?? null);
  return ok({ ok: true, key });
}

async function createProductRoute({ body }) {
  const p = body || {};
  if (!p.id || !p.name) throw new HttpError(400, "Data produk tidak lengkap.");

  const price = Number(p.price) || 0;
  const hpp = Number(p.hpp) || 0;
  const { error } = await getSupabase().from("produk").insert({
    id: p.id,
    name: p.name,
    price,
    hpp,
    margin: Number(p.margin ?? price - hpp) || 0,
    oven: Number(p.oven) || 0,
    mixer: Number(p.mixer) || 0,
    sdm: Number(p.sdm) || 0,
    dmin: Number(p.dmin) || 0,
    dmax: Number(p.dmax) || 0,
    shelf_days: Number(p.shelfDays) || 1,
    berat_adonan: Number(p.beratAdonan) || 50,
    bom_json: p.bom || {},
    sort_order: Number(p.sortOrder) || 99,
  });
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Produk dengan ID tersebut sudah ada.");
    throw error;
  }
  return ok({ ok: true, product: p }, 201);
}

async function updateProductRoute({ params, body }) {
  const id = params[0];
  const patch = body || {};
  const cur = await selectOne("produk", "*", "id", id);
  if (!cur) throw new HttpError(404, "Produk tidak ditemukan.");

  const price = patch.price !== undefined ? Number(patch.price) : Number(cur.price);
  const hpp = patch.hpp !== undefined ? Number(patch.hpp) : Number(cur.hpp);
  const margin = patch.margin !== undefined ? Number(patch.margin) : price - hpp;
  const bom = patch.bom !== undefined ? patch.bom : parseJson(cur.bom_json, {});

  const { error } = await getSupabase()
    .from("produk")
    .update({
      name: patch.name ?? cur.name,
      price,
      hpp,
      margin,
      oven: patch.oven !== undefined ? Number(patch.oven) : Number(cur.oven),
      mixer: patch.mixer !== undefined ? Number(patch.mixer) : Number(cur.mixer),
      sdm: patch.sdm !== undefined ? Number(patch.sdm) : Number(cur.sdm),
      dmin: patch.dmin !== undefined ? Number(patch.dmin) : Number(cur.dmin),
      dmax: patch.dmax !== undefined ? Number(patch.dmax) : Number(cur.dmax),
      shelf_days: patch.shelfDays !== undefined ? Number(patch.shelfDays) : Number(cur.shelf_days),
      berat_adonan: patch.beratAdonan !== undefined ? Number(patch.beratAdonan) : Number(cur.berat_adonan),
      bom_json: bom,
    })
    .eq("id", id);
  if (error) throw error;
  return ok({ ok: true });
}

async function createMaterialRoute({ body }) {
  const { material, initialLog } = body || {};
  if (!material?.id || !material?.name) throw new HttpError(400, "Data bahan tidak lengkap.");

  const { error } = await getSupabase().from("bahan_baku").insert({
    id: material.id,
    name: material.name,
    unit: material.unit || "kg",
    category: material.category || "utama",
    stock: Number(material.stock) || 0,
    price: Number(material.price) || 0,
    min_stock: Number(material.minStock) || 0,
    shelf_days: Number(material.shelfDays) || 90,
    sort_order: 99,
  });
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Bahan dengan ID tersebut sudah ada.");
    throw error;
  }
  if (initialLog) await insertStockLogs([initialLog], { reverse: false });
  return ok({ ok: true }, 201);
}

async function updateMaterialRoute({ params, body }) {
  const id = params[0];
  const patch = body || {};
  const cur = await selectOne("bahan_baku", "*", "id", id);
  if (!cur) throw new HttpError(404, "Bahan tidak ditemukan.");

  const { error } = await getSupabase()
    .from("bahan_baku")
    .update({
      name: patch.name ?? cur.name,
      unit: patch.unit ?? cur.unit,
      category: patch.category ?? cur.category,
      stock: patch.stock !== undefined ? Number(patch.stock) : Number(cur.stock),
      price: patch.price !== undefined ? Number(patch.price) : Number(cur.price),
      min_stock: patch.minStock !== undefined ? Number(patch.minStock) : Number(cur.min_stock),
      shelf_days: patch.shelfDays !== undefined ? Number(patch.shelfDays) : Number(cur.shelf_days),
    })
    .eq("id", id);
  if (error) throw error;
  return ok({ ok: true });
}

async function deleteMaterialRoute({ params }) {
  const id = params[0];
  const sb = getSupabase();
  const { error } = await sb.from("bahan_baku").delete().eq("id", id);
  if (error) throw error;

  const { data: products, error: productsError } = await sb
    .from("produk")
    .select("id, bom_json");
  if (productsError) throw productsError;

  for (const p of products || []) {
    const bom = parseJson(p.bom_json, {});
    if (Object.prototype.hasOwnProperty.call(bom, id)) {
      delete bom[id];
      const { error: updateError } = await sb
        .from("produk")
        .update({ bom_json: bom })
        .eq("id", p.id);
      if (updateError) throw updateError;
    }
  }
  return ok({ ok: true });
}

async function createStockLogRoute({ body }) {
  const { log, newStock } = body || {};
  if (!log?.id || !log?.materialId) throw new HttpError(400, "Data mutasi stok tidak lengkap.");

  const { error } = await getSupabase()
    .from("bahan_baku")
    .update({ stock: Number(newStock) || 0 })
    .eq("id", log.materialId);
  if (error) throw error;
  await insertStockLogs([log], { reverse: false });
  return ok({ ok: true }, 201);
}

async function createOrderRoute({ body }) {
  const o = body || {};
  if (!o.id || !o.act) throw new HttpError(400, "Data pesanan tidak lengkap.");
  const { error } = await getSupabase().from("pesanan_pelanggan").insert({
    id: o.id,
    act: o.act,
    product_id: o.productId || null,
    emoji: o.emoji || "",
    tint: o.tint || "#FDE8E8",
    sub: o.sub || "Produksi Rutin",
    deadline: o.deadline || "Segera",
    qty: Number(o.qty) || 0,
    status: o.status || "Menunggu",
    st: o.st || "wait",
    note: o.note || "",
    payment_method: o.paymentMethod || "Tunai",
    recording_method: o.recordingMethod || "Manual",
  });
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Pesanan dengan ID tersebut sudah ada.");
    throw error;
  }
  return ok({ ok: true }, 201);
}

async function updateOrderStatusRoute({ params, body }) {
  const id = params[0];
  const { status, st } = body || {};
  const { error } = await getSupabase()
    .from("pesanan_pelanggan")
    .update({ status, st })
    .eq("id", id);
  if (error) throw error;
  return ok({ ok: true });
}

async function createProductionReportRoute({ body }) {
  const { report, batches = [], materialUpdates = [], stockLogs = [] } = body || {};
  if (!report?.id) throw new HttpError(400, "Data realisasi produksi tidak lengkap.");

  await updateMaterialStocks(materialUpdates || []);
  await insertStockLogs(stockLogs || [], { reverse: true });
  await insertProductionReport(report);
  await insertBatches(batches || []);
  return ok({ ok: true }, 201);
}

async function createSaleRoute({ body }) {
  const { sale, batchUpdates = [] } = body || {};
  if (!sale?.id) throw new HttpError(400, "Data penjualan tidak lengkap.");

  await updateBatchRemaining(batchUpdates || []);
  await insertSalesEntries([sale]);
  return ok({ ok: true }, 201);
}

async function discardExpiredRoute({ body }) {
  const { wasteEntries = [], batchIds = [] } = body || {};
  await updateBatchRemaining((batchIds || []).map((id) => ({ id, remaining: 0 })));
  await insertRows(
    "roti_terbuang",
    (wasteEntries || []).map((w) => ({
      id: w.id,
      waste_date: w.date,
      product_id: w.productId,
      qty: Number(w.qty) || 0,
      recorded_by: w.by || "-",
    }))
  );
  return ok({ ok: true }, 201);
}

async function createTransactionRoute({ body }) {
  const { trx, salesEntries = [], batchUpdates = [] } = body || {};
  if (!trx?.id) throw new HttpError(400, "Data transaksi kasir tidak lengkap.");

  await updateBatchRemaining(batchUpdates || []);
  const { error } = await getSupabase().from("transaksi_kasir").insert({
    id: trx.id,
    trx_date: trx.date,
    ts: trx.ts,
    items_json: trx.items || [],
    total: Number(trx.total) || 0,
    method: trx.method || "Tunai",
    paid: Number(trx.paid) || 0,
    change_amount: Number(trx.change) || 0,
    ref: trx.ref || "",
    cashier_by: trx.by || "-",
    no_stock: Boolean(trx.noStock),
  });
  if (error) throw error;
  await insertSalesEntries(salesEntries || [], trx.id);
  return ok({ ok: true }, 201);
}

async function startRunRoute({ body }) {
  const { run, materialUpdates = [], stockLogs = [] } = body || {};
  if (!run?.id) throw new HttpError(400, "Data batch produksi tidak lengkap.");

  await updateMaterialStocks(materialUpdates || []);
  await insertStockLogs(stockLogs || [], { reverse: true });
  const { error } = await getSupabase().from("proses_produksi").insert({
    id: run.id,
    run_date: run.date,
    product_id: run.productId,
    product_name: run.productName,
    kg: Number(run.kg) || 0,
    units: Number(run.units) || 0,
    started_at: run.startedAt,
    finished_at: run.finishedAt || null,
    current_stage: Number(run.current) || 0,
    status: run.status || "jalan",
    started_by: run.by || "-",
    stages_json: run.stages || [],
  });
  if (error) throw error;
  return ok({ ok: true }, 201);
}

async function updateRunRoute({ params, body }) {
  const id = params[0];
  const { stages, current, status, finishedAt, batch, realisasi } = body || {};

  const patch = {};
  if (stages !== undefined) patch.stages_json = stages;
  if (current !== undefined) patch.current_stage = Number(current);
  if (status !== undefined && status !== null) patch.status = status;
  if (finishedAt !== undefined && finishedAt !== null) patch.finished_at = finishedAt;

  if (Object.keys(patch).length) {
    const { error } = await getSupabase()
      .from("proses_produksi")
      .update(patch)
      .eq("id", id);
    if (error) throw error;
  }
  if (batch) await insertBatches([batch]);
  if (realisasi) await insertProductionReport(realisasi);
  return ok({ ok: true });
}

async function createPurchaseRequestRoute({ body }) {
  const r = body || {};
  if (!r.id) throw new HttpError(400, "Data pengajuan tidak lengkap.");
  const { error } = await getSupabase().from("pengajuan_bahan").insert({
    id: r.id,
    req_date: r.date,
    requested_by: r.by || "-",
    material_id: r.materialId,
    qty: Number(r.qty) || 0,
    reason: r.reason || "-",
    status: r.status || "Menunggu",
    decided_by: r.decidedBy || null,
  });
  if (error) throw error;
  return ok({ ok: true }, 201);
}

async function decidePurchaseRequestRoute({ params, body }) {
  const id = params[0];
  const { status, decidedBy } = body || {};
  const { error } = await getSupabase()
    .from("pengajuan_bahan")
    .update({ status, decided_by: decidedBy || null })
    .eq("id", id);
  if (error) throw error;
  return ok({ ok: true });
}

async function receivePurchaseRequestRoute({ params, body }) {
  const id = params[0];
  const { materialId, newStock, log } = body || {};
  const sb = getSupabase();
  const { error: requestError } = await sb
    .from("pengajuan_bahan")
    .update({ status: "Diterima" })
    .eq("id", id);
  if (requestError) throw requestError;

  const { error: stockError } = await sb
    .from("bahan_baku")
    .update({ stock: Number(newStock) || 0 })
    .eq("id", materialId);
  if (stockError) throw stockError;
  if (log) await insertStockLogs([log], { reverse: false });
  return ok({ ok: true });
}

async function createDeleteRequestRoute({ body }) {
  const dr = body || {};
  if (!dr.id) throw new HttpError(400, "Data permintaan hapus tidak lengkap.");
  const { error } = await getSupabase().from("permintaan_hapus_data").insert({
    id: dr.id,
    target_type: dr.targetType,
    target_label: dr.targetLabel,
    target_id: dr.targetId,
    summary: dr.summary || "",
    reason: dr.reason || "",
    requested_by: dr.requestedBy,
    requested_role: dr.requestedRole,
    requested_at: dr.requestedAt,
    status: dr.status || "Menunggu",
    decided_by: dr.decidedBy || null,
    decided_at: dr.decidedAt || null,
  });
  if (error) throw error;
  return ok({ ok: true }, 201);
}

async function validateDeleteRequestRoute({ params, body }) {
  const id = params[0];
  const { approve, decidedAt, adminUsername, adminPassword } = body || {};
  const actor = await requireAdminActor(
    adminUsername,
    adminPassword,
    "Konfirmasi dengan akun dan kata sandi Admin Utama yang valid."
  );

  const sb = getSupabase();
  const { data: dr, error } = await sb
    .from("permintaan_hapus_data")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!dr) throw new HttpError(404, "Permintaan hapus tidak ditemukan.");
  if (dr.status !== "Menunggu") throw new HttpError(409, "Permintaan hapus sudah diputuskan.");

  if (approve) {
    const archive = await archiveAndDelete({
      archiveId: id,
      requestId: id,
      targetType: dr.target_type,
      targetLabel: dr.target_label,
      targetId: dr.target_id,
      summary: dr.summary,
      reason: dr.reason,
      requestedBy: dr.requested_by,
      requestedRole: dr.requested_role,
      deletedBy: actor.name,
      deletedAt: decidedAt,
    });
    if (!archive) throw new HttpError(404, "Item yang diajukan tidak ditemukan.");
  }

  const { error: updateError } = await sb
    .from("permintaan_hapus_data")
    .update({
      status: approve ? "Disetujui" : "Ditolak",
      decided_by: actor.name,
      decided_at: decidedAt || new Date().toISOString(),
    })
    .eq("id", id);
  if (updateError) throw updateError;
  return ok({ ok: true });
}

async function hardDeleteRecordRoute({ params, body }) {
  const targetType = params[0];
  const targetId = params[1];
  const {
    archiveId,
    targetLabel,
    summary,
    reason,
    requestedBy,
    requestedRole,
    decidedAt,
    adminUsername,
    adminPassword,
  } = body || {};
  const actor = await requireAdminActor(
    adminUsername,
    adminPassword,
    "Konfirmasi dengan akun dan kata sandi Admin Utama yang valid."
  );
  if (!DELETE_TARGET_TABLES[targetType]) {
    throw new HttpError(400, "Tipe target hapus tidak valid.");
  }

  const decided = decidedAt || new Date().toISOString();
  const archivedRecord = await archiveAndDelete({
    archiveId,
    targetType,
    targetLabel,
    summary,
    reason,
    targetId,
    requestedBy,
    requestedRole,
    deletedBy: actor.name,
    deletedAt: decided,
  });
  if (!archivedRecord) throw new HttpError(404, "Item yang akan dihapus tidak ditemukan.");

  const { error } = await getSupabase()
    .from("permintaan_hapus_data")
    .update({ status: "Disetujui", decided_by: actor.name, decided_at: decided })
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .eq("status", "Menunggu");
  if (error) throw error;

  return ok({ ok: true, deletedRecord: archivedRecord });
}

async function restoreDeletedRecordRoute({ params, body }) {
  const id = params[0];
  const { restoredAt, adminUsername, adminPassword } = body || {};
  const actor = await requireAdminActor(
    adminUsername,
    adminPassword,
    "Konfirmasi dengan akun dan kata sandi Admin Utama yang valid."
  );

  const sb = getSupabase();
  const { data: archive, error } = await sb
    .from("arsip_hapus_data")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!archive) throw new HttpError(404, "Arsip item tidak ditemukan.");
  if (archive.restored_at) throw new HttpError(409, "Item ini sudah dipulihkan.");

  await restoreArchivedRecord(archive);

  const decidedAt = restoredAt || new Date().toISOString();
  const { error: archiveUpdateError } = await sb
    .from("arsip_hapus_data")
    .update({ restored_by: actor.name, restored_at: decidedAt })
    .eq("id", id);
  if (archiveUpdateError) throw archiveUpdateError;

  if (archive.request_id) {
    const { error: requestUpdateError } = await sb
      .from("permintaan_hapus_data")
      .update({ status: "Dipulihkan" })
      .eq("id", archive.request_id)
      .eq("status", "Disetujui");
    if (requestUpdateError) throw requestUpdateError;
  }
  return ok({ ok: true });
}

async function createAuditLogRoute({ body }) {
  const a = body || {};
  if (!a.id) throw new HttpError(400, "Data audit log tidak lengkap.");
  const { error } = await getSupabase().from("log_aktivitas").insert({
    id: a.id,
    ts: a.ts,
    user_name: a.user || "-",
    role_label: a.role || "-",
    action: a.action,
    detail: a.detail || "",
    denied: Boolean(a.denied),
  });
  if (error) throw error;
  return ok({ ok: true }, 201);
}

async function resetRoute() {
  await seedDatabase({ forceReset: true });
  return ok(await fetchBootstrapState());
}

/* -------------------------------------------------------------------------- */
/* Router                                                                     */
/* -------------------------------------------------------------------------- */

const routes = [
  { method: "GET", pattern: /^\/health$/, handler: healthRoute },
  { method: "GET", pattern: /^\/bootstrap$/, handler: async () => ok(await fetchBootstrapState()) },
  { method: "POST", pattern: /^\/auth\/login$/, handler: loginRoute },
  { method: "POST", pattern: /^\/users$/, handler: createUserRoute },
  { method: "DELETE", pattern: /^\/users\/([^/]+)$/, handler: deleteUserRoute },
  { method: "PUT", pattern: /^\/settings\/([^/]+)$/, handler: saveSettingRoute },
  { method: "POST", pattern: /^\/products$/, handler: createProductRoute },
  { method: "PATCH", pattern: /^\/products\/([^/]+)$/, handler: updateProductRoute },
  { method: "POST", pattern: /^\/materials$/, handler: createMaterialRoute },
  { method: "PATCH", pattern: /^\/materials\/([^/]+)$/, handler: updateMaterialRoute },
  { method: "DELETE", pattern: /^\/materials\/([^/]+)$/, handler: deleteMaterialRoute },
  { method: "POST", pattern: /^\/stock-logs$/, handler: createStockLogRoute },
  { method: "POST", pattern: /^\/orders$/, handler: createOrderRoute },
  { method: "PATCH", pattern: /^\/orders\/([^/]+)$/, handler: updateOrderStatusRoute },
  { method: "POST", pattern: /^\/production-reports$/, handler: createProductionReportRoute },
  { method: "POST", pattern: /^\/sales$/, handler: createSaleRoute },
  { method: "POST", pattern: /^\/waste\/discard-expired$/, handler: discardExpiredRoute },
  { method: "POST", pattern: /^\/transactions$/, handler: createTransactionRoute },
  { method: "POST", pattern: /^\/production-runs$/, handler: startRunRoute },
  { method: "PATCH", pattern: /^\/production-runs\/([^/]+)$/, handler: updateRunRoute },
  { method: "POST", pattern: /^\/purchase-requests$/, handler: createPurchaseRequestRoute },
  { method: "PATCH", pattern: /^\/purchase-requests\/([^/]+)\/decide$/, handler: decidePurchaseRequestRoute },
  { method: "POST", pattern: /^\/purchase-requests\/([^/]+)\/receive$/, handler: receivePurchaseRequestRoute },
  { method: "POST", pattern: /^\/delete-requests$/, handler: createDeleteRequestRoute },
  { method: "PATCH", pattern: /^\/delete-requests\/([^/]+)\/validate$/, handler: validateDeleteRequestRoute },
  { method: "DELETE", pattern: /^\/records\/([^/]+)\/([^/]+)$/, handler: hardDeleteRecordRoute },
  { method: "PATCH", pattern: /^\/delete-archive\/([^/]+)\/restore$/, handler: restoreDeletedRecordRoute },
  { method: "POST", pattern: /^\/audit-logs$/, handler: createAuditLogRoute },
  { method: "POST", pattern: /^\/reset$/, handler: resetRoute },
];

export async function handleApiRequest({ method = "GET", pathname = "/", body } = {}) {
  const routePath = normalizePath(pathname);
  const httpMethod = String(method).toUpperCase();
  try {
    const parsedBody = normalizeBody(body);
    for (const route of routes) {
      if (route.method !== httpMethod) continue;
      const match = routePath.match(route.pattern);
      if (!match) continue;
      let params;
      try {
        params = match.slice(1).map((part) => decodeURIComponent(part));
      } catch {
        throw new HttpError(400, "Parameter URL tidak valid.");
      }
      return await route.handler({ params, body: parsedBody, method: httpMethod, pathname: routePath });
    }
    return ok({ error: "Endpoint tidak ditemukan." }, 404);
  } catch (error) {
    if (error instanceof HttpError) {
      return ok({ error: error.message }, error.status);
    }
    const code = error && error.code;
    if (code === "23505") {
      return ok({ error: "Data dengan kunci yang sama sudah ada." }, 409);
    }
    if (code === "23503") {
      return ok({ error: "Data terkait tidak ditemukan atau masih digunakan oleh data lain." }, 409);
    }
    if (code === "23502") {
      return ok({ error: "Data wajib belum lengkap." }, 400);
    }
    if (code === "23514") {
      return ok({ error: "Nilai data tidak memenuhi validasi database." }, 400);
    }
    if (code === "22P02") {
      return ok({ error: "Format data tidak valid." }, 400);
    }
    console.error("[API ERROR]", httpMethod, routePath, error && error.message ? error.message : error);
    return ok({ error: (error && error.message) || "Terjadi kesalahan pada server." }, 500);
  }
}
