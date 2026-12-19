import { Router } from "express";
import { getPool, withTransaction } from "../db.js";
import { insertStockLogs, updateMaterialStocks } from "../helpers.js";

const router = Router();

router.post("/stock-logs", async (req, res) => {
  const { log, newStock } = req.body || {};
  if (!log?.id || !log?.materialId) {
    return res.status(400).json({ error: "Data mutasi stok tidak lengkap." });
  }
  await withTransaction(async (conn) => {
    await updateMaterialStocks(conn, [{ id: log.materialId, stock: newStock }]);
    await insertStockLogs(conn, [log], { reverse: false });
  });
  res.status(201).json({ ok: true });
});

router.post("/purchase-requests", async (req, res) => {
  const r = req.body || {};
  if (!r.id) return res.status(400).json({ error: "Data pengajuan tidak lengkap." });

  await getPool().query(
    `INSERT INTO purchase_requests (id, req_date, requested_by, material_id, qty, reason, status, decided_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [r.id, r.date, r.by || "-", r.materialId, Number(r.qty) || 0, r.reason || "-", r.status || "Menunggu", r.decidedBy || null]
  );
  res.status(201).json({ ok: true });
});

router.patch("/purchase-requests/:id/decide", async (req, res) => {
  const { id } = req.params;
  const { status, decidedBy } = req.body || {};
  await getPool().query(
    "UPDATE purchase_requests SET status = ?, decided_by = ? WHERE id = ?",
    [status, decidedBy || null, id]
  );
  res.json({ ok: true });
});

router.post("/purchase-requests/:id/receive", async (req, res) => {
  const { id } = req.params;
  const { materialId, newStock, log } = req.body || {};
  await withTransaction(async (conn) => {
    await conn.query("UPDATE purchase_requests SET status = 'Diterima' WHERE id = ?", [id]);
    await updateMaterialStocks(conn, [{ id: materialId, stock: newStock }]);
    if (log) await insertStockLogs(conn, [log], { reverse: false });
  });
  res.json({ ok: true });
});

export default router;
