import { Router } from "express";
import { getPool, withTransaction } from "../db.js";
import { insertSalesEntries, updateBatchRemaining } from "../helpers.js";

const router = Router();

router.post("/orders", async (req, res) => {
  const o = req.body || {};
  if (!o.id || !o.act) return res.status(400).json({ error: "Data pesanan tidak lengkap." });

  await getPool().query(
    `INSERT INTO pesanan_pelanggan
     (id, act, product_id, emoji, tint, sub, deadline, qty, status, st, note, payment_method, recording_method)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      o.id,
      o.act,
      o.productId || null,
      o.emoji || "",
      o.tint || "#FDE8E8",
      o.sub || "Produksi Rutin",
      o.deadline || "Segera",
      Number(o.qty) || 0,
      o.status || "Menunggu",
      o.st || "wait",
      o.note || "",
      o.paymentMethod || "Tunai",
      o.recordingMethod || "Manual",
    ]
  );
  res.status(201).json({ ok: true });
});

router.patch("/orders/:id", async (req, res) => {
  const { id } = req.params;
  const { status, st } = req.body || {};
  await getPool().query("UPDATE pesanan_pelanggan SET status = ?, st = ? WHERE id = ?", [status, st, id]);
  res.json({ ok: true });
});

router.post("/sales", async (req, res) => {
  const { sale, batchUpdates = [] } = req.body || {};
  if (!sale?.id) return res.status(400).json({ error: "Data penjualan tidak lengkap." });

  await withTransaction(async (conn) => {
    await updateBatchRemaining(conn, batchUpdates);
    await insertSalesEntries(conn, [sale]);
  });
  res.status(201).json({ ok: true });
});

router.post("/waste/discard-expired", async (req, res) => {
  const { wasteEntries = [], batchIds = [] } = req.body || {};
  await withTransaction(async (conn) => {
    await updateBatchRemaining(conn, batchIds.map((id) => ({ id, remaining: 0 })));
    for (const w of wasteEntries) {
      await conn.query(
        "INSERT INTO roti_terbuang (id, waste_date, product_id, qty, recorded_by) VALUES (?, ?, ?, ?, ?)",
        [w.id, w.date, w.productId, Number(w.qty) || 0, w.by || "-"]
      );
    }
  });
  res.status(201).json({ ok: true });
});

router.post("/transactions", async (req, res) => {
  const { trx, salesEntries = [], batchUpdates = [] } = req.body || {};
  if (!trx?.id) return res.status(400).json({ error: "Data transaksi kasir tidak lengkap." });

  await withTransaction(async (conn) => {
    await updateBatchRemaining(conn, batchUpdates);
    await conn.query(
      `INSERT INTO transaksi_kasir
       (id, trx_date, ts, items_json, total, method, paid, change_amount, ref, cashier_by, no_stock)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        trx.id,
        trx.date,
        trx.ts,
        JSON.stringify(trx.items || []),
        Number(trx.total) || 0,
        trx.method || "Tunai",
        Number(trx.paid) || 0,
        Number(trx.change) || 0,
        trx.ref || "",
        trx.by || "-",
        trx.noStock ? 1 : 0,
      ]
    );
    await insertSalesEntries(conn, salesEntries, trx.id);
  });
  res.status(201).json({ ok: true });
});

export default router;
