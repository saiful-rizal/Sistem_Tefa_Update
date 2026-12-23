import staticData from "../src/data/tefa-data.json" with { type: "json" };
import { USERS } from "../src/lib/roles.js";
import { createDemoData } from "../src/lib/demo-data.js";
import { getSupabase } from "./supabase.js";
import { hashPassword } from "./passwords.js";
import {
  batchRow,
  insertRows,
  productionReportRow,
  salesRow,
  stockLogRow,
  upsertSetting,
} from "./db-ops.js";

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

function productRow(p, index) {
  return {
    id: p.id,
    name: p.name,
    price: p.price ?? 0,
    hpp: p.hpp ?? 0,
    margin: p.margin ?? (p.price || 0) - (p.hpp || 0),
    oven: p.oven ?? 0,
    mixer: p.mixer ?? 0,
    sdm: p.sdm ?? 0,
    dmin: p.dmin ?? 0,
    dmax: p.dmax ?? 0,
    shelf_days: p.shelfDays ?? 1,
    berat_adonan: p.beratAdonan ?? 50,
    bom_json: p.bom || {},
    sort_order: index + 1,
  };
}

function materialRow(m, index) {
  return {
    id: m.id,
    name: m.name,
    unit: m.unit || "kg",
    category: m.category || "utama",
    stock: m.stock ?? 0,
    price: m.price ?? 0,
    min_stock: m.minStock ?? 0,
    shelf_days: m.shelfDays ?? 90,
    sort_order: index + 1,
  };
}

function orderRow(ord) {
  return {
    id: ord.id,
    act: ord.act,
    product_id: ord.productId || null,
    emoji: ord.emoji || "",
    tint: ord.tint || "#FDE8E8",
    sub: ord.sub || "Produksi Rutin",
    deadline: ord.deadline || "Segera",
    qty: ord.qty ?? 0,
    status: ord.status || "Menunggu",
    st: ord.st || "wait",
    note: ord.note || "",
    payment_method: ord.paymentMethod || "Tunai",
    recording_method: ord.recordingMethod || "Manual",
  };
}

function requestRow(req) {
  return {
    id: req.id,
    req_date: req.date,
    requested_by: req.by || "-",
    material_id: req.materialId,
    qty: req.qty ?? 0,
    reason: req.reason || "-",
    status: req.status || "Menunggu",
    decided_by: req.decidedBy || null,
  };
}

function transactionRow(trx) {
  return {
    id: trx.id,
    trx_date: trx.date,
    ts: trx.ts,
    items_json: trx.items || [],
    total: trx.total ?? 0,
    method: trx.method || "Tunai",
    paid: trx.paid ?? 0,
    change_amount: trx.change ?? 0,
    ref: trx.ref || "",
    cashier_by: trx.by || "-",
    no_stock: Boolean(trx.noStock),
  };
}

function wasteRow(w) {
  return {
    id: w.id,
    waste_date: w.date,
    product_id: w.productId,
    qty: w.qty ?? 0,
    recorded_by: w.by || "-",
  };
}

export async function seedDatabase({ forceReset = false } = {}) {
  const sb = getSupabase();
  const products = staticData.products || [];
  const materials = staticData.materials || [];
  const params = staticData.defaults || {};
  const stockLogs = staticData.stockLogs || [];
  const baseOrders = staticData.orders || [];
  const demo = createDemoData(products, materials, params);

  // Pastikan keempat akun awal tersedia tanpa menimpa akun yang sudah ada.
  const { data: existingUsers, error: usersError } = await sb
    .from("pengguna")
    .select("username");
  if (usersError) throw usersError;
  const existingSet = new Set((existingUsers || []).map((u) => u.username));
  const missingUsers = USERS.filter((u) => !existingSet.has(u.username)).map((u) => ({
    username: u.username,
    password_hash: hashPassword(u.password),
    role: u.role,
    name: u.name,
  }));
  await insertRows("pengguna", missingUsers);

  const { count, error: countError } = await sb
    .from("produk")
    .select("id", { count: "exact", head: true });
  if (countError) throw countError;
  if ((count || 0) > 0 && !forceReset) return { seeded: false };

  if (forceReset) {
    for (const table of TABLES_TO_RESET) {
      const { error } = await sb.from(table).delete().neq("id", "__tefa_never__");
      if (error) throw error;
    }
  }

  await upsertSetting("params", params);
  await upsertSetting("approved_plan", demo.approved || null);
  await upsertSetting("notif_prefs", { deadline: true, lowStock: true, solver: true });
  await upsertSetting("frekuensi_ovr", {});
  await upsertSetting("peramalan_cfg", {
    focusProductId: "ALL",
    trendPct: 0,
    horizonDays: 7,
    safetyPct: 10,
    customDailyTotal: "",
  });

  await insertRows("produk", products.map(productRow));
  await insertRows("bahan_baku", materials.map(materialRow));
  await insertRows("riwayat_stok_bahan", [...stockLogs].reverse().map(stockLogRow));
  await insertRows(
    "pesanan_pelanggan",
    [...baseOrders, ...demo.orders].reverse().map(orderRow)
  );
  await insertRows(
    "laporan_produksi",
    [...demo.realisasi].reverse().map(productionReportRow)
  );
  await insertRows("pengajuan_bahan", [...demo.requests].reverse().map(requestRow));
  await insertRows("batch_produk_jadi", demo.batches.map(batchRow));
  await insertRows(
    "transaksi_kasir",
    [...demo.transactions].reverse().map(transactionRow)
  );
  await insertRows(
    "penjualan",
    [...demo.sales].reverse().map((sale) => salesRow(sale, null))
  );
  await insertRows("roti_terbuang", demo.waste.map(wasteRow));

  if (forceReset) {
    await insertRows("log_aktivitas", [
      {
        id: "AUD" + Date.now(),
        ts: new Date().toISOString(),
        user_name: "Admin Utama",
        role_label: "Admin Utama",
        action: "Reset data",
        detail: "Semua data dikembalikan ke awal",
        denied: false,
      },
    ]);
  }

  return { seeded: true };
}
