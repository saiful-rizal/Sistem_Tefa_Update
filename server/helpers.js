export const ALLOWED_SETTING_KEYS = new Set([
  "params",
  "approved_plan",
  "notif_prefs",
  "frekuensi_ovr",
  "peramalan_cfg",
]);

export const DELETE_TARGET_TABLES = {
  order: "orders",
  realisasi: "production_reports",
  run: "production_runs",
  log: "stock_logs",
  request: "purchase_requests",
};

export async function upsertSetting(conn, key, value) {
  await conn.query(
    `INSERT INTO app_settings (setting_key, value_json)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)`,
    [key, JSON.stringify(value)]
  );
}

export async function updateMaterialStocks(conn, updates = []) {
  for (const u of updates) {
    await conn.query("UPDATE materials SET stock = ? WHERE id = ?", [Number(u.stock) || 0, u.id]);
  }
}

export async function insertStockLogs(conn, logs = [], { reverse = true } = {}) {
  const ordered = reverse ? [...logs].reverse() : logs;
  for (const log of ordered) {
    await conn.query(
      `INSERT INTO stock_logs (id, log_date, material_id, type, qty, note)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [log.id, log.date, log.materialId, log.type, Number(log.qty) || 0, log.note || ""]
    );
  }
}

export async function insertBatches(conn, batches = []) {
  for (const b of batches) {
    await conn.query(
      `INSERT INTO production_batches (id, product_id, batch_date, qty, remaining)
       VALUES (?, ?, ?, ?, ?)`,
      [b.id, b.productId, b.date, Number(b.qty) || 0, Number(b.remaining) || 0]
    );
  }
}

export async function updateBatchRemaining(conn, updates = []) {
  for (const bu of updates) {
    await conn.query("UPDATE production_batches SET remaining = ? WHERE id = ?", [
      Number(bu.remaining) || 0,
      bu.id,
    ]);
  }
}

export async function insertProductionReport(conn, rpt) {
  const quantities = {};
  for (const [k, v] of Object.entries(rpt)) {
    if (/^x\d+$/.test(k)) quantities[k] = Number(v) || 0;
  }
  await conn.query(
    `INSERT INTO production_reports
     (id, report_date, day_name, quantities_json, reject_qty, note, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      rpt.id,
      rpt.date,
      rpt.day || "",
      JSON.stringify(quantities),
      Number(rpt.reject) || 0,
      rpt.note || "",
      rpt.by || "-",
    ]
  );
}

export async function insertSalesEntries(conn, sales = [], defaultTrxId = null) {
  for (const s of [...sales].reverse()) {
    await conn.query(
      `INSERT INTO sales (id, sale_date, product_id, qty, sold_by, trx_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [s.id, s.date, s.productId, Number(s.qty) || 0, s.by || "-", s.trxId ?? defaultTrxId]
    );
  }
}
