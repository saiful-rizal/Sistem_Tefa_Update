import React from "react";
import Icon from "./Icon.jsx";
import { rp } from "../lib/format.js";

export default function NotificationPanel({ onClose, onAction, roleId = "utama", res, materials = [], coverage = {}, requests = [], orders = [], stokJadi = {}, pendingDeleteCount = 0 }) {
  const critNames = materials
    .filter((m) => {
      const c = coverage[m.id];
      return c && (c.status === "Kritis" || c.status === "Habis");
    })
    .map((m) => m.name);

  const pendingReq = requests.filter((r) => r.status === "Menunggu").length;
  const approvedReq = requests.filter((r) => r.status === "Disetujui").length;
  const activeOrders = orders.filter((o) => !["Selesai", "Dibatalkan"].includes(o.status));
  const soonOrExpired = Object.values(stokJadi || {}).filter((c) => c && (c.expiredQty > 0 || c.soon > 0));

  const items = [];

  if (critNames.length > 0) {
    items.push({
      icon: "box",
      title: critNames.length + " bahan perlu restock",
      detail: critNames.slice(0, 3).join(", ") + (critNames.length > 3 ? "…" : "") + " di bawah minimum.",
      time: "Gudang bahan baku",
      target: "Bahan Baku",
      tone: "warn",
    });
  }

  if (roleId === "utama" && pendingReq > 0) {
    items.push({
      icon: "receipt",
      title: `${pendingReq} pengajuan bahan menunggu persetujuan`,
      detail: "Perlu ditinjau agar tim dapur bisa belanja bahan.",
      time: "Perlu tindakan",
      target: "Pengajuan Bahan",
      tone: "info",
    });
  }

  if (roleId === "utama" && pendingDeleteCount > 0) {
    items.push({
      icon: "trash",
      title: `${pendingDeleteCount} permintaan hapus data perlu validasi`,
      detail: "Admin Produksi mengajukan penghapusan data. Data tetap tersimpan sebelum divalidasi.",
      time: "Validasi Admin Utama",
      target: "Validasi Hapus",
      tone: "warn",
    });
  }

  if (roleId === "produksi" && approvedReq > 0) {
    items.push({
      icon: "in",
      title: `${approvedReq} pengajuan bahan siap diterima`,
      detail: "Catat penerimaan setelah barang datang agar stok bertambah.",
      time: "Disetujui Admin Utama",
      target: "Pengajuan Bahan",
      tone: "ok",
    });
  }

  if (soonOrExpired.length > 0 && (roleId === "kasir" || roleId === "produksi")) {
    items.push({
      icon: "bread",
      title: `${soonOrExpired.length} produk perlu perhatian masa simpan`,
      detail: "Cek roti yang segera kedaluwarsa atau harus diprioritaskan.",
      time: "Stok barang jadi",
      target: "Stok Barang Jadi",
      tone: "warn",
    });
  }

  if (activeOrders.length > 0) {
    items.push({
      icon: "receipt",
      title: `${activeOrders.length} pesanan pelanggan aktif`,
      detail: `Terdekat: ${activeOrders[0].act} (${activeOrders[0].qty} unit • ${activeOrders[0].deadline}).`,
      time: "Pesanan aktif",
      target: "Pesanan",
      tone: "info",
    });
  }

  if (roleId === "utama" && res) {
    items.push({
      icon: "target",
      title: "Simulasi produksi " + (res.status === "Optimal" ? "optimal" : "perlu penyesuaian"),
      detail: res.status === "Optimal" ? "Estimasi laba " + rp(res.profit) + " • kendala " + res.bottleneck : (res.reason || "Periksa batas modal atau kapasitas."),
      time: "Simulasi harian",
      target: "Optimasi",
      tone: res.status === "Optimal" ? "ok" : "warn",
    });
  }

  if (items.length === 0) {
    items.push({
      icon: "check",
      title: "Semua kondisi aman",
      detail: "Tidak ada peringatan bahan kritis atau tugas mendesak saat ini.",
      time: "Terbaru",
      target: "Dashboard",
      tone: "ok",
    });
  }

  return (
    <div className="notification-panel" role="dialog" aria-label="Notifikasi">
      <div className="notification-head">
        <div><strong>Notifikasi</strong><span>{items.length} info untuk Anda</span></div>
        <button type="button" className="text-btn" onClick={onClose}>Tutup</button>
      </div>
      {items.map((item) => (
        <button type="button" className="notification-item" key={item.title} onClick={() => onAction(item.target)}>
          <span className={"notification-icon " + item.tone}><Icon name={item.icon} size={15} /></span>
          <span className="notification-copy">
            <strong>{item.title}</strong>
            <span>{item.detail}</span>
            <small>{item.time}</small>
          </span>
          <Icon name="arrowR" size={14} />
        </button>
      ))}
      <button
        type="button"
        className="notification-footer"
        onClick={() => {
          onClose();
          onAction("Bantuan");
        }}
      >
        Buka panduan penggunaan <Icon name="arrowR" size={14} />
      </button>
    </div>
  );
}
