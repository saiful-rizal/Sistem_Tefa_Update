import React from "react";
import Icon from "../components/Icon.jsx";
import { ROLES } from "../lib/roles.js";

const ROLE_GUIDES = {
  utama: {
    title: "Alur Kerja Admin Utama",
    desc: "Panduan singkat tugas manajer / pengelola TEFA Bakery.",
    steps: [
      ["01", "Atur Modal & Kapasitas", "Tentukan modal bulanan dan mode kapasitas (rutin 10–15 kg atau penuh 25 kg).", "Perencanaan Modal"],
      ["02", "Setujui Rencana Bulanan", "Terbitkan rencana agar Admin Produksi mendapatkan perintah kerja harian.", "Perencanaan Modal"],
      ["03", "Tinjau Pengajuan Bahan", "Setujui atau tolak permintaan pembelian bahan baku dari dapur.", "Pengajuan Bahan"],
      ["04", "Pantau Penjualan & Laba", "Periksa rekap pemasukan Kasir POS dan laporan keuangan.", "Laporan"],
    ],
    terms: [
      ["Optimal", "Semua batas modal, alat, SDM, dan pesanan terpenuhi dengan laba tertinggi."],
      ["Kendala Utama (Bottleneck)", "Sumber daya atau bahan yang paling cepat habis sehingga membatasi jumlah produksi."],
      ["HPP & Margin", "HPP adalah biaya produksi per unit; Margin adalah keuntungan bersih per unit terjual."],
    ],
  },
  produksi: {
    title: "Alur Kerja Admin Produksi",
    desc: "Panduan singkat tugas tim dapur dari penimbangan hingga roti siap jual.",
    steps: [
      ["01", "Cek Perintah Kerja", "Lihat target jumlah produksi harian yang sudah disetujui Admin Utama.", "Rencana Produksi"],
      ["02", "Jalankan 8 Tahap Dapur", "Mulai batch baru, lalu tandai selesai tiap tahap sampai packing.", "Proses Produksi"],
      ["03", "Ajukan Beli Bahan", "Jika stok bahan menipis/kurang, ajukan pembelian ke Admin Utama.", "Pengajuan Bahan"],
      ["04", "Pantau Roti Siap Jual", "Pastikan hasil produksi masuk stok jadi dan cek batas masa simpannya.", "Stok Barang Jadi"],
    ],
    terms: [
      ["Batch Produksi", "Satu kali proses pembuatan adonan (misal 10–15 kg) yang dilacak lewat 8 tahap."],
      ["Pengajuan Disetujui", "Jika pengajuan bahan sudah disetujui Admin Utama, klik Catat Diterima saat barang datang."],
      ["Masa Simpan", "Batas hari roti layak jual. Roti yang melewati batas tidak boleh dijual."],
    ],
  },
  kasir: {
    title: "Alur Kerja Kasir",
    desc: "Panduan singkat melayani pelanggan dan mencatat transaksi di toko.",
    steps: [
      ["01", "Buka Kasir POS", "Ketuk produk yang dibeli pelanggan, lalu pilih metode pembayaran.", "Kasir POS"],
      ["02", "Selesaikan Pembayaran", "Input uang tunai / tunjukkan QRIS / catat referensi transfer, lalu cetak struk.", "Kasir POS"],
      ["03", "Cek Roti Siap Jual", "Lihat sisa roti di etalase dan prioritaskan roti yang hampir habis masa simpannya.", "Stok Barang Jadi"],
      ["04", "Kelola Pesanan Pelanggan", "Catat pesanan baru dan ubah status menjadi Diproses atau Selesai saat diambil.", "Pesanan"],
    ],
    terms: [
      ["Tunai, QRIS, Transfer", "Ketiga metode pembayaran tersedia di Kasir POS dan otomatis masuk ke Riwayat Transaksi."],
      ["Segera Jual", "Menandakan ada roti yang mendekati batas kedaluwarsa sehingga perlu ditawarkan lebih dulu."],
      ["Pesanan Khusus", "Pesanan pelanggan dalam jumlah tertentu atau dengan deadline khusus."],
    ],
  },
};

export default function BantuanModule({ roleId = "utama", go }) {
  const g = ROLE_GUIDES[roleId] || ROLE_GUIDES.produksi;
  return (
    <>
      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title">
            <div><h3>{g.title}</h3><p>{g.desc}</p></div>
          </div>
          <div className="module-list">
            {g.steps.map((x) => (
              <div className="module-list-row" key={x[0]}>
                <div className="row-icon">{x[0]}</div>
                <div className="row-main"><strong>{x[1]}</strong><span>{x[2]}</span></div>
                {go && <button type="button" className="pill" onClick={() => go(x[3])}>Buka <Icon name="arrowR" size={13} /></button>}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="module-card-title">
            <div><h3>Penjelasan Istilah Penting</h3><p>Arti istilah yang sering muncul di layar Anda.</p></div>
          </div>
          {g.terms.map((x) => (
            <div className="help-card" style={{ marginBottom: 12 }} key={x[0]}>
              <div><b>{x[0]}</b><p>{x[1]}</p></div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Tugas, Wewenang & Pembatasan Peran</h3>
            <p>Ringkasan peran dan batasan akses setiap pengguna di dalam sistem TEFA Bakery.</p>
          </div>
        </div>
        <div className="module-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          {Object.values(ROLES).map((r) => {
            const isCurrent = r.id === roleId;
            return (
              <div
                className="card"
                key={r.id}
                style={{
                  border: isCurrent ? "1.5px solid var(--green)" : "1px solid var(--line)",
                  boxShadow: "none",
                }}
              >
                <div className="module-card-title">
                  <div>
                    <h3 style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {r.label}
                      {isCurrent && (
                        <span className="chip-status ok" style={{ fontSize: 10, padding: "2px 8px" }}>
                          <span className="dot"></span>Peran Anda
                        </span>
                      )}
                    </h3>
                    <p>{r.tagline}</p>
                  </div>
                </div>
                <h4 style={{ fontSize: 13, margin: "6px 0" }}>Tugas & wewenang</h4>
                <ul className="role-list">{r.duties.map((d) => <li key={d}>{d}</li>)}</ul>
                <h4 style={{ fontSize: 13, margin: "12px 0 6px" }}>Pembatasan</h4>
                <ul className="role-list lim">{r.limits.map((d) => <li key={d}>{d}</li>)}</ul>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Butuh Bantuan Teknis?</h3>
            <p>Untuk mengubah harga produk, resep, atau mengganti peran akun, hubungi Admin Utama atau gunakan menu Ganti Akun / Keluar di sidebar.</p>
          </div>
          {go && (
            <button type="button" className="primary-btn" onClick={() => go("Dashboard")}>
              <Icon name="grid" size={14} /> Kembali ke Beranda
            </button>
          )}
        </div>
      </div>
    </>
  );
}
