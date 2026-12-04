import React from "react";
import Icon from "./Icon.jsx";

const FLOW = {
  utama: [
    ["Atur modal", "Isi modal bulanan & lihat target produksi", "Perencanaan Modal"],
    ["Atur kapasitas", "Pilih mode rutin 10–15 kg atau penuh 25 kg", "Biaya & Kapasitas"],
    ["Setujui rencana", "Terbitkan target agar tim dapur bisa bekerja", "Perencanaan Modal"],
    ["Setujui bahan", "Tinjau pengajuan belanja bahan dari dapur", "Pengajuan Bahan"],
    ["Pantau hasil", "Cek rekap penjualan & laporan laba", "Laporan"],
  ],
  produksi: [
    ["Cek perintah kerja", "Lihat target produksi hari ini", "Rencana Produksi"],
    ["Jalankan 8 tahap", "Timbang bahan hingga packing selesai", "Proses Produksi"],
    ["Bahan kurang?", "Ajukan pembelian bahan baku ke Admin", "Pengajuan Bahan"],
    ["Cek stok roti jadi", "Pastikan hasil masuk & pantau masa simpan", "Stok Barang Jadi"],
  ],
  kasir: [
    ["Buka Kasir POS", "Ketuk produk untuk melayani pelanggan", "Kasir POS"],
    ["Proses pembayaran", "Tunai, QRIS, atau Transfer + cetak struk", "Kasir POS"],
    ["Cek roti siap jual", "Prioritaskan roti yang segera kedaluwarsa", "Stok Barang Jadi"],
    ["Kelola pesanan", "Catat & perbarui status pesanan pelanggan", "Pesanan"],
  ],
};

export default function AlurKerja({ roleId, go, alerts = {} }) {
  const steps = FLOW[roleId] || FLOW.produksi;
  return (
    <section className="alur-wrap" aria-label="Panduan alur kerja">
      <div className="alur-heading">
        <strong>Alur Kerja {roleId === "utama" ? "Admin Utama" : roleId === "produksi" ? "Tim Produksi" : "Kasir"}</strong>
        <span>Klik langkah di bawah untuk langsung menuju halaman terkait.</span>
      </div>
      <div className="alur">
        {steps.map((s, i) => {
          const badge = alerts[s[2]];
          return (
            <React.Fragment key={i}>
              <button type="button" className="alur-step" onClick={() => go(s[2])}>
                <span className="alur-num">{i + 1}</span>
                <span className="alur-copy">
                  <b>{s[0]}</b>
                  <small>{s[1]}</small>
                  {badge && <span className="alur-badge">{badge}</span>}
                </span>
              </button>
              {i < steps.length - 1 && (
                <span className="alur-sep" aria-hidden="true">
                  <Icon name="arrowR" size={16} />
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </section>
  );
}
