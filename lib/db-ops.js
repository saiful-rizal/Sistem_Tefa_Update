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
    created_by_user_id: log.createdByUserId ?? null,
    request_id: log.requestId ?? null,
    run_id: log.runId ?? null,
    report_id: log.reportId ?? null,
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
    created_by_user_id: b.createdByUserId ?? null,
    report_id: b.reportId ?? null,
    run_id: b.runId ?? null,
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
    created_by_user_id: rpt.createdByUserId ?? null,
  };
}

export function productionDetailRows(report, productIds = []) {
  const rows = [];
  productIds.forEach((productId, index) => {
    const qty = Number(report[`x${index + 1}`]) || 0;
    if (qty > 0) {
      rows.push({
        report_id: report.id,
        product_id: productId,
        qty,
      });
    }
  });
  return rows;
}

export async function insertProductionReport(rpt, detailRows = []) {
  await insertRows("laporan_produksi", [productionReportRow(rpt)]);
  await insertRows("laporan_produksi_detail", detailRows);
}

export async function replaceReportDetails(reportId, detailRows = []) {
  const sb = getSupabase();
  const { error: deleteError } = await sb
    .from("laporan_produksi_detail")
    .delete()
    .eq("report_id", reportId);
  if (deleteError) throw deleteError;
  await insertRows("laporan_produksi_detail", detailRows);
}

export async function getOrderedProductIds() {
  const { data, error } = await getSupabase()
    .from("produk")
    .select("id")
    .order("sort_order", { ascending: true })
    .order("seq", { ascending: true });
  if (error) throw error;
  return (data || []).map((row) => row.id);
}

export async function replaceProductBom(productId, bom) {
  const sb = getSupabase();
  const entries = Object.entries(bom || {})
    .map(([materialId, qty]) => ({ materialId, qty: Number(qty) || 0 }))
    .filter((entry) => entry.qty > 0);
  const { error: deleteError } = await sb
    .from("produk_bahan")
    .delete()
    .eq("product_id", productId);
  if (deleteError) throw deleteError;
  if (!entries.length) return;

  const { data: materials, error: materialError } = await sb
    .from("bahan_baku")
    .select("id")
    .in("id", entries.map((entry) => entry.materialId));
  if (materialError) throw materialError;
  const validIds = new Set((materials || []).map((row) => row.id));
  const rows = entries
    .filter((entry) => validIds.has(entry.materialId))
    .map((entry) => ({
      product_id: productId,
      material_id: entry.materialId,
      qty: entry.qty,
    }));
  await insertRows("produk_bahan", rows);
}

export function salesRow(sale, defaultTrxId = null) {
  return {
    id: sale.id,
    sale_date: sale.date,
    product_id: sale.productId,
    qty: Number(sale.qty) || 0,
    sold_by: sale.by || "-",
    sold_by_user_id: sale.soldByUserId ?? null,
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

export function transactionItemRows(trx) {
  return (trx.items || [])
    .map((item, index) => {
      const qty = Number(item.qty) || 0;
      const price = Number(item.price) || 0;
      return {
        trx_id: trx.id,
        product_id: item.productId,
        name_snapshot: item.name || "",
        qty,
        price,
        subtotal: qty * price,
        line_no: index + 1,
      };
    })
    .filter((row) => row.product_id);
}

export async function replaceTransactionItems(trx) {
  const sb = getSupabase();
  const { error: deleteError } = await sb
    .from("transaksi_kasir_item")
    .delete()
    .eq("trx_id", trx.id);
  if (deleteError) throw deleteError;
  await insertRows("transaksi_kasir_item", transactionItemRows(trx));
}

export async function syncRunStages(runId, stages = [], actorId = null) {
  const sb = getSupabase();
  const { data: existingRows, error: selectError } = await sb
    .from("proses_produksi_tahap")
    .select("stage_id, finished_at, done_by_user_id")
    .eq("run_id", runId);
  if (selectError) throw selectError;
  const existing = new Map((existingRows || []).map((row) => [row.stage_id, row]));

  const rows = (stages || []).map((stage, index) => {
    const stageId = String(stage.id ?? `P${index + 1}`);
    const prev = existing.get(stageId);
    const finishedAt = stage.doneAt || null;
    const doneBy = finishedAt
      ? prev && prev.finished_at
        ? prev.done_by_user_id
        : actorId ?? prev?.done_by_user_id ?? null
      : null;
    return {
      run_id: runId,
      stage_id: stageId,
      urutan: index + 1,
      started_at: stage.startedAt || null,
      finished_at: finishedAt,
      done_by_user_id: doneBy,
    };
  });

  const { error: deleteError } = await sb
    .from("proses_produksi_tahap")
    .delete()
    .eq("run_id", runId);
  if (deleteError) throw deleteError;
  await insertRows("proses_produksi_tahap", rows);
}

export async function updateMaterialStocks(updates = [], actorId = null) {
  if (!Array.isArray(updates) || updates.length === 0) return;
  const sb = getSupabase();
  for (const u of updates) {
    if (!u || !u.id) continue;
    const patch = { stock: Number(u.stock) || 0 };
    if (actorId) patch.updated_by_user_id = actorId;
    const { error } = await sb
      .from("bahan_baku")
      .update(patch)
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

export async function upsertSetting(key, value, actorId = null) {
  const row = {
    setting_key: key,
    value_json: value,
    updated_at: new Date().toISOString(),
  };
  if (actorId) row.updated_by_user_id = actorId;
  const { error } = await getSupabase()
    .from("pengaturan_aplikasi")
    .upsert(row, { onConflict: "setting_key" });
  if (error) throw error;
}
