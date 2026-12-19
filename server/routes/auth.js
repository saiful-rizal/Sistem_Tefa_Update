import { Router } from "express";
import { getPool, withTransaction } from "../db.js";
import { DELETE_TARGET_TABLES } from "../helpers.js";
import { verifyPassword } from "../seed.js";

const router = Router();

router.post("/auth/login", async (req, res) => {
  const { username, password, demoMode } = req.body || {};
  if (!username) return res.status(400).json({ error: "Username wajib diisi." });

  const [rows] = await getPool().query(
    "SELECT id, username, password_hash, role, name FROM pengguna WHERE username = ? LIMIT 1",
    [String(username).trim()]
  );
  const user = rows[0];
  if (!user) return res.status(401).json({ error: "Akun tidak ditemukan." });
  if (!demoMode && !verifyPassword(String(password || ""), user.password_hash)) {
    return res.status(401).json({ error: "Nama pengguna atau kata sandi salah." });
  }

  res.json({ user: { username: user.username, role: user.role, name: user.name } });
});

router.post("/audit-logs", async (req, res) => {
  const a = req.body || {};
  if (!a.id) return res.status(400).json({ error: "Data audit log tidak lengkap." });

  await getPool().query(
    "INSERT INTO log_aktivitas (id, ts, user_name, role_label, action, detail, denied) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [a.id, a.ts, a.user || "-", a.role || "-", a.action, a.detail || "", a.denied ? 1 : 0]
  );
  res.status(201).json({ ok: true });
});

router.post("/delete-requests", async (req, res) => {
  const dr = req.body || {};
  if (!dr.id) return res.status(400).json({ error: "Data permintaan hapus tidak lengkap." });

  await getPool().query(
    `INSERT INTO permintaan_hapus_data
     (id, target_type, target_label, target_id, summary, reason, requested_by, requested_role, requested_at, status, decided_by, decided_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      dr.id,
      dr.targetType,
      dr.targetLabel,
      dr.targetId,
      dr.summary || "",
      dr.reason || "",
      dr.requestedBy,
      dr.requestedRole,
      dr.requestedAt,
      dr.status || "Menunggu",
      dr.decidedBy || null,
      dr.decidedAt || null,
    ]
  );
  res.status(201).json({ ok: true });
});

router.patch("/delete-requests/:id/validate", async (req, res) => {
  const { id } = req.params;
  const { approve, decidedBy, decidedAt } = req.body || {};

  await withTransaction(async (conn) => {
    const [rows] = await conn.query("SELECT * FROM permintaan_hapus_data WHERE id = ? LIMIT 1", [id]);
    if (!rows.length) return;
    const dr = rows[0];
    if (approve && DELETE_TARGET_TABLES[dr.target_type]) {
      await conn.query(`DELETE FROM ${DELETE_TARGET_TABLES[dr.target_type]} WHERE id = ?`, [dr.target_id]);
    }
    await conn.query(
      "UPDATE permintaan_hapus_data SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?",
      [approve ? "Disetujui" : "Ditolak", decidedBy || null, decidedAt || new Date().toISOString(), id]
    );
  });
  res.json({ ok: true });
});

router.delete("/records/:targetType/:targetId", async (req, res) => {
  const { targetType, targetId } = req.params;
  const { decidedBy, decidedAt } = req.body || {};
  const table = DELETE_TARGET_TABLES[targetType];
  if (!table) return res.status(400).json({ error: "Tipe target hapus tidak valid." });

  await withTransaction(async (conn) => {
    await conn.query(`DELETE FROM ${table} WHERE id = ?`, [targetId]);
    await conn.query(
      `UPDATE permintaan_hapus_data
       SET status = 'Disetujui', decided_by = ?, decided_at = ?
       WHERE target_type = ? AND target_id = ? AND status = 'Menunggu'`,
      [decidedBy || null, decidedAt || new Date().toISOString(), targetType, targetId]
    );
  });
  res.json({ ok: true });
});

export default router;
