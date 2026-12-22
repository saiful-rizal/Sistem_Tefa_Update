import React, { useEffect } from "react";
import Icon from "./Icon.jsx";

const ROLE_HELP = {
  utama: {
    subtitle: "5 langkah utama mengelola modal, akun, bahan, dan produksi TEFA.",
    steps: [
      ["1", "Atur modal & rencana bulanan", "Tentukan modal dan lihat rekomendasi produksi & belanja.", "Perencanaan Modal"],
      ["2", "Cek & setujui pengajuan bahan", "Setujui permintaan belanja dari tim produksi.", "Pengajuan Bahan"],
      ["3", "Pantau stok bahan baku", "Lihat bahan yang hampir habis dan tambah stok jika perlu.", "Bahan Baku"],
      ["4", "Lihat rekap penjualan & laba", "Pantau pemasukan kasir dan ringkasan keuangan.", "Laporan"],
      ["5", "Kelola akun pengguna", "Akun admin.utama permanen; akun biasa dikelola dari menu Hak Akses.", "Hak Akses"],
    ],
  },
  produksi: {
    subtitle: "4 langkah harian tim dapur dari perintah kerja hingga roti jadi.",
    steps: [
      ["1", "Lihat perintah kerja hari ini", "Cek target jumlah produksi yang sudah disetujui.", "Rencana Produksi"],
      ["2", "Jalankan 8 tahap produksi", "Mulai penimbangan bahan sampai packing selesai.", "Proses Produksi"],
      ["3", "Cek stok & ajukan bahan", "Ajukan pembelian bila ada bahan yang menipis.", "Pengajuan Bahan"],
      ["4", "Pantau stok roti siap jual", "Lihat stok hasil produksi dan batas kedaluwarsa.", "Stok Barang Jadi"],
    ],
  },
  kasir: {
    subtitle: "4 langkah cepat melayani pelanggan di toko TEFA Bakery.",
    steps: [
      ["1", "Buka Kasir POS", "Ketuk produk, pilih metode bayar, lalu cetak struk.", "Kasir POS"],
      ["2", "Cek stok roti siap jual", "Pastikan jumlah roti tersedia dan prioritaskan yang segera habis masa simpannya.", "Stok Barang Jadi"],
      ["3", "Catat pesanan pelanggan", "Input pesanan baru dan perbarui status pengambilan.", "Pesanan"],
      ["4", "Lihat riwayat transaksi", "Rekap pembayaran Tunai, QRIS, dan Transfer hari ini.", "Riwayat Penjualan"],
    ],
  },
};

export default function HelpModal({ roleId = "utama", onClose, onNavigate }) {
  const guide = ROLE_HELP[roleId] || ROLE_HELP.produksi;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="help-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="modal-title-icon"><Icon name="help" size={19} /></div>
          <div>
            <h2 id="help-title">Panduan Cepat</h2>
            <p>{guide.subtitle}</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Tutup bantuan">×</button>
        </div>
        <div className="quick-help-list">
          {guide.steps.map((row) => (
            <button type="button" key={row[0]} onClick={() => onNavigate(row[3])}>
              <span>{row[0]}</span>
              <span><strong>{row[1]}</strong><small>{row[2]}</small></span>
              <Icon name="arrowR" size={15} />
            </button>
          ))}
        </div>
        <div className="modal-footer">
          <span>Data tersimpan otomatis di browser perangkat ini.</span>
          <button type="button" className="primary-btn" onClick={onClose}>Mengerti</button>
        </div>
      </div>
    </div>
  );
}
