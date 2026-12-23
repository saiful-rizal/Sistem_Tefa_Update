import { getSupabase } from "./supabase.js";

export function parseJson(value, fallback) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export async function insertRows(table, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const sb = getSupabase();
  const chunkSize = 250;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await sb.from(table).insert(chunk);
    if (error) throw error;
  }
}

export function stockLogRow(log) {
  return {
    id: log.id,
    log_date: log.date,
    material_id: log.materialId,
    type: log.type,
    qty: Number(log.qty) || 0,
    note: log.note || "",
  };
}

export async function insertStockLogs(logs = [], { reverse = true } = {}) {
  const ordered = reverse ? [...logs].reverse() : logs;
  await insertRows("riwayat_stok_bahan", ordered.map(stockLogRow));
}

export function batchRow(b) {
  return {
    id: b.id,
    product_id: b.productId,
    batch_date: b.date,
    qty: Number(b.qty) || 0,
    remaining: Number(b.remaining) || 0,
  };
}

export async function insertBatches(batches = []) {
  await insertRows("batch_produk_jadi", batches.map(batchRow));
}

export function productionReportRow(rpt) {
  const quantities = {};
  for (const [key, value] of Object.entries(rpt || {})) {
    if (/^x\d+$/.test(key)) quantities[key] = Number(value) || 0;
  }
  return {
    id: rpt.id,
    report_date: rpt.date,
    day_name: rpt.day || "",
    quantities_json: quantities,
    reject_qty: Number(rpt.reject) || 0,
    note: rpt.note || "",
    created_by: rpt.by || "-",
  };
}

export async function insertProductionReport(rpt) {
  await insertRows("laporan_produksi", [productionReportRow(rpt)]);
}

export function salesRow(sale, defaultTrxId = null) {
  return {
    id: sale.id,
    sale_date: sale.date,
    product_id: sale.productId,
    qty: Number(sale.qty) || 0,
    sold_by: sale.by || "-",
    trx_id: sale.trxId ?? defaultTrxId ?? null,
  };
}

export async function insertSalesEntries(sales = [], defaultTrxId = null) {
  const ordered = [...sales].reverse();
  await insertRows(
    "penjualan",
    ordered.map((sale) => salesRow(sale, defaultTrxId))
  );
}

export async function updateMaterialStocks(updates = []) {
  if (!Array.isArray(updates) || updates.length === 0) return;
  const sb = getSupabase();
  for (const u of updates) {
    if (!u || !u.id) continue;
    const { error } = await sb
      .from("bahan_baku")
      .update({ stock: Number(u.stock) || 0 })
      .eq("id", u.id);
    if (error) throw error;
  }
}

export async function updateBatchRemaining(updates = []) {
  if (!Array.isArray(updates) || updates.length === 0) return;
  const sb = getSupabase();
  for (const u of updates) {
    if (!u || !u.id) continue;
    const { error } = await sb
      .from("batch_produk_jadi")
      .update({ remaining: Number(u.remaining) || 0 })
      .eq("id", u.id);
    if (error) throw error;
  }
}

export async function upsertSetting(key, value) {
  const { error } = await getSupabase()
    .from("pengaturan_aplikasi")
    .upsert(
      { setting_key: key, value_json: value, updated_at: new Date().toISOString() },
      { onConflict: "setting_key" }
    );
  if (error) throw error;
}
