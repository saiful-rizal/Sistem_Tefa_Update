import { getPool, parseJson } from "./db.js";

const mapProduct = (r) => ({
  id: r.id,
  name: r.name,
  price: Number(r.price),
  hpp: Number(r.hpp),
  margin: Number(r.margin),
  oven: Number(r.oven),
  mixer: Number(r.mixer),
  sdm: Number(r.sdm),
  dmin: Number(r.dmin),
  dmax: Number(r.dmax),
  shelfDays: Number(r.shelf_days),
  beratAdonan: Number(r.berat_adonan),
  bom: parseJson(r.bom_json, {}),
});

const mapMaterial = (r) => ({
  id: r.id,
  name: r.name,
  unit: r.unit,
  category: r.category,
  stock: Number(r.stock),
  price: Number(r.price),
  minStock: Number(r.min_stock),
  shelfDays: Number(r.shelf_days),
});

function mapArchivedData(targetType, data) {
  if (!data) return {};
  if (targetType === "order") {
    return {
      id: data.id,
      act: data.act,
      productId: data.product_id || undefined,
      emoji: data.emoji || "",
      tint: data.tint || "#FDE8E8",
      sub: data.sub,
      deadline: data.deadline,
      qty: Number(data.qty),
      status: data.status,
      st: data.st,
      note: data.note || "",
      paymentMethod: data.payment_method,
      recordingMethod: data.recording_method,
    };
  }
  if (targetType === "realisasi") {
    return {
      id: data.id,
      date: data.report_date,
      day: data.day_name,
      ...parseJson(data.quantities_json, {}),
      reject: Number(data.reject_qty),
      note: data.note || "",
      by: data.created_by,
    };
  }
  if (targetType === "run") {
    return {
      id: data.id,
      date: data.run_date,
      productId: data.product_id,
      productName: data.product_name,
      kg: Number(data.kg),
      units: Number(data.units),
      startedAt: data.started_at,
      finishedAt: data.finished_at || undefined,
      current: Number(data.current_stage),
      status: data.status,
      by: data.started_by,
      stages: parseJson(data.stages_json, []),
    };
  }
  if (targetType === "log") {
    return {
      id: data.id,
      date: data.log_date,
      materialId: data.material_id,
      type: data.type,
      qty: Number(data.qty),
      note: data.note || "",
    };
  }
  if (targetType === "request") {
    return {
      id: data.id,
      date: data.req_date,
      by: data.requested_by,
      materialId: data.material_id,
      qty: Number(data.qty),
      reason: data.reason || "-",
      status: data.status,
      decidedBy: data.decided_by || undefined,
    };
  }
  return {};
}

export async function fetchBootstrapState() {
  const pool = getPool();
  const [
    [settingsRows],
    [productRows],
    [materialRows],
    [logRows],
    [orderRows],
    [reportRows],
    [requestRows],
    [batchRows],
    [saleRows],
    [wasteRows],
    [trxRows],
    [runRows],
    [auditRows],
    [deleteRows],
    [deletedRows],
    [userRows],
  ] = await Promise.all([
    pool.query("SELECT setting_key, value_json FROM pengaturan_aplikasi"),
    pool.query("SELECT * FROM produk ORDER BY sort_order ASC, seq ASC"),
    pool.query("SELECT * FROM bahan_baku ORDER BY sort_order ASC, seq ASC"),
    pool.query("SELECT * FROM riwayat_stok_bahan ORDER BY seq DESC LIMIT 100"),
    pool.query("SELECT * FROM pesanan_pelanggan ORDER BY seq DESC LIMIT 100"),
    pool.query("SELECT * FROM laporan_produksi ORDER BY seq DESC LIMIT 200"),
    pool.query("SELECT * FROM pengajuan_bahan ORDER BY seq DESC LIMIT 200"),
    pool.query("SELECT * FROM batch_produk_jadi ORDER BY seq DESC LIMIT 300"),
    pool.query("SELECT * FROM penjualan ORDER BY seq DESC LIMIT 1000"),
    pool.query("SELECT * FROM roti_terbuang ORDER BY seq DESC LIMIT 300"),
    pool.query("SELECT * FROM transaksi_kasir ORDER BY seq DESC LIMIT 1000"),
    pool.query("SELECT * FROM proses_produksi ORDER BY seq DESC LIMIT 200"),
    pool.query("SELECT * FROM log_aktivitas ORDER BY seq DESC LIMIT 200"),
    pool.query("SELECT * FROM permintaan_hapus_data ORDER BY seq DESC LIMIT 200"),
    pool.query("SELECT * FROM arsip_hapus_data ORDER BY seq DESC LIMIT 500"),
    pool.query("SELECT username, email, name, role FROM pengguna ORDER BY (username = 'admin.utama') DESC, name ASC"),
  ]);

  const settings = Object.fromEntries(
    settingsRows.map((row) => [row.setting_key, parseJson(row.value_json, null)])
  );

  return {
    params: settings.params || {},
    approved: settings.approved_plan ?? null,
    notifPrefs: settings.notif_prefs || { deadline: true, lowStock: true, solver: true },
    frekuensiOvr: settings.frekuensi_ovr || {},
    peramalanCfg: settings.peramalan_cfg || {
      focusProductId: "ALL",
      trendPct: 0,
      horizonDays: 7,
      safetyPct: 10,
      customDailyTotal: "",
    },
    products: productRows.map(mapProduct),
    materials: materialRows.map(mapMaterial),
    logs: logRows.map((r) => ({
      id: r.id,
      date: r.log_date,
      materialId: r.material_id,
      type: r.type,
      qty: Number(r.qty),
      note: r.note || "",
    })),
    orders: orderRows.map((r) => ({
      id: r.id,
      act: r.act,
      productId: r.product_id || undefined,
      emoji: r.emoji || "",
      tint: r.tint || "#FDE8E8",
      sub: r.sub,
      deadline: r.deadline,
      qty: Number(r.qty),
      status: r.status,
      st: r.st,
      note: r.note || "",
      paymentMethod: r.payment_method,
      recordingMethod: r.recording_method,
    })),
    realisasi: reportRows.map((r) => ({
      id: r.id,
      date: r.report_date,
      day: r.day_name,
      ...parseJson(r.quantities_json, {}),
      reject: Number(r.reject_qty),
      note: r.note || "",
      by: r.created_by,
    })),
    requests: requestRows.map((r) => ({
      id: r.id,
      date: r.req_date,
      by: r.requested_by,
      materialId: r.material_id,
      qty: Number(r.qty),
      reason: r.reason || "-",
      status: r.status,
      decidedBy: r.decided_by || undefined,
    })),
    batches: batchRows.map((r) => ({
      id: r.id,
      productId: r.product_id,
      date: r.batch_date,
      qty: Number(r.qty),
      remaining: Number(r.remaining),
    })),
    sales: saleRows.map((r) => ({
      id: r.id,
      date: r.sale_date,
      productId: r.product_id,
      qty: Number(r.qty),
      by: r.sold_by,
      trxId: r.trx_id || undefined,
    })),
    waste: wasteRows.map((r) => ({
      id: r.id,
      date: r.waste_date,
      productId: r.product_id,
      qty: Number(r.qty),
      by: r.recorded_by,
    })),
    trx: trxRows.map((r) => ({
      id: r.id,
      date: r.trx_date,
      ts: r.ts,
      items: parseJson(r.items_json, []),
      total: Number(r.total),
      method: r.method,
      paid: Number(r.paid),
      change: Number(r.change_amount),
      ref: r.ref || "",
      by: r.cashier_by,
      noStock: Boolean(r.no_stock),
    })),
    runs: runRows.map((r) => ({
      id: r.id,
      date: r.run_date,
      productId: r.product_id,
      productName: r.product_name,
      kg: Number(r.kg),
      units: Number(r.units),
      startedAt: r.started_at,
      finishedAt: r.finished_at || undefined,
      current: Number(r.current_stage),
      status: r.status,
      by: r.started_by,
      stages: parseJson(r.stages_json, []),
    })),
    audit: auditRows.map((r) => ({
      id: r.id,
      ts: r.ts,
      user: r.user_name,
      role: r.role_label,
      action: r.action,
      detail: r.detail || "",
      denied: Boolean(r.denied),
    })),
    deleteRequests: deleteRows.map((r) => ({
      id: r.id,
      targetType: r.target_type,
      targetLabel: r.target_label,
      targetId: r.target_id,
      summary: r.summary || "",
      reason: r.reason || "",
      requestedBy: r.requested_by,
      requestedRole: r.requested_role,
      requestedAt: r.requested_at,
      status: r.status,
      decidedBy: r.decided_by || null,
      decidedAt: r.decided_at || null,
    })),
    deletedRecords: deletedRows.map((r) => ({
      id: r.id,
      requestId: r.request_id || null,
      targetType: r.target_type,
      targetLabel: r.target_label,
      targetId: r.target_id,
      summary: r.summary || "",
      reason: r.reason || "",
      requestedBy: r.requested_by,
      requestedRole: r.requested_role,
      deletedBy: r.deleted_by,
      deletedAt: r.deleted_at,
      data: mapArchivedData(r.target_type, parseJson(r.data_json, {})),
      restoredBy: r.restored_by || null,
      restoredAt: r.restored_at || null,
    })),
    users: userRows.map((r) => ({
      username: r.username,
      email: r.email,
      name: r.name,
      role: r.role,
      isPermanent: r.username === "admin.utama",
    })),
  };
}
