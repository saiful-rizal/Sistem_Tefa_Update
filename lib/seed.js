import staticData from "../src/data/tefa-data.json" with { type: "json" };
import { USERS } from "../src/lib/roles.js";
import { createDemoData } from "../src/lib/demo-data.js";
import { getSupabase } from "./supabase.js";
import { hashPassword } from "./passwords.js";
import {
  batchRow,
  insertRows,
  productionDetailRows,
  productionReportRow,
  salesRow,
  stockLogRow,
  transactionItemRows,
  upsertSetting,
} from "./db-ops.js";

const TABLES_TO_RESET = [
  "produk_bahan",
  "laporan_produksi_detail",
  "transaksi_kasir_item",
  "proses_produksi_tahap",
  "rekap_peringatan_stok_detail",
  "rekap_peringatan_stok",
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

const SEED_USER_ALIASES = {
  "admin utama demo": "admin.utama",
  "admin utama": "admin.utama",
  "admin utama (biasa)": "admin.utama.biasa",
  "admin produksi demo": "admin.produksi",
  "admin produksi": "admin.produksi",
  "kasir demo": "kasir",
  "kasir": "kasir",
};

function productRow(p, index, actorId) {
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
    created_by_user_id: actorId,
    updated_by_user_id: actorId,
  };
}

function materialRow(m, index, actorId) {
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
    created_by_user_id: actorId,
    updated_by_user_id: actorId,
  };
}

function orderRow(ord, actorId) {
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
    created_by_user_id: actorId,
    updated_by_user_id: actorId,
  };
}

function requestRow(req, requestedById, decidedById, receivedById = null) {
  return {
    id: req.id,
    req_date: req.date,
    requested_by: req.by || "-",
    requested_by_user_id: requestedById,
    material_id: req.materialId,
    qty: req.qty ?? 0,
    reason: req.reason || "-",
    status: req.status || "Menunggu",
    decided_by: req.decidedBy || null,
    decided_by_user_id: decidedById,
    decided_at: req.decidedBy ? new Date().toISOString() : null,
    received_by: req.receivedBy || null,
    received_by_user_id: receivedById,
    received_at: req.receivedBy ? new Date().toISOString() : null,
  };
}

function transactionRow(trx, cashierId) {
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
    cashier_by: trx.by || "Kasir",
    cashier_user_id: cashierId,
    no_stock: Boolean(trx.noStock),
  };
}

function wasteRow(w, recordedById) {
  return {
    id: w.id,
    waste_date: w.date,
    product_id: w.productId,
    qty: w.qty ?? 0,
    recorded_by: w.by || "Admin Produksi",
    recorded_by_user_id: recordedById,
    batch_id: w.batchId || null,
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
    .select("id, username, name, role");
  if (usersError) throw usersError;
  const existingSet = new Set((existingUsers || []).map((u) => u.username));
  const missingUsers = USERS.filter((u) => !existingSet.has(u.username)).map((u) => ({
    username: u.username,
    password_hash: hashPassword(u.password),
    role: u.role,
    name: u.name,
  }));
  await insertRows("pengguna", missingUsers);

  let users = existingUsers || [];
  if (missingUsers.length) {
    const { data: refreshedUsers, error: refreshError } = await sb
      .from("pengguna")
      .select("id, username, name, role");
    if (refreshError) throw refreshError;
    users = refreshedUsers || users;
    const adminUser = users.find((u) => u.username === "admin.utama");
    if (adminUser) {
      const { error: actorError } = await sb
        .from("pengguna")
        .update({ created_by_user_id: adminUser.id })
        .is("created_by_user_id", null);
      if (actorError) throw actorError;
    }
  }

  const userByUsername = new Map(users.map((u) => [String(u.username || "").toLowerCase(), u]));
  const userByName = new Map(users.map((u) => [String(u.name || "").toLowerCase(), u]));
  const resolveUserId = (value, fallbackUsername = "admin.utama") => {
    const raw = String(value || "").trim().toLowerCase();
    const mapped = SEED_USER_ALIASES[raw] || raw;
    const user = userByUsername.get(mapped) || userByName.get(raw) || userByUsername.get(fallbackUsername) || null;
    return user ? user.id : null;
  };
  const adminUtamaId = resolveUserId("Admin Utama", "admin.utama");
  const adminProduksiId = resolveUserId("Admin Produksi", "admin.produksi");
  const kasirId = resolveUserId("Kasir", "kasir");

  const { count, error: countError } = await sb
    .from("produk")
    .select("id", { count: "exact", head: true });
  if (countError) throw countError;
  if ((count || 0) > 0 && !forceReset) return { seeded: false };

  if (forceReset) {
    const deleteFilters = {
      produk_bahan: ["product_id", "__tefa_never__"],
      laporan_produksi_detail: ["report_id", "__tefa_never__"],
      transaksi_kasir_item: ["id", -1],
      proses_produksi_tahap: ["id", -1],
      rekap_peringatan_stok_detail: ["id", -1],
      rekap_peringatan_stok: ["id", -1],
    };
    for (const table of TABLES_TO_RESET) {
      const [keyColumn, sentinel] = deleteFilters[table] || ["id", "__tefa_never__"];
      const { error } = await sb.from(table).delete().neq(keyColumn, sentinel);
      if (error) throw error;
    }
  }

  await upsertSetting("params", params, adminUtamaId);
  await upsertSetting("approved_plan", demo.approved || null, adminUtamaId);
  await upsertSetting("notif_prefs", { deadline: true, lowStock: true, solver: true }, adminUtamaId);
  await upsertSetting("frekuensi_ovr", {}, adminUtamaId);
  await upsertSetting("peramalan_cfg", {
    focusProductId: "ALL",
    trendPct: 0,
    horizonDays: 7,
    safetyPct: 10,
    customDailyTotal: "",
  }, adminUtamaId);

  await insertRows("produk", products.map((p, index) => productRow(p, index, adminUtamaId)));
  await insertRows("bahan_baku", materials.map((m, index) => materialRow(m, index, adminUtamaId)));

  const materialIds = new Set(materials.map((m) => m.id));
  const bomRows = [];
  for (const product of products) {
    for (const [materialId, qty] of Object.entries(product.bom || {})) {
      const quantity = Number(qty) || 0;
      if (materialIds.has(materialId) && quantity > 0) {
        bomRows.push({ product_id: product.id, material_id: materialId, qty: quantity });
      }
    }
  }
  await insertRows("produk_bahan", bomRows);

  await insertRows(
    "riwayat_stok_bahan",
    [...stockLogs].reverse().map((log) => stockLogRow({ ...log, createdByUserId: adminUtamaId }))
  );
  await insertRows(
    "pesanan_pelanggan",
    [...baseOrders, ...demo.orders].reverse().map((ord) => orderRow(ord, adminUtamaId))
  );

  const orderedProductIds = products.map((p) => p.id);
  await insertRows(
    "laporan_produksi",
    [...demo.realisasi].reverse().map((report) =>
      productionReportRow({
        ...report,
        createdByUserId: adminProduksiId,
      })
    )
  );
  const reportDetailRows = [];
  for (const report of demo.realisasi) {
    reportDetailRows.push(...productionDetailRows(report, orderedProductIds));
  }
  await insertRows("laporan_produksi_detail", reportDetailRows);

  await insertRows(
    "pengajuan_bahan",
    [...demo.requests].reverse().map((req) =>
      requestRow(
        req,
        resolveUserId(req.by, "admin.produksi"),
        req.decidedBy ? resolveUserId(req.decidedBy, "admin.utama") : null,
        req.receivedBy ? resolveUserId(req.receivedBy, "admin.utama") : null
      )
    )
  );

  // Tautkan batch hasil produksi ke laporan realisasi pada tanggal & produk yang sama.
  const reportsByDate = new Map();
  for (const report of demo.realisasi) {
    const productIds = new Set(
      orderedProductIds.filter((_, index) => (Number(report[`x${index + 1}`]) || 0) > 0)
    );
    const existing = reportsByDate.get(report.date);
    if (existing) {
      productIds.forEach((id) => existing.productIds.add(id));
    } else {
      reportsByDate.set(report.date, { reportId: report.id, productIds });
    }
  }
  await insertRows(
    "batch_produk_jadi",
    demo.batches.map((batch) => {
      const linked = reportsByDate.get(batch.date);
      return batchRow({
        ...batch,
        createdByUserId: adminProduksiId,
        reportId: linked && linked.productIds.has(batch.productId) ? linked.reportId : null,
      });
    })
  );

  await insertRows(
    "transaksi_kasir",
    [...demo.transactions].reverse().map((trx) =>
      transactionRow(trx, resolveUserId(trx.by, "kasir"))
    )
  );
  const transactionItems = demo.transactions.flatMap((trx) => transactionItemRows(trx));
  await insertRows("transaksi_kasir_item", transactionItems);
  await insertRows(
    "penjualan",
    [...demo.sales].reverse().map((sale) =>
      salesRow(
        {
          ...sale,
          soldByUserId: resolveUserId(sale.by, "kasir"),
        },
        null
      )
    )
  );
  await insertRows(
    "roti_terbuang",
    demo.waste.map((waste) =>
      wasteRow(waste, resolveUserId(waste.by, "admin.produksi"))
    )
  );

  if (forceReset) {
    await insertRows("log_aktivitas", [
      {
        id: "AUD" + Date.now(),
        ts: new Date().toISOString(),
        user_name: "Admin Utama",
        user_id: adminUtamaId,
        role_label: "Admin Utama",
        action: "Reset data",
        detail: "Semua data dikembalikan ke awal",
        denied: false,
      },
    ]);
  }

  return { seeded: true };
}
