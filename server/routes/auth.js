import { Router } from "express";
import crypto from "node:crypto";
import { getPool, withTransaction } from "../db.js";
import { DELETE_TARGET_COLUMNS, DELETE_TARGET_JSON_COLUMNS, DELETE_TARGET_TABLES } from "../helpers.js";
import { hashPassword, verifyPassword } from "../seed.js";

const router = Router();
const USER_ROLES = new Set(["utama", "produksi", "kasir"]);

async function verifyAdminActor(username, password) {
  if (!username || !password) return null;
  const [rows] = await getPool().query(
    "SELECT username, name, role, password_hash FROM pengguna WHERE username = ? LIMIT 1",
    [String(username).trim()]
  );
  const user = rows[0];
  if (!user || user.role !== "utama" || !verifyPassword(String(password), user.password_hash)) return null;
  return { username: user.username, name: user.name };
}

function dbSnapshot(row) {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      value instanceof Date ? value.toISOString().slice(0, 19).replace("T", " ") : value,
    ])
  );
}

async function archiveAndDelete(conn, details) {
  const table = DELETE_TARGET_TABLES[details.targetType];
  if (!table) throw new Error("Tipe target hapus tidak valid.");

  const [rows] = await conn.query(`SELECT * FROM ${table} WHERE id = ? FOR UPDATE`, [details.targetId]);
  if (!rows.length) return null;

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
    data: dbSnapshot(rows[0]),
    restoredBy: null,
    restoredAt: null,
  };

  await conn.query(
    `INSERT INTO arsip_hapus_data
     (id, request_id, target_type, target_label, target_id, summary, reason, requested_by, requested_role,
      deleted_by, deleted_at, data_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      archive.id,
      archive.requestId,
      archive.targetType,
      archive.targetLabel,
      archive.targetId,
      archive.summary,
      archive.reason,
      archive.requestedBy,
      archive.requestedRole,
      archive.deletedBy,
      archive.deletedAt,
      JSON.stringify(archive.data),
    ]
  );
  await conn.query(`DELETE FROM ${table} WHERE id = ?`, [details.targetId]);
  return archive;
}

async function restoreArchivedRecord(conn, archive) {
  const table = DELETE_TARGET_TABLES[archive.target_type];
  const columns = DELETE_TARGET_COLUMNS[archive.target_type];
  if (!table || !columns) throw new Error("Tipe arsip tidak dapat dipulihkan.");

  const row = typeof archive.data_json === "string" ? JSON.parse(archive.data_json) : archive.data_json;
  if (!row || row.id !== archive.target_id) throw new Error("Data arsip tidak valid.");
  const [existing] = await conn.query(`SELECT id FROM ${table} WHERE id = ? LIMIT 1`, [archive.target_id]);
  if (existing.length) throw new Error("Item dengan ID yang sama sudah ada. Data tidak ditimpa.");

  const restoreColumns = columns.filter((column) => column in row);
  const jsonColumns = DELETE_TARGET_JSON_COLUMNS[archive.target_type] || [];
  const values = restoreColumns.map((column) => {
    const value = row[column];
    if (jsonColumns.includes(column) && value !== null && typeof value !== "string") {
      return JSON.stringify(value);
    }
    if (column === "created_at" && typeof value === "string" && value.includes("T")) {
      return value.slice(0, 19).replace("T", " ");
    }
    return value;
  });
  await conn.query(
    `INSERT INTO ${table} (${restoreColumns.map((column) => `\`${column}\``).join(", ")})
     VALUES (${restoreColumns.map(() => "?").join(", ")})`,
    values
  );
}

router.post("/auth/login", async (req, res) => {
  const { username, password } = req.body || {};
  if (!username) return res.status(400).json({ error: "Username atau email wajib diisi." });

  const [rows] = await getPool().query(
    "SELECT id, username, email, password_hash, role, name FROM pengguna WHERE username = ? OR email = ? LIMIT 1",
    [String(username).trim(), String(username).trim().toLowerCase()]
  );
  const user = rows[0];
  if (!user) return res.status(401).json({ error: "Username/email atau kata sandi salah." });
  if (!verifyPassword(String(password || ""), user.password_hash)) {
    return res.status(401).json({ error: "Username/email atau kata sandi salah." });
  }

  res.json({ user: { username: user.username, role: user.role, name: user.name } });
});

router.post("/users", async (req, res) => {
  const { username, email, name, role, password, adminUsername, adminPassword } = req.body || {};
  if (!(await verifyAdminActor(adminUsername, adminPassword))) {
    return res.status(403).json({ error: "Konfirmasi dengan username dan kata sandi Admin Utama yang valid." });
  }
  const safeUsername = String(username || "").trim().toLowerCase();
  const safeEmail = String(email || "").trim().toLowerCase();
  const safeName = String(name || "").trim();
  if (!/^[a-z0-9._-]{3,32}$/.test(safeUsername)) {
    return res.status(400).json({ error: "Username harus 3–32 karakter: huruf kecil, angka, titik, garis bawah, atau strip." });
  }
  if (safeUsername === "admin.utama") {
    return res.status(409).json({ error: "Username admin.utama sudah dicadangkan untuk akun permanen." });
  }
  if (safeEmail.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeEmail)) {
    return res.status(400).json({ error: "Alamat email wajib valid dan maksimal 191 karakter." });
  }
  if (!safeName || safeName.length > 120 || !USER_ROLES.has(role)) {
    return res.status(400).json({ error: "Nama dan peran akun harus diisi dengan benar." });
  }
  if (typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ error: "Kata sandi harus memiliki minimal 8 karakter." });
  }

  const pool = getPool();
  const [existing] = await pool.query(
    "SELECT username, email FROM pengguna WHERE username = ? OR email = ? OR username = ? OR email = ? LIMIT 1",
    [safeUsername, safeEmail, safeEmail, safeUsername]
  );
  if (existing.length) return res.status(409).json({ error: "Username atau email sudah digunakan." });
  await pool.query(
    "INSERT INTO pengguna (username, email, password_hash, role, name) VALUES (?, ?, ?, ?, ?)",
    [safeUsername, safeEmail, hashPassword(password), role, safeName]
  );
  res.status(201).json({ user: { username: safeUsername, email: safeEmail, name: safeName, role, isPermanent: false } });
});

router.delete("/users/:username", async (req, res) => {
  const username = String(req.params.username || "").trim().toLowerCase();
  const { adminUsername, adminPassword } = req.body || {};
  if (!(await verifyAdminActor(adminUsername, adminPassword))) {
    return res.status(403).json({ error: "Konfirmasi dengan username dan kata sandi Admin Utama yang valid." });
  }
  if (username === "admin.utama") {
    return res.status(403).json({ error: "Akun Admin Utama permanen tidak dapat dihapus." });
  }

  const [result] = await getPool().query("DELETE FROM pengguna WHERE username = ?", [username]);
  if (!result.affectedRows) return res.status(404).json({ error: "Akun tidak ditemukan." });
  res.json({ ok: true });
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
  const { approve, decidedAt, adminUsername, adminPassword } = req.body || {};
  const actor = await verifyAdminActor(adminUsername, adminPassword);
  if (!actor) return res.status(403).json({ error: "Konfirmasi dengan akun dan kata sandi Admin Utama yang valid." });
  let outcome = "ok";

  await withTransaction(async (conn) => {
    const [rows] = await conn.query("SELECT * FROM permintaan_hapus_data WHERE id = ? FOR UPDATE", [id]);
    if (!rows.length) {
      outcome = "not-found";
      return;
    }
    const dr = rows[0];
    if (dr.status !== "Menunggu") {
      outcome = "already-decided";
      return;
    }
    if (approve) {
      const archive = await archiveAndDelete(conn, {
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
      if (!archive) {
        outcome = "target-not-found";
        return;
      }
    }
    await conn.query(
      "UPDATE permintaan_hapus_data SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?",
      [approve ? "Disetujui" : "Ditolak", actor.name, decidedAt || new Date().toISOString(), id]
    );
  });
  if (outcome === "not-found" || outcome === "target-not-found") {
    return res.status(404).json({ error: outcome === "target-not-found" ? "Item yang diajukan tidak ditemukan." : "Permintaan hapus tidak ditemukan." });
  }
  if (outcome === "already-decided") {
    return res.status(409).json({ error: "Permintaan hapus sudah diputuskan." });
  }
  res.json({ ok: true });
});

router.delete("/records/:targetType/:targetId", async (req, res) => {
  const { targetType, targetId } = req.params;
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
  } = req.body || {};
  const actor = await verifyAdminActor(adminUsername, adminPassword);
  if (!actor) return res.status(403).json({ error: "Konfirmasi dengan akun dan kata sandi Admin Utama yang valid." });
  const table = DELETE_TARGET_TABLES[targetType];
  if (!table) return res.status(400).json({ error: "Tipe target hapus tidak valid." });

  let archivedRecord = null;
  await withTransaction(async (conn) => {
    archivedRecord = await archiveAndDelete(conn, {
      archiveId,
      targetType,
      targetLabel,
      summary,
      reason,
      targetId,
      requestedBy,
      requestedRole,
      deletedBy: actor.name,
      deletedAt: decidedAt,
    });
    if (!archivedRecord) return;
    await conn.query(
      `UPDATE permintaan_hapus_data
       SET status = 'Disetujui', decided_by = ?, decided_at = ?
       WHERE target_type = ? AND target_id = ? AND status = 'Menunggu'`,
      [actor.name, decidedAt || new Date().toISOString(), targetType, targetId]
    );
  });
  if (!archivedRecord) return res.status(404).json({ error: "Item yang akan dihapus tidak ditemukan." });
  res.json({ ok: true, deletedRecord: archivedRecord });
});

router.patch("/delete-archive/:id/restore", async (req, res) => {
  const { id } = req.params;
  const { restoredAt, adminUsername, adminPassword } = req.body || {};
  const actor = await verifyAdminActor(adminUsername, adminPassword);
  if (!actor) return res.status(403).json({ error: "Konfirmasi dengan akun dan kata sandi Admin Utama yang valid." });
  let outcome = "ok";

  await withTransaction(async (conn) => {
    const [rows] = await conn.query("SELECT * FROM arsip_hapus_data WHERE id = ? FOR UPDATE", [id]);
    if (!rows.length) {
      outcome = "not-found";
      return;
    }
    const archive = rows[0];
    if (archive.restored_at) {
      outcome = "already-restored";
      return;
    }

    await restoreArchivedRecord(conn, archive);
    const decidedAt = restoredAt || new Date().toISOString();
    await conn.query(
      "UPDATE arsip_hapus_data SET restored_by = ?, restored_at = ? WHERE id = ?",
      [actor.name, decidedAt, id]
    );
    if (archive.request_id) {
      await conn.query(
        "UPDATE permintaan_hapus_data SET status = 'Dipulihkan' WHERE id = ? AND status = 'Disetujui'",
        [archive.request_id]
      );
    }
  });

  if (outcome === "not-found") return res.status(404).json({ error: "Arsip item tidak ditemukan." });
  if (outcome === "already-restored") return res.status(409).json({ error: "Item ini sudah dipulihkan." });
  res.json({ ok: true });
});

export default router;
