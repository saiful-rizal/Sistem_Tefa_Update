export const ALLOWED_SETTING_KEYS = new Set([
  "params",
  "approved_plan",
  "notif_prefs",
  "frekuensi_ovr",
  "peramalan_cfg",
]);

export const DELETE_TARGET_TABLES = {
  order: "pesanan_pelanggan",
  realisasi: "laporan_produksi",
  run: "proses_produksi",
  log: "riwayat_stok_bahan",
  request: "pengajuan_bahan",
};

export const DELETE_TARGET_COLUMNS = {
  order: ["id", "act", "product_id", "emoji", "tint", "sub", "deadline", "qty", "status", "st", "note", "payment_method", "recording_method", "created_at"],
  realisasi: ["id", "report_date", "day_name", "quantities_json", "reject_qty", "note", "created_by", "created_at"],
  run: ["id", "run_date", "product_id", "product_name", "kg", "units", "started_at", "finished_at", "current_stage", "status", "started_by", "stages_json", "created_at"],
  log: ["id", "log_date", "material_id", "type", "qty", "note", "created_at"],
  request: ["id", "req_date", "requested_by", "material_id", "qty", "reason", "status", "decided_by", "created_at"],
};

export const DELETE_TARGET_JSON_COLUMNS = {
  realisasi: ["quantities_json"],
  run: ["stages_json"],
};

export async function upsertSetting(conn, key, value) {
  await conn.query(
    `INSERT INTO pengaturan_aplikasi (setting_key, value_json)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE value_json = VALUES(value_json)`,
    [key, JSON.stringify(value)]
  );
}

export async function updateMaterialStocks(conn, updates = []) {
  for (const u of updates) {
    await conn.query("UPDATE bahan_baku SET stock = ? WHERE id = ?", [Number(u.stock) || 0, u.id]);
  }
}

export async function insertStockLogs(conn, logs = [], { reverse = true } = {}) {
  const ordered = reverse ? [...logs].reverse() : logs;
  for (const log of ordered) {
    await conn.query(
      `INSERT INTO riwayat_stok_bahan (id, log_date, material_id, type, qty, note)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [log.id, log.date, log.materialId, log.type, Number(log.qty) || 0, log.note || ""]
    );
  }
}

export async function insertBatches(conn, batches = []) {
  for (const b of batches) {
    await conn.query(
      `INSERT INTO batch_produk_jadi (id, product_id, batch_date, qty, remaining)
       VALUES (?, ?, ?, ?, ?)`,
      [b.id, b.productId, b.date, Number(b.qty) || 0, Number(b.remaining) || 0]
    );
  }
}

export async function updateBatchRemaining(conn, updates = []) {
  for (const bu of updates) {
    await conn.query("UPDATE batch_produk_jadi SET remaining = ? WHERE id = ?", [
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
    `INSERT INTO laporan_produksi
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
      `INSERT INTO penjualan (id, sale_date, product_id, qty, sold_by, trx_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [s.id, s.date, s.productId, Number(s.qty) || 0, s.by || "-", s.trxId ?? defaultTrxId]
    );
  }
}
