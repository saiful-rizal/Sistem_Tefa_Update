import crypto from "node:crypto";
import { getSupabase } from "./supabase.js";
import { createSessionToken, readSessionUsername } from "./session-auth.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { seedDatabase } from "./seed.js";
import {
  getOrderedProductIds,
  insertBatches,
  insertProductionReport,
  insertRows,
  insertSalesEntries,
  insertStockLogs,
  parseJson,
  productionDetailRows,
  replaceProductBom,
  replaceReportDetails,
  replaceTransactionItems,
  syncRunStages,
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
  order: ["id", "act", "product_id", "emoji", "tint", "sub", "deadline", "qty", "status", "st", "note", "payment_method", "recording_method", "created_by_user_id", "updated_by_user_id", "created_at"],
  realisasi: ["id", "report_date", "day_name", "quantities_json", "reject_qty", "note", "created_by", "created_by_user_id", "created_at"],
  run: ["id", "run_date", "product_id", "product_name", "kg", "units", "started_at", "finished_at", "current_stage", "status", "started_by", "started_by_user_id", "finished_by_user_id", "updated_by_user_id", "stages_json", "created_at"],
  log: ["id", "log_date", "material_id", "type", "qty", "note", "created_by_user_id", "request_id", "run_id", "report_id", "created_at"],
  request: ["id", "req_date", "requested_by", "requested_by_user_id", "material_id", "qty", "reason", "status", "decided_by", "decided_by_user_id", "decided_at", "received_by", "received_by_user_id", "received_at", "created_at"],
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

const USER_ALIASES = {
  "admin utama demo": "admin.utama",
  "admin utama": "admin.utama",
  "admin utama (biasa)": "admin.utama.biasa",
  "admin produksi demo": "admin.produksi",
  "admin produksi": "admin.produksi",
  "kasir demo": "kasir",
  "kasir": "kasir",
};

async function resolveActor(actorUsername, fallbackText = "") {
  const sb = getSupabase();
  const username = String(actorUsername || "").trim().toLowerCase();
  if (username) {
    const { data, error } = await sb
      .from("pengguna")
      .select("id, username, name, role")
      .eq("username", username)
      .maybeSingle();
    if (error) throw error;
    if (data) return data;
  }

  const text = String(fallbackText || "").trim();
  if (text && text !== "-") {
    const lower = text.toLowerCase();
    const mapped = USER_ALIASES[lower] || lower;
    const { data: byUsername, error: usernameError } = await sb
      .from("pengguna")
      .select("id, username, name, role")
      .eq("username", mapped)
      .limit(1);
    if (usernameError) throw usernameError;
    if (byUsername && byUsername[0]) return byUsername[0];

    const { data: byName, error: nameError } = await sb
      .from("pengguna")
      .select("id, username, name, role")
      .ilike("name", text)
      .limit(1);
    if (nameError) throw nameError;
    if (byName && byName[0]) return byName[0];
  }

  // Fallback aman agar setiap catatan baru tetap memiliki relasi pengguna.
  const { data: fallback, error: fallbackError } = await sb
    .from("pengguna")
    .select("id, username, name, role")
    .eq("username", "admin.utama")
    .limit(1);
  if (fallbackError) throw fallbackError;
  return fallback && fallback[0] ? fallback[0] : null;
}

async function verifyAdminActor(username, password) {
  if (!username || !password) return null;
  const uname = String(username).trim().toLowerCase();
  if (uname !== "admin.utama") return null;
  const user = await selectOne("pengguna", "id, username, name, role, password_hash", "username", uname);
  if (!user || user.role !== "utama") return null;
  if (!verifyPassword(String(password), user.password_hash)) return null;
  return { id: user.id, username: user.username, name: user.name };
}

async function insertProductionReportWithDetails(report, actorId = null) {
  const productIds = await getOrderedProductIds();
  const detailRows = productionDetailRows(report, productIds);
  await insertProductionReport(
    { ...report, createdByUserId: actorId ?? report.createdByUserId ?? null },
    detailRows
  );
}

async function validateProductionStockUpdates(materialUpdates, stockLogs, { allowEmpty = false } = {}) {
  const updates = Array.isArray(materialUpdates) ? materialUpdates : [];
  const logs = Array.isArray(stockLogs) ? stockLogs : [];
  if (allowEmpty && updates.length === 0 && logs.length === 0) return;

  const updateById = new Map();
  for (const update of updates) {
    const stock = Number(update?.stock);
    if (!update?.id || !Number.isFinite(stock) || stock < 0 || updateById.has(update.id)) {
      throw new HttpError(400, "Data perubahan stok tidak valid.");
    }
    updateById.set(update.id, stock);
  }

  const quantityByMaterial = new Map();
  for (const log of logs) {
    const qty = Number(log?.qty);
    if (
      log?.type !== "Keluar" ||
      !log.materialId ||
      !Number.isFinite(qty) ||
      qty <= 0
    ) {
      throw new HttpError(403, "Admin Produksi hanya dapat mencatat pemakaian bahan.");
    }
    quantityByMaterial.set(
      log.materialId,
      (quantityByMaterial.get(log.materialId) || 0) + qty
    );
  }

  if ([...quantityByMaterial.keys()].some((materialId) => !updateById.has(materialId))) {
    throw new HttpError(400, "Log pemakaian tidak memiliki perubahan stok terkait.");
  }

  const { data: rows, error } = await getSupabase()
    .from("bahan_baku")
    .select("id, stock");
  if (error) throw error;
  const currentById = new Map((rows || []).map((row) => [row.id, Number(row.stock)]));
  if (
    updateById.size !== currentById.size ||
    [...currentById.keys()].some((materialId) => !updateById.has(materialId))
  ) {
    throw new HttpError(400, "Perubahan stok harus mencakup seluruh bahan baku.");
  }

  for (const [materialId, nextStock] of updateById) {
    const currentStock = currentById.get(materialId);
    if (currentStock === undefined) throw new HttpError(404, "Bahan baku tidak ditemukan.");
    const expectedStock = Math.round(
      (currentStock - (quantityByMaterial.get(materialId) || 0)) * 100
    ) / 100;
    if (expectedStock < -1e-9 || Math.abs(nextStock - Math.max(0, expectedStock)) > 0.01) {
      throw new HttpError(409, "Stok berubah atau tidak sesuai dengan jumlah pemakaian. Muat ulang data lalu coba lagi.");
    }
  }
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

function mapArchivedData(targetType, data, userName = (_id, fallback) => fallback || "-") {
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
      by: userName(data.created_by_user_id, "-"),
      updatedBy: userName(data.updated_by_user_id, "-"),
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
      by: userName(data.created_by_user_id, data.created_by || "-"),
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
      by: userName(data.started_by_user_id, data.started_by || "-"),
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
      by: userName(data.created_by_user_id, "-"),
      requestId: data.request_id || null,
      runId: data.run_id || null,
      reportId: data.report_id || null,
    };
  }
  if (targetType === "request") {
    return {
      id: data.id,
      date: data.req_date,
      by: userName(data.requested_by_user_id, data.requested_by || "-"),
      materialId: data.material_id,
      qty: Number(data.qty),
      reason: data.reason || "-",
      status: data.status,
      decidedBy: userName(data.decided_by_user_id, data.decided_by || null) || undefined,
      receivedBy: userName(data.received_by_user_id, data.received_by || null) || undefined,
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
    runStageRows,
    auditRows,
    deleteRows,
    deletedRows,
    userRows,
    productBahanRows,
    reportDetailRows,
    trxItemRows,
  ] = await Promise.all([
    sb.from("pengaturan_aplikasi").select("setting_key, value_json, updated_by_user_id").then(unwrap),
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
    sb.from("proses_produksi_tahap").select("run_id, stage_id, urutan, started_at, finished_at, done_by_user_id").order("run_id", { ascending: true }).order("urutan", { ascending: true }).then(unwrap),
    sb.from("log_aktivitas").select("*").order("seq", { ascending: false }).limit(200).then(unwrap),
    sb.from("permintaan_hapus_data").select("*").order("seq", { ascending: false }).limit(200).then(unwrap),
    sb.from("arsip_hapus_data").select("*").order("seq", { ascending: false }).limit(500).then(unwrap),
    sb.from("pengguna").select("id, username, email, name, role").then(unwrap),
    sb.from("produk_bahan").select("product_id, material_id, qty").then(unwrap),
    sb.from("laporan_produksi_detail").select("report_id, product_id, qty").then(unwrap),
    sb.from("transaksi_kasir_item").select("trx_id, product_id, name_snapshot, qty, price, line_no").order("trx_id", { ascending: true }).order("line_no", { ascending: true }).then(unwrap),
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

  const userById = new Map((userRows || []).map((row) => [Number(row.id), row]));
  const userName = (id, fallback = "-") => {
    if (id === null || id === undefined) return fallback;
    const user = userById.get(Number(id));
    return user?.name || fallback;
  };
  const userUsername = (id) => {
    if (id === null || id === undefined) return null;
    const user = userById.get(Number(id));
    return user?.username || null;
  };
  const userIdOrNull = (id) => (id === null || id === undefined ? null : id);

  const bomByProduct = new Map();
  for (const row of productBahanRows || []) {
    if (!bomByProduct.has(row.product_id)) bomByProduct.set(row.product_id, {});
    bomByProduct.get(row.product_id)[row.material_id] = Number(row.qty);
  }
  const mappedProducts = (productRows || []).map((r) => {
    const bom = bomByProduct.get(r.id);
    return mapProduct({
      ...r,
      bom_json: bom && Object.keys(bom).length ? bom : parseJson(r.bom_json, {}),
    });
  });
  const orderedProductIds = (productRows || []).map((r) => r.id);

  const reportDetailsByReport = new Map();
  for (const row of reportDetailRows || []) {
    if (!reportDetailsByReport.has(row.report_id)) reportDetailsByReport.set(row.report_id, new Map());
    reportDetailsByReport.get(row.report_id).set(row.product_id, Number(row.qty));
  }

  const runStagesByRun = new Map();
  for (const row of runStageRows || []) {
    if (!runStagesByRun.has(row.run_id)) runStagesByRun.set(row.run_id, new Map());
    runStagesByRun.get(row.run_id).set(String(row.stage_id), row);
  }

  const trxItemsByTrx = new Map();
  for (const row of trxItemRows || []) {
    if (!trxItemsByTrx.has(row.trx_id)) trxItemsByTrx.set(row.trx_id, []);
    trxItemsByTrx.get(row.trx_id).push({
      productId: row.product_id,
      name: row.name_snapshot || "",
      qty: Number(row.qty),
      price: Number(row.price),
    });
  }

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
    products: mappedProducts,
    materials: (materialRows || []).map(mapMaterial),
    logs: (logRows || []).map((r) => ({
      id: r.id,
      date: r.log_date,
      materialId: r.material_id,
      type: r.type,
      qty: Number(r.qty),
      note: r.note || "",
      by: userName(r.created_by_user_id, "-"),
      byUsername: userUsername(r.created_by_user_id),
      byUserId: userIdOrNull(r.created_by_user_id),
      requestId: r.request_id || null,
      runId: r.run_id || null,
      reportId: r.report_id || null,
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
      by: userName(r.created_by_user_id, "-"),
      byUsername: userUsername(r.created_by_user_id),
      byUserId: userIdOrNull(r.created_by_user_id),
      updatedBy: userName(r.updated_by_user_id, "-"),
      updatedByUsername: userUsername(r.updated_by_user_id),
      updatedByUserId: userIdOrNull(r.updated_by_user_id),
    })),
    realisasi: (reportRows || []).map((r) => {
      const detail = reportDetailsByReport.get(r.id);
      const quantities = {};
      if (detail && detail.size) {
        orderedProductIds.forEach((productId, index) => {
          quantities[`x${index + 1}`] = Number(detail.get(productId) || 0);
        });
      } else {
        Object.assign(quantities, parseJson(r.quantities_json, {}));
      }
      return {
        id: r.id,
        date: r.report_date,
        day: r.day_name,
        ...quantities,
        reject: Number(r.reject_qty),
        note: r.note || "",
        by: userName(r.created_by_user_id, r.created_by || "-"),
        byUsername: userUsername(r.created_by_user_id),
        byUserId: userIdOrNull(r.created_by_user_id),
      };
    }),
    requests: (requestRows || []).map((r) => ({
      id: r.id,
      date: r.req_date,
      by: userName(r.requested_by_user_id, r.requested_by || "-"),
      byUsername: userUsername(r.requested_by_user_id),
      byUserId: userIdOrNull(r.requested_by_user_id),
      materialId: r.material_id,
      qty: Number(r.qty),
      reason: r.reason || "-",
      status: r.status,
      decidedBy: userName(r.decided_by_user_id, r.decided_by || null) || undefined,
      decidedByUsername: userUsername(r.decided_by_user_id),
      decidedByUserId: userIdOrNull(r.decided_by_user_id),
      decidedAt: r.decided_at || null,
      receivedBy: userName(r.received_by_user_id, r.received_by || null) || undefined,
      receivedByUsername: userUsername(r.received_by_user_id),
      receivedByUserId: userIdOrNull(r.received_by_user_id),
      receivedAt: r.received_at || null,
    })),
    batches: (batchRows || []).map((r) => ({
      id: r.id,
      productId: r.product_id,
      date: r.batch_date,
      qty: Number(r.qty),
      remaining: Number(r.remaining),
      by: userName(r.created_by_user_id, "-"),
      byUsername: userUsername(r.created_by_user_id),
      byUserId: userIdOrNull(r.created_by_user_id),
      reportId: r.report_id || null,
      runId: r.run_id || null,
    })),
    sales: (saleRows || []).map((r) => ({
      id: r.id,
      date: r.sale_date,
      productId: r.product_id,
      qty: Number(r.qty),
      by: userName(r.sold_by_user_id, r.sold_by || "-"),
      byUsername: userUsername(r.sold_by_user_id),
      byUserId: userIdOrNull(r.sold_by_user_id),
      trxId: r.trx_id || undefined,
    })),
    waste: (wasteRows || []).map((r) => ({
      id: r.id,
      date: r.waste_date,
      productId: r.product_id,
      qty: Number(r.qty),
      by: userName(r.recorded_by_user_id, r.recorded_by || "-"),
      byUsername: userUsername(r.recorded_by_user_id),
      byUserId: userIdOrNull(r.recorded_by_user_id),
      batchId: r.batch_id || null,
    })),
    trx: (trxRows || []).map((r) => {
      const detailItems = trxItemsByTrx.get(r.id);
      return {
        id: r.id,
        date: r.trx_date,
        ts: r.ts,
        items: detailItems && detailItems.length ? detailItems : parseJson(r.items_json, []),
        total: Number(r.total),
        method: r.method,
        paid: Number(r.paid),
        change: Number(r.change_amount),
        ref: r.ref || "",
        by: userName(r.cashier_user_id, r.cashier_by || "-"),
        byUsername: userUsername(r.cashier_user_id),
        byUserId: userIdOrNull(r.cashier_user_id),
        noStock: Boolean(r.no_stock),
      };
    }),
    runs: (runRows || []).map((r) => {
      const storedStages = parseJson(r.stages_json, []);
      const stageTable = runStagesByRun.get(r.id);
      const stages = Array.isArray(storedStages) && storedStages.length
        ? storedStages.map((stage) => {
            const rel = stageTable?.get(String(stage.id ?? ""));
            if (!rel) return stage;
            return {
              ...stage,
              startedAt: stage.startedAt ?? rel.started_at ?? null,
              doneAt: stage.doneAt ?? rel.finished_at ?? null,
              doneBy: userName(rel.done_by_user_id, null) || undefined,
              doneByUserId: userIdOrNull(rel.done_by_user_id),
              doneByUsername: userUsername(rel.done_by_user_id),
            };
          })
        : Array.from(stageTable?.values() || []).map((rel) => ({
            id: rel.stage_id,
            startedAt: rel.started_at || null,
            doneAt: rel.finished_at || null,
            doneBy: userName(rel.done_by_user_id, null) || undefined,
            doneByUserId: userIdOrNull(rel.done_by_user_id),
            doneByUsername: userUsername(rel.done_by_user_id),
          }));
      return {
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
        by: userName(r.started_by_user_id, r.started_by || "-"),
        byUsername: userUsername(r.started_by_user_id),
        byUserId: userIdOrNull(r.started_by_user_id),
        stages,
      };
    }),
    audit: (auditRows || []).map((r) => ({
      id: r.id,
      ts: r.ts,
      user: userName(r.user_id, r.user_name || "-"),
      userId: userIdOrNull(r.user_id),
      userUsername: userUsername(r.user_id),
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
      requestedBy: userName(r.requested_by_user_id, r.requested_by || "-"),
      requestedByUsername: userUsername(r.requested_by_user_id),
      requestedByUserId: userIdOrNull(r.requested_by_user_id),
      requestedRole: r.requested_role,
      requestedAt: r.requested_at,
      status: r.status,
      decidedBy: userName(r.decided_by_user_id, r.decided_by || null) || null,
      decidedByUsername: userUsername(r.decided_by_user_id),
      decidedByUserId: userIdOrNull(r.decided_by_user_id),
      decidedAt: r.decided_at || null,
      restoredBy: userName(r.restored_by_user_id, r.restored_by || null) || null,
      restoredByUserId: userIdOrNull(r.restored_by_user_id),
      restoredAt: r.restored_at || null,
    })),
    deletedRecords: (deletedRows || []).map((r) => ({
      id: r.id,
      requestId: r.request_id || null,
      targetType: r.target_type,
      targetLabel: r.target_label,
      targetId: r.target_id,
      summary: r.summary || "",
      reason: r.reason || "",
      requestedBy: userName(r.requested_by_user_id, r.requested_by || "-"),
      requestedByUsername: userUsername(r.requested_by_user_id),
      requestedByUserId: userIdOrNull(r.requested_by_user_id),
      requestedRole: r.requested_role,
      deletedBy: userName(r.deleted_by_user_id, r.deleted_by || "-"),
      deletedByUsername: userUsername(r.deleted_by_user_id),
      deletedByUserId: userIdOrNull(r.deleted_by_user_id),
      deletedAt: r.deleted_at,
      data: mapArchivedData(r.target_type, parseJson(r.data_json, {}), userName),
      restoredBy: userName(r.restored_by_user_id, r.restored_by || null) || null,
      restoredByUsername: userUsername(r.restored_by_user_id),
      restoredByUserId: userIdOrNull(r.restored_by_user_id),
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
    deletedByUserId: details.deletedByUserId ?? null,
    requestedByUserId: details.requestedByUserId ?? null,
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
    requested_by_user_id: archive.requestedByUserId,
    requested_role: archive.requestedRole,
    deleted_by: archive.deletedBy,
    deleted_by_user_id: archive.deletedByUserId,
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
  if (!USER_ROLES.has(user.role)) throw new HttpError(403, "Peran akun tidak valid.");
  if (!verifyPassword(String(password || ""), user.password_hash)) {
    throw new HttpError(401, "Username/email atau kata sandi salah.");
  }

  const secret =
    process.env.API_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY;
  if (!secret) throw new Error("Secret sesi API belum dikonfigurasi.");
  const token = createSessionToken(user.username, secret);
  return ok({ user: { username: user.username, role: user.role, name: user.name, token } });
}

async function createUserRoute({ body }) {
  const { username, email, name, role, password, adminUsername, adminPassword } = body || {};
  const actor = await requireAdminActor(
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
    created_by_user_id: actor?.id ?? null,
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

async function saveSettingRoute({ params, body, actorUsername }) {
  const key = params[0];
  if (!ALLOWED_SETTING_KEYS.has(key)) throw new HttpError(400, "Setting key tidak valid.");
  const actor = await resolveActor(actorUsername, body?.by);
  const allowedRoles = key === "notif_prefs"
    ? ["utama", "produksi", "kasir"]
    : key === "peramalan_cfg"
      ? ["utama", "produksi"]
      : ["utama"];
  if (!allowedRoles.includes(actor?.role)) {
    throw new HttpError(403, "Peran akun tidak diizinkan mengubah pengaturan ini.");
  }
  await upsertSetting(key, body?.value ?? null, actor?.id ?? null);
  return ok({ ok: true, key });
}

async function createProductRoute({ body, actorUsername }) {
  const p = body || {};
  if (!p.id || !p.name) throw new HttpError(400, "Data produk tidak lengkap.");
  const actor = await resolveActor(actorUsername, p.by);

  const price = Number(p.price) || 0;
  const hpp = Number(p.hpp) || 0;
  const sb = getSupabase();
  const { error } = await sb.from("produk").insert({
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
    created_by_user_id: actor?.id ?? null,
    updated_by_user_id: actor?.id ?? null,
  });
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Produk dengan ID tersebut sudah ada.");
    throw error;
  }
  try {
    await replaceProductBom(p.id, p.bom || {});
  } catch (bomError) {
    await sb.from("produk").delete().eq("id", p.id);
    throw bomError;
  }
  return ok({ ok: true, product: p }, 201);
}

async function updateProductRoute({ params, body, actorUsername }) {
  const id = params[0];
  const patch = body || {};
  const cur = await selectOne("produk", "*", "id", id);
  if (!cur) throw new HttpError(404, "Produk tidak ditemukan.");
  const actor = await resolveActor(actorUsername, patch.by);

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
      updated_by_user_id: actor?.id ?? cur.updated_by_user_id ?? null,
    })
    .eq("id", id);
  if (error) throw error;
  if (patch.bom !== undefined) await replaceProductBom(id, bom);
  return ok({ ok: true });
}

async function createMaterialRoute({ body, actorUsername }) {
  const { material, initialLog } = body || {};
  if (!material?.id || !material?.name) throw new HttpError(400, "Data bahan tidak lengkap.");
  const actor = await resolveActor(actorUsername, material.by);

  const { error } = await getSupabase().from("bahan_baku").insert({
    id: material.id,
    name: material.name,
    unit: material.unit || "kg",
    category: material.category || "utama",
    stock: Number(material.stock) || 0,
    price: Number(material.price) || 0,
    min_stock: Number(material.minStock) || 0,
    shelf_days: Number(material.shelfDays) || 90,
    sort_order: Number(material.sortOrder) || 99,
    created_by_user_id: actor?.id ?? null,
    updated_by_user_id: actor?.id ?? null,
  });
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Bahan dengan ID tersebut sudah ada.");
    throw error;
  }
  if (initialLog) await insertStockLogs([{ ...initialLog, createdByUserId: actor?.id ?? null }], { reverse: false });
  return ok({ ok: true }, 201);
}

async function updateMaterialRoute({ params, body, actorUsername }) {
  const id = params[0];
  const patch = body || {};
  const cur = await selectOne("bahan_baku", "*", "id", id);
  if (!cur) throw new HttpError(404, "Bahan tidak ditemukan.");
  const actor = await resolveActor(actorUsername, patch.by);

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
      updated_by_user_id: actor?.id ?? cur.updated_by_user_id ?? null,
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

async function createStockLogRoute({ body, actorUsername }) {
  const { log, newStock } = body || {};
  if (!log?.id || !log?.materialId) throw new HttpError(400, "Data mutasi stok tidak lengkap.");
  const actor = await resolveActor(actorUsername, log.by);
  const type = String(log.type || "");
  const allowedRoles = type === "Keluar"
    ? ["utama", "produksi"]
    : ["utama"];
  if (!allowedRoles.includes(actor?.role)) {
    throw new HttpError(403, "Peran akun tidak diizinkan mencatat mutasi stok ini.");
  }

  const qty = Number(log.qty);
  if (!Number.isFinite(qty) || qty < 0 || (type !== "Penyesuaian" && qty === 0)) {
    throw new HttpError(400, "Jumlah mutasi stok tidak valid.");
  }
  const { data, error } = await getSupabase().rpc("fn_catat_mutasi_stok", {
    p_log_id: log.id,
    p_log_date: log.date || new Date().toISOString().slice(0, 10),
    p_material_id: log.materialId,
    p_type: type,
    p_qty: qty,
    p_note: log.note || "",
    p_user_id: actor.id,
    p_new_stock: type === "Penyesuaian" ? Number(newStock) : null,
  });
  if (error) throw error;
  return ok({ ok: true, newStock: Number(data) }, 201);
}

async function createOrderRoute({ body, actorUsername }) {
  const o = body || {};
  if (!o.id || !o.act) throw new HttpError(400, "Data pesanan tidak lengkap.");
  const actor = await resolveActor(actorUsername, o.by);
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
    created_by_user_id: actor?.id ?? null,
    updated_by_user_id: actor?.id ?? null,
  });
  if (error) {
    if (error.code === "23505") throw new HttpError(409, "Pesanan dengan ID tersebut sudah ada.");
    throw error;
  }
  return ok({ ok: true }, 201);
}

async function updateOrderStatusRoute({ params, body, actorUsername }) {
  const id = params[0];
  const { status, st, updatedBy } = body || {};
  const actor = await resolveActor(actorUsername, updatedBy);
  const patch = { status, st };
  if (actor) patch.updated_by_user_id = actor.id;
  const { error } = await getSupabase()
    .from("pesanan_pelanggan")
    .update(patch)
    .eq("id", id);
  if (error) throw error;
  return ok({ ok: true });
}

async function createProductionReportRoute({ body, actorUsername }) {
  const { report, batches = [], materialUpdates = [], stockLogs = [] } = body || {};
  if (!report?.id) throw new HttpError(400, "Data realisasi produksi tidak lengkap.");
  const actor = await resolveActor(actorUsername, report.by);

  if (actor?.role === "produksi") {
    await validateProductionStockUpdates(materialUpdates, stockLogs, { allowEmpty: true });
  }
  await updateMaterialStocks(materialUpdates || [], actor?.id ?? null);
  await insertProductionReportWithDetails(
    { ...report, by: actor?.name || report.by || "-" },
    actor?.id ?? null
  );
  await insertStockLogs(
    (stockLogs || []).map((log) => ({
      ...log,
      createdByUserId: actor?.id ?? null,
      reportId: report.id,
    })),
    { reverse: true }
  );
  await insertBatches(
    (batches || []).map((batch) => ({
      ...batch,
      createdByUserId: actor?.id ?? null,
      reportId: report.id,
    }))
  );
  return ok({ ok: true }, 201);
}

async function createSaleRoute({ body, actorUsername }) {
  const { sale, batchUpdates = [] } = body || {};
  if (!sale?.id) throw new HttpError(400, "Data penjualan tidak lengkap.");
  const actor = await resolveActor(actorUsername, sale.by);

  await updateBatchRemaining(batchUpdates || []);
  await insertSalesEntries([
    {
      ...sale,
      by: actor?.name || sale.by || "-",
      soldByUserId: actor?.id ?? null,
    },
  ]);
  return ok({ ok: true }, 201);
}

async function discardExpiredRoute({ body, actorUsername }) {
  const { wasteEntries = [], batchIds = [] } = body || {};
  const actor = await resolveActor(actorUsername, wasteEntries[0]?.by);
  await updateBatchRemaining((batchIds || []).map((id) => ({ id, remaining: 0 })));
  await insertRows(
    "roti_terbuang",
    (wasteEntries || []).map((w) => ({
      id: w.id,
      waste_date: w.date,
      product_id: w.productId,
      qty: Number(w.qty) || 0,
      recorded_by: actor?.name || w.by || "-",
      recorded_by_user_id: actor?.id ?? null,
      batch_id: w.batchId || null,
    }))
  );
  return ok({ ok: true }, 201);
}

async function createTransactionRoute({ body, actorUsername }) {
  const { trx, salesEntries = [], batchUpdates = [] } = body || {};
  if (!trx?.id) throw new HttpError(400, "Data transaksi kasir tidak lengkap.");
  const actor = await resolveActor(actorUsername, trx.by);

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
    cashier_by: actor?.name || trx.by || "-",
    cashier_user_id: actor?.id ?? null,
    no_stock: Boolean(trx.noStock),
  });
  if (error) throw error;
  await replaceTransactionItems(trx);
  await insertSalesEntries(
    (salesEntries || []).map((sale) => ({
      ...sale,
      soldByUserId: actor?.id ?? null,
      trxId: sale.trxId ?? trx.id,
    }))
  );
  return ok({ ok: true }, 201);
}

async function startRunRoute({ body, actorUsername }) {
  const { run, materialUpdates = [], stockLogs = [] } = body || {};
  if (!run?.id) throw new HttpError(400, "Data batch produksi tidak lengkap.");
  const actor = await resolveActor(actorUsername, run.by);

  if (actor?.role === "produksi") {
    await validateProductionStockUpdates(materialUpdates, stockLogs);
  }
  await updateMaterialStocks(materialUpdates || [], actor?.id ?? null);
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
    started_by: actor?.name || run.by || "-",
    started_by_user_id: actor?.id ?? null,
    updated_by_user_id: actor?.id ?? null,
    stages_json: run.stages || [],
  });
  if (error) throw error;
  await syncRunStages(run.id, run.stages || [], actor?.id ?? null);
  await insertStockLogs(
    (stockLogs || []).map((log) => ({
      ...log,
      createdByUserId: actor?.id ?? null,
      runId: run.id,
    })),
    { reverse: true }
  );
  return ok({ ok: true }, 201);
}

async function updateRunRoute({ params, body, actorUsername }) {
  const id = params[0];
  const { stages, current, status, finishedAt, batch, realisasi, updatedBy } = body || {};
  const actor = await resolveActor(actorUsername, updatedBy);

  const patch = {};
  if (stages !== undefined) patch.stages_json = stages;
  if (current !== undefined) patch.current_stage = Number(current);
  if (status !== undefined && status !== null) patch.status = status;
  if (finishedAt !== undefined && finishedAt !== null) patch.finished_at = finishedAt;
  if (actor) {
    patch.updated_by_user_id = actor.id;
    if (status === "selesai" || finishedAt) patch.finished_by_user_id = actor.id;
  }

  if (Object.keys(patch).length) {
    const { error } = await getSupabase()
      .from("proses_produksi")
      .update(patch)
      .eq("id", id);
    if (error) throw error;
  }
  if (stages !== undefined) await syncRunStages(id, stages || [], actor?.id ?? null);
  if (realisasi) {
    await insertProductionReportWithDetails(
      { ...realisasi, by: actor?.name || realisasi.by || "-" },
      actor?.id ?? null
    );
  }
  if (batch) {
    await insertBatches([
      {
        ...batch,
        createdByUserId: actor?.id ?? null,
        runId: id,
        reportId: realisasi?.id ?? null,
      },
    ]);
  }
  return ok({ ok: true });
}

async function createPurchaseRequestRoute({ body, actorUsername }) {
  const r = body || {};
  if (!r.id) throw new HttpError(400, "Data pengajuan tidak lengkap.");
  const actor = await resolveActor(actorUsername, r.by);
  const decider = r.decidedBy ? await resolveActor(null, r.decidedBy) : null;
  const { error } = await getSupabase().from("pengajuan_bahan").insert({
    id: r.id,
    req_date: r.date,
    requested_by: actor?.name || r.by || "-",
    requested_by_user_id: actor?.id ?? null,
    material_id: r.materialId,
    qty: Number(r.qty) || 0,
    reason: r.reason || "-",
    status: r.status || "Menunggu",
    decided_by: decider?.name || r.decidedBy || null,
    decided_by_user_id: decider?.id ?? null,
    decided_at: r.decidedBy ? new Date().toISOString() : null,
  });
  if (error) throw error;
  return ok({ ok: true }, 201);
}

async function decidePurchaseRequestRoute({ params, body, actorUsername }) {
  const id = params[0];
  const { status, decidedBy } = body || {};
  const actor = await resolveActor(actorUsername, decidedBy);
  const { error } = await getSupabase()
    .from("pengajuan_bahan")
    .update({
      status,
      decided_by: actor?.name || decidedBy || null,
      decided_by_user_id: actor?.id ?? null,
      decided_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
  return ok({ ok: true });
}

async function receivePurchaseRequestRoute({ params, body, actorUsername }) {
  const id = params[0];
  const { log } = body || {};
  const actor = await resolveActor(actorUsername, log?.by);
  if (!log?.id || !actor) throw new HttpError(400, "Data penerimaan bahan tidak lengkap.");
  const { data, error } = await getSupabase().rpc("fn_terima_pengajuan_bahan", {
    p_request_id: id,
    p_user_id: actor.id,
    p_log_id: log.id,
    p_log_date: log.date || new Date().toISOString().slice(0, 10),
    p_note: log.note || "",
  });
  if (error) throw error;
  return ok({ ok: true, newStock: Number(data) });
}

async function createDeleteRequestRoute({ body, actorUsername }) {
  const dr = body || {};
  if (!dr.id) throw new HttpError(400, "Data permintaan hapus tidak lengkap.");
  const actor = await resolveActor(actorUsername, dr.requestedBy);
  const { error } = await getSupabase().from("permintaan_hapus_data").insert({
    id: dr.id,
    target_type: dr.targetType,
    target_label: dr.targetLabel,
    target_id: dr.targetId,
    summary: dr.summary || "",
    reason: dr.reason || "",
    requested_by: dr.requestedBy || actor?.name || "-",
    requested_by_user_id: actor?.id ?? null,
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
      requestedByUserId: dr.requested_by_user_id,
      requestedRole: dr.requested_role,
      deletedBy: actor.name,
      deletedByUserId: actor.id,
      deletedAt: decidedAt,
    });
    if (!archive) throw new HttpError(404, "Item yang diajukan tidak ditemukan.");
  }

  const { error: updateError } = await sb
    .from("permintaan_hapus_data")
    .update({
      status: approve ? "Disetujui" : "Ditolak",
      decided_by: actor.name,
      decided_by_user_id: actor.id,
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
  const requestedUser = requestedBy
    ? await resolveActor(null, requestedBy)
    : null;
  const archivedRecord = await archiveAndDelete({
    archiveId,
    targetType,
    targetLabel,
    summary,
    reason,
    targetId,
    requestedBy,
    requestedByUserId: requestedUser?.id ?? actor.id,
    requestedRole,
    deletedBy: actor.name,
    deletedByUserId: actor.id,
    deletedAt: decided,
  });
  if (!archivedRecord) throw new HttpError(404, "Item yang akan dihapus tidak ditemukan.");

  const { error } = await getSupabase()
    .from("permintaan_hapus_data")
    .update({
      status: "Disetujui",
      decided_by: actor.name,
      decided_by_user_id: actor.id,
      decided_at: decided,
    })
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

  const row = parseJson(archive.data_json, {});
  if (archive.target_type === "realisasi") {
    const productIds = await getOrderedProductIds();
    const quantities = parseJson(row.quantities_json, {});
    const detailRows = productionDetailRows({ id: archive.target_id, ...quantities }, productIds);
    await replaceReportDetails(archive.target_id, detailRows);
  } else if (archive.target_type === "run") {
    const stages = parseJson(row.stages_json, []);
    await syncRunStages(archive.target_id, stages, row.started_by_user_id ?? actor.id);
  }

  const decidedAt = restoredAt || new Date().toISOString();
  const { error: archiveUpdateError } = await sb
    .from("arsip_hapus_data")
    .update({
      restored_by: actor.name,
      restored_by_user_id: actor.id,
      restored_at: decidedAt,
    })
    .eq("id", id);
  if (archiveUpdateError) throw archiveUpdateError;

  if (archive.request_id) {
    const { error: requestUpdateError } = await sb
      .from("permintaan_hapus_data")
      .update({
        status: "Dipulihkan",
        restored_by: actor.name,
        restored_by_user_id: actor.id,
        restored_at: decidedAt,
      })
      .eq("id", archive.request_id)
      .eq("status", "Disetujui");
    if (requestUpdateError) throw requestUpdateError;
  }
  return ok({ ok: true });
}

async function verifyAdminRoute({ body }) {
  const { adminUsername, adminPassword } = body || {};
  const actor = await verifyAdminActor(adminUsername, adminPassword);
  if (!actor) throw new HttpError(403, "Kata sandi Admin Utama salah.");
  return ok({ ok: true, user: { username: actor.username, name: actor.name } });
}

async function createAuditLogRoute({ body, actorUsername }) {
  const a = body || {};
  if (!a.id) throw new HttpError(400, "Data audit log tidak lengkap.");
  const actor = await resolveActor(actorUsername, a.user);
  if (!actor) throw new HttpError(401, "Sesi pengguna tidak valid.");
  const roleLabels = {
    utama: "Admin Utama",
    produksi: "Admin Produksi",
    kasir: "Kasir",
  };
  const { error } = await getSupabase().from("log_aktivitas").insert({
    id: a.id,
    ts: a.ts,
    user_name: actor.name,
    user_id: actor.id,
    role_label: roleLabels[actor.role] || actor.role,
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

async function bootstrapRoute({ actorRole, actorUsername }) {
  const data = await fetchBootstrapState();
  if (actorRole === "utama") return ok(data);

  const operationalParams = { ...(data.params || {}) };
  delete operationalParams.modal;
  delete operationalParams.modalBulanan;
  delete operationalParams.biayaSetup;
  const safeState = {
    ...data,
    params: actorRole === "kasir" ? {} : operationalParams,
    products: data.products.map((product) => ({
      ...product,
      price: actorRole === "produksi" ? 0 : product.price,
      hpp: 0,
      margin: 0,
      ...(actorRole === "kasir"
        ? { oven: 0, mixer: 0, sdm: 0, bom: {} }
        : {}),
    })),
    materials: data.materials.map((material) => ({ ...material, price: 0 })),
    users: data.users.filter((user) => user.username === actorUsername),
    audit: [],
    deleteRequests: [],
    deletedRecords: [],
  };

  if (actorRole === "kasir") {
    safeState.approved = null;
    safeState.realisasi = [];
    safeState.requests = [];
    safeState.logs = [];
    safeState.runs = [];
    safeState.frekuensiOvr = {};
    safeState.peramalanCfg = null;
  } else if (actorRole === "produksi") {
    const snapshot = data.approved?.snapshot;
    safeState.approved = data.approved && snapshot
      ? {
          status: data.approved.status,
          approvedAt: data.approved.approvedAt,
          approvedBy: data.approved.approvedBy,
          snapshot: {
            days: (snapshot.days || []).map(({ week, day, group, items }) => ({
              week,
              day,
              group,
              items,
            })),
            cycle: snapshot.cycle,
            monthly: Object.fromEntries(
              Object.entries(snapshot.monthly || {}).filter(([key]) => key === "units" || /^x\d+$/.test(key))
            ),
          },
        }
      : null;
    safeState.sales = [];
    safeState.waste = [];
    safeState.trx = [];
  }

  return ok(safeState);
}

/* -------------------------------------------------------------------------- */
/* Router                                                                     */
/* -------------------------------------------------------------------------- */

const routes = [
  { method: "GET", pattern: /^\/health$/, public: true, handler: healthRoute },
  { method: "GET", pattern: /^\/bootstrap$/, handler: bootstrapRoute },
  { method: "POST", pattern: /^\/auth\/login$/, public: true, handler: loginRoute },
  { method: "POST", pattern: /^\/auth\/verify-admin$/, roles: ["utama"], handler: verifyAdminRoute },
  { method: "POST", pattern: /^\/users$/, roles: ["utama"], handler: createUserRoute },
  { method: "DELETE", pattern: /^\/users\/([^/]+)$/, roles: ["utama"], handler: deleteUserRoute },
  { method: "PUT", pattern: /^\/settings\/([^/]+)$/, handler: saveSettingRoute },
  { method: "POST", pattern: /^\/products$/, roles: ["utama"], handler: createProductRoute },
  { method: "PATCH", pattern: /^\/products\/([^/]+)$/, roles: ["utama"], handler: updateProductRoute },
  { method: "POST", pattern: /^\/materials$/, roles: ["utama"], handler: createMaterialRoute },
  { method: "PATCH", pattern: /^\/materials\/([^/]+)$/, roles: ["utama"], handler: updateMaterialRoute },
  { method: "DELETE", pattern: /^\/materials\/([^/]+)$/, roles: ["utama"], handler: deleteMaterialRoute },
  { method: "POST", pattern: /^\/stock-logs$/, handler: createStockLogRoute },
  { method: "POST", pattern: /^\/orders$/, handler: createOrderRoute },
  { method: "PATCH", pattern: /^\/orders\/([^/]+)$/, handler: updateOrderStatusRoute },
  { method: "POST", pattern: /^\/production-reports$/, roles: ["utama", "produksi"], handler: createProductionReportRoute },
  { method: "POST", pattern: /^\/sales$/, handler: createSaleRoute },
  { method: "POST", pattern: /^\/waste\/discard-expired$/, handler: discardExpiredRoute },
  { method: "POST", pattern: /^\/transactions$/, roles: ["kasir"], handler: createTransactionRoute },
  { method: "POST", pattern: /^\/production-runs$/, roles: ["utama", "produksi"], handler: startRunRoute },
  { method: "PATCH", pattern: /^\/production-runs\/([^/]+)$/, roles: ["utama", "produksi"], handler: updateRunRoute },
  { method: "POST", pattern: /^\/purchase-requests$/, roles: ["utama", "produksi"], handler: createPurchaseRequestRoute },
  { method: "PATCH", pattern: /^\/purchase-requests\/([^/]+)\/decide$/, roles: ["utama"], handler: decidePurchaseRequestRoute },
  { method: "POST", pattern: /^\/purchase-requests\/([^/]+)\/receive$/, roles: ["utama", "produksi"], handler: receivePurchaseRequestRoute },
  { method: "POST", pattern: /^\/delete-requests$/, handler: createDeleteRequestRoute },
  { method: "PATCH", pattern: /^\/delete-requests\/([^/]+)\/validate$/, roles: ["utama"], handler: validateDeleteRequestRoute },
  { method: "DELETE", pattern: /^\/records\/([^/]+)\/([^/]+)$/, roles: ["utama"], handler: hardDeleteRecordRoute },
  { method: "PATCH", pattern: /^\/delete-archive\/([^/]+)\/restore$/, roles: ["utama"], handler: restoreDeletedRecordRoute },
  { method: "POST", pattern: /^\/audit-logs$/, handler: createAuditLogRoute },
  { method: "POST", pattern: /^\/reset$/, roles: ["utama"], handler: resetRoute },
];

function readRequestHeader(headers, name) {
  if (headers && typeof headers.get === "function") return headers.get(name);
  const lowerName = name.toLowerCase();
  return headers?.[lowerName] || headers?.[name] || null;
}

async function authenticateRequest(headers) {
  const authorization = readRequestHeader(headers, "authorization") || "";
  const match = String(authorization).match(/^Bearer\s+(.+)$/i);
  const secret =
    process.env.API_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY;
  const username = match && secret ? readSessionUsername(match[1], secret) : null;
  if (!username) throw new HttpError(401, "Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.");

  const user = await selectOne("pengguna", "id, username, name, role", "username", username);
  if (!user) throw new HttpError(401, "Akun sesi tidak lagi tersedia. Silakan masuk kembali.");
  return user;
}

export async function handleApiRequest({ method = "GET", pathname = "/", body, headers } = {}) {
  const routePath = normalizePath(pathname);
  const httpMethod = String(method).toUpperCase();
  try {
    const parsedBody = normalizeBody(body);
    const route = routes.find((candidate) => {
      return candidate.method === httpMethod && routePath.match(candidate.pattern);
    });
    if (!route) return ok({ error: "Endpoint tidak ditemukan." }, 404);

    const match = routePath.match(route.pattern);
    let params;
    try {
      params = match.slice(1).map((part) => decodeURIComponent(part));
    } catch {
      throw new HttpError(400, "Parameter URL tidak valid.");
    }

    const actor = route.public ? null : await authenticateRequest(headers);
    if (route.roles && !route.roles.includes(actor.role)) {
      throw new HttpError(403, "Peran akun tidak diizinkan melakukan tindakan ini.");
    }
    return await route.handler({
      params,
      body: parsedBody,
      method: httpMethod,
      pathname: routePath,
      actorUsername: actor?.username || "",
      actorRole: actor?.role || "",
    });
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
    if (code === "P0001") {
      return ok({ error: error.message || "Status data tidak mengizinkan tindakan ini." }, 409);
    }
    if (code === "P0002") {
      return ok({ error: error.message || "Data tidak ditemukan." }, 404);
    }
    console.error("[API ERROR]", httpMethod, routePath, error && error.message ? error.message : error);
    return ok({ error: (error && error.message) || "Terjadi kesalahan pada server." }, 500);
  }
}
