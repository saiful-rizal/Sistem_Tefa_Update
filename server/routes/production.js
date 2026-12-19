import { Router } from "express";
import { withTransaction } from "../db.js";
import {
  insertBatches,
  insertProductionReport,
  insertStockLogs,
  updateMaterialStocks,
} from "../helpers.js";

const router = Router();

router.post("/production-reports", async (req, res) => {
  const { report, batches = [], materialUpdates = [], stockLogs = [] } = req.body || {};
  if (!report?.id) return res.status(400).json({ error: "Data realisasi produksi tidak lengkap." });

  await withTransaction(async (conn) => {
    await updateMaterialStocks(conn, materialUpdates);
    await insertStockLogs(conn, stockLogs);
    await insertProductionReport(conn, report);
    await insertBatches(conn, batches);
  });
  res.status(201).json({ ok: true });
});

router.post("/production-runs", async (req, res) => {
  const { run, materialUpdates = [], stockLogs = [] } = req.body || {};
  if (!run?.id) return res.status(400).json({ error: "Data batch produksi tidak lengkap." });

  await withTransaction(async (conn) => {
    await updateMaterialStocks(conn, materialUpdates);
    await insertStockLogs(conn, stockLogs);
    await conn.query(
      `INSERT INTO proses_produksi
       (id, run_date, product_id, product_name, kg, units, started_at, finished_at, current_stage, status, started_by, stages_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        run.id,
        run.date,
        run.productId,
        run.productName,
        Number(run.kg) || 0,
        Number(run.units) || 0,
        run.startedAt,
        run.finishedAt || null,
        Number(run.current) || 0,
        run.status || "jalan",
        run.by || "-",
        JSON.stringify(run.stages || []),
      ]
    );
  });
  res.status(201).json({ ok: true });
});

router.patch("/production-runs/:id", async (req, res) => {
  const { id } = req.params;
  const { stages, current, status, finishedAt, batch, realisasi } = req.body || {};

  await withTransaction(async (conn) => {
    await conn.query(
      `UPDATE proses_produksi
       SET stages_json = COALESCE(?, stages_json),
           current_stage = COALESCE(?, current_stage),
           status = COALESCE(?, status),
           finished_at = COALESCE(?, finished_at)
       WHERE id = ?`,
      [
        stages !== undefined ? JSON.stringify(stages) : null,
        current !== undefined ? Number(current) : null,
        status ?? null,
        finishedAt ?? null,
        id,
      ]
    );
    if (batch) await insertBatches(conn, [batch]);
    if (realisasi) await insertProductionReport(conn, realisasi);
  });
  res.json({ ok: true });
});

export default router;
