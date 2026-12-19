import { rp } from "./format.js";

export function buildNotifications({
  roleId = "utama",
  res,
  materials = [],
  coverage = {},
  requests = [],
  orders = [],
  stokJadi = {},
  pendingDeleteCount = 0,
}) {
  const critMaterials = materials.filter((m) => {
    const c = coverage[m.id];
    return c && (c.status === "Kritis" || c.status === "Habis");
  });
  const critNames = critMaterials.map((m) => m.name);

  const pendingReq = requests.filter((r) => r.status === "Menunggu").length;
  const approvedReq = requests.filter((r) => r.status === "Disetujui").length;
  const activeOrders = orders.filter((o) => !["Selesai", "Dibatalkan"].includes(o.status));
  const soonOrExpired = Object.values(stokJadi || {}).filter((c) => c && (c.expiredQty > 0 || c.soon > 0));

  const items = [];

  if (critNames.length > 0) {
    items.push({
      id: "stock-critical",
      icon: "box",
      category: "Stok & Gudang",
      title: `${critNames.length} bahan perlu restock`,
      detail: `${critNames.slice(0, 3).join(", ")}${critNames.length > 3 ? "…" : ""} di bawah batas minimum.`,
      extra: critNames.join(", "),
      time: "Gudang bahan baku",
      target: "Bahan Baku",
      tone: "warn",
    });
  }

  if (roleId === "utama" && pendingReq > 0) {
    items.push({
      id: "req-pending",
      icon: "receipt",
      category: "Pengajuan Bahan",
      title: `${pendingReq} pengajuan bahan menunggu persetujuan`,
      detail: "Perlu ditinjau agar tim dapur bisa belanja bahan.",
      time: "Perlu tindakan",
      target: "Pengajuan Bahan",
      tone: "info",
    });
  }

  if (roleId === "utama" && pendingDeleteCount > 0) {
    items.push({
      id: "delete-pending",
      icon: "trash",
      category: "Validasi Hapus",
      title: `${pendingDeleteCount} permintaan hapus data perlu validasi`,
      detail: "Admin Produksi mengajukan penghapusan data. Data tetap tersimpan sebelum divalidasi.",
      time: "Validasi Admin Utama",
      target: "Validasi Hapus",
      tone: "warn",
    });
  }

  if (roleId === "produksi" && approvedReq > 0) {
    items.push({
      id: "req-approved",
      icon: "in",
      category: "Pengajuan Bahan",
      title: `${approvedReq} pengajuan bahan siap diterima`,
      detail: "Catat penerimaan setelah barang datang agar stok bertambah.",
      time: "Disetujui Admin Utama",
      target: "Pengajuan Bahan",
      tone: "ok",
    });
  }

  if (soonOrExpired.length > 0 && (roleId === "kasir" || roleId === "produksi")) {
    items.push({
      id: "shelf-life",
      icon: "bread",
      category: "Stok Barang Jadi",
      title: `${soonOrExpired.length} produk perlu perhatian masa simpan`,
      detail: "Cek roti yang segera kedaluwarsa atau harus diprioritaskan.",
      time: "Stok barang jadi",
      target: "Stok Barang Jadi",
      tone: "warn",
    });
  }

  if (activeOrders.length > 0) {
    items.push({
      id: "active-orders",
      icon: "receipt",
      category: "Pesanan",
      title: `${activeOrders.length} pesanan pelanggan aktif`,
      detail: `Terdekat: ${activeOrders[0].act} (${activeOrders[0].qty} unit • ${activeOrders[0].deadline}).`,
      time: "Pesanan aktif",
      target: "Pesanan",
      tone: "info",
    });
  }

  if (roleId === "utama" && res) {
    items.push({
      id: "sim-result",
      icon: "target",
      category: "Simulasi Produksi",
      title: `Simulasi produksi ${res.status === "Optimal" ? "optimal" : "perlu penyesuaian"}`,
      detail:
        res.status === "Optimal"
          ? `Estimasi laba ${rp(res.profit)} • kendala ${res.bottleneck}`
          : res.reason || "Periksa batas modal atau kapasitas.",
      time: "Simulasi harian",
      target: "Optimasi",
      tone: res.status === "Optimal" ? "ok" : "warn",
    });
  }

  if (items.length === 0) {
    items.push({
      id: "all-clear",
      icon: "check",
      category: "Status Sistem",
      title: "Semua kondisi aman",
      detail: "Tidak ada peringatan bahan kritis atau tugas mendesak saat ini.",
      time: "Terbaru",
      target: "Dashboard",
      tone: "ok",
    });
  }

  return items;
}
