import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureDatabaseAndSchema, getPool, withTransaction } from "./db.js";
import {
  insertBatches,
  insertProductionReport,
  insertSalesEntries,
  insertStockLogs,
  upsertSetting,
} from "./helpers.js";
import { createDemoData } from "../src/lib/demo-data.js";
import { USERS } from "../src/lib/roles.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, "../src/data/tefa-data.json");

const TABLES_TO_RESET = [
  "arsip_hapus_data",
  "permintaan_hapus_data",
  "log_aktivitas",
  "proses_produksi",
  "roti_terbuang",
  "penjualan",
  "transaksi_kasir",
  "batch_produk_jadi",
  "pengajuan_bahan",
  "laporan_produksi",
  "pesanan_pelanggan",
  "riwayat_stok_bahan",
  "bahan_baku",
  "produk",
];

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || "").split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export async function seedDatabase({ forceReset = false } = {}) {
  const staticData = JSON.parse(await fs.readFile(DATA_PATH, "utf8"));
  const products = staticData.products || [];
  const materials = staticData.materials || [];
  const params = staticData.defaults || {};
  const stockLogs = staticData.stockLogs || [];
  const baseOrders = staticData.orders || [];
  const demo = createDemoData(products, materials, params);

  return withTransaction(async (conn) => {
    for (const user of USERS) {
      await conn.query(
        "INSERT IGNORE INTO pengguna (username, password_hash, role, name) VALUES (?, ?, ?, ?)",
        [user.username, hashPassword(user.password), user.role, user.name]
      );
    }

    const [[{ cnt }]] = await conn.query("SELECT COUNT(*) AS cnt FROM produk");
    if (cnt > 0 && !forceReset) return { seeded: false };

    if (forceReset) {
      for (const table of TABLES_TO_RESET) {
        await conn.query(`DELETE FROM ${table}`);
      }
    }

    await upsertSetting(conn, "params", params);
    await upsertSetting(conn, "approved_plan", demo.approved || null);
    await upsertSetting(conn, "notif_prefs", { deadline: true, lowStock: true, solver: true });
    await upsertSetting(conn, "frekuensi_ovr", {});
    await upsertSetting(conn, "peramalan_cfg", {
      focusProductId: "ALL",
      trendPct: 0,
      horizonDays: 7,
      safetyPct: 10,
      customDailyTotal: "",
    });

    for (let i = 0; i < products.length; i += 1) {
      const p = products[i];
      await conn.query(
        `INSERT INTO produk
         (id, name, price, hpp, margin, oven, mixer, sdm, dmin, dmax, shelf_days, berat_adonan, bom_json, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.id,
          p.name,
          p.price ?? 0,
          p.hpp ?? 0,
          p.margin ?? (p.price || 0) - (p.hpp || 0),
          p.oven ?? 0,
          p.mixer ?? 0,
          p.sdm ?? 0,
          p.dmin ?? 0,
          p.dmax ?? 0,
          p.shelfDays ?? 1,
          p.beratAdonan ?? 50,
          JSON.stringify(p.bom || {}),
          i + 1,
        ]
      );
    }

    for (let i = 0; i < materials.length; i += 1) {
      const m = materials[i];
      await conn.query(
        `INSERT INTO bahan_baku
         (id, name, unit, category, stock, price, min_stock, shelf_days, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          m.id,
          m.name,
          m.unit || "kg",
          m.category || "utama",
          m.stock ?? 0,
          m.price ?? 0,
          m.minStock ?? 0,
          m.shelfDays ?? 90,
          i + 1,
        ]
      );
    }

    await insertStockLogs(conn, stockLogs);

    for (const ord of [...baseOrders, ...demo.orders].reverse()) {
      await conn.query(
        `INSERT INTO pesanan_pelanggan
         (id, act, product_id, emoji, tint, sub, deadline, qty, status, st, note, payment_method, recording_method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ord.id,
          ord.act,
          ord.productId || null,
          ord.emoji || "",
          ord.tint || "#FDE8E8",
          ord.sub || "Produksi Rutin",
          ord.deadline || "Segera",
          ord.qty ?? 0,
          ord.status || "Menunggu",
          ord.st || "wait",
          ord.note || "",
          ord.paymentMethod || "Tunai",
          ord.recordingMethod || "Manual",
        ]
      );
    }

    for (const rpt of [...demo.realisasi].reverse()) {
      await insertProductionReport(conn, rpt);
    }

    for (const req of [...demo.requests].reverse()) {
      await conn.query(
        `INSERT INTO pengajuan_bahan
         (id, req_date, requested_by, material_id, qty, reason, status, decided_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.id,
          req.date,
          req.by || "-",
          req.materialId,
          req.qty ?? 0,
          req.reason || "-",
          req.status || "Menunggu",
          req.decidedBy || null,
        ]
      );
    }

    await insertBatches(conn, demo.batches);

    for (const trx of [...demo.transactions].reverse()) {
      await conn.query(
        `INSERT INTO transaksi_kasir
         (id, trx_date, ts, items_json, total, method, paid, change_amount, ref, cashier_by, no_stock)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          trx.id,
          trx.date,
          trx.ts,
          JSON.stringify(trx.items || []),
          trx.total ?? 0,
          trx.method || "Tunai",
          trx.paid ?? 0,
          trx.change ?? 0,
          trx.ref || "",
          trx.by || "-",
          trx.noStock ? 1 : 0,
        ]
      );
    }

    await insertSalesEntries(conn, demo.sales);

    for (const w of demo.waste) {
      await conn.query(
        "INSERT INTO roti_terbuang (id, waste_date, product_id, qty, recorded_by) VALUES (?, ?, ?, ?, ?)",
        [w.id, w.date, w.productId, w.qty ?? 0, w.by || "-"]
      );
    }

    if (forceReset) {
      await conn.query(
        "INSERT INTO log_aktivitas (id, ts, user_name, role_label, action, detail, denied) VALUES (?, ?, ?, ?, ?, ?, 0)",
        ["AUD" + Date.now(), new Date().toISOString(), "Admin Utama", "Admin Utama", "Reset data", "Semua data dikembalikan ke awal"]
      );
    }

    return { seeded: true };
  });
}

const isCli =
  typeof process !== "undefined" &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCli) {
  const forceReset = process.argv.includes("--reset");
  try {
    await ensureDatabaseAndSchema();
    const res = await seedDatabase({ forceReset });
    console.log(res.seeded ? "Database MySQL berhasil di-seed." : "Database MySQL sudah terisi.");
  } catch (err) {
    console.error("Gagal seeding MySQL:", err.message);
    process.exitCode = 1;
  } finally {
    await getPool().end();
  }
}
