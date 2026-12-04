import React, { useState, useEffect } from "react";
import Icon from "./Icon.jsx";

// Struktur menu untuk Admin Utama: disusun sesuai urutan kerja manajemen.
const UTAMA_MENU = [
  { id: "Dashboard", label: "Beranda Utama", icon: "grid" },
  {
    key: "perencanaan",
    label: "Modal & Rencana",
    icon: "wallet",
    items: [
      { id: "Perencanaan Modal", label: "Rencana Modal Bulanan", icon: "wallet" },
      { id: "Biaya & Kapasitas", label: "Kapasitas & Biaya", icon: "coins" },
      { id: "Optimasi", label: "Simulasi Target Harian", icon: "target" },
      { id: "Frekuensi Produksi", label: "Jadwal 1x vs 2x", icon: "refresh" },
      { id: "Peramalan", label: "Prediksi Permintaan", icon: "trend" },
    ],
  },
  {
    key: "persediaan",
    label: "Gudang & Bahan",
    icon: "box",
    items: [
      { id: "Bahan Baku", label: "Stok Bahan Baku", icon: "box" },
      { id: "Pengajuan Bahan", label: "Persetujuan Belanja", icon: "receipt" },
      { id: "Barang Masuk", label: "Catat Barang Masuk", icon: "in" },
      { id: "Distribusi Bahan", label: "Bahan Keluar (Dapur)", icon: "out" },
      { id: "Pengelolaan Bahan Baku", label: "Daftar & Harga Bahan", icon: "list" },
      { id: "Riwayat Mutasi", label: "Riwayat Keluar-Masuk", icon: "history" },
    ],
  },
  {
    key: "operasional",
    label: "Produksi & Toko",
    icon: "bread",
    items: [
      { id: "Rencana Produksi", label: "Target & Realisasi", icon: "layers" },
      { id: "Proses Produksi", label: "Pantau 8 Tahap Dapur", icon: "target" },
      { id: "Penjadwalan", label: "Jadwal Mingguan", icon: "clock" },
      { id: "Stok Barang Jadi", label: "Stok Roti Siap Jual", icon: "bread" },
      { id: "Pesanan", label: "Pesanan Pelanggan", icon: "receipt" },
      { id: "Riwayat Penjualan", label: "Rekap Penjualan Kasir", icon: "history" },
    ],
  },
  {
    key: "analisis",
    label: "Laporan & Pengaturan",
    icon: "doc",
    items: [
      { id: "Laporan", label: "Laporan Keuangan", icon: "coins" },
      { id: "Laporan Produksi", label: "Laporan Produksi", icon: "doc" },
      { id: "Master Data", label: "Produk & Resep", icon: "list" },
      { id: "Validasi Hapus", label: "Validasi Hapus Data", icon: "shield" },
      { id: "Hak Akses", label: "Peran & Log Aktivitas", icon: "shield" },
      { id: "Pengaturan", label: "Pengaturan Sistem", icon: "gear" },
    ],
  },
];

// Struktur menu untuk Admin Produksi: tugas dapur di paling atas agar cepat diakses.
const PRODUKSI_MENU = [
  { id: "Dashboard", label: "Beranda Produksi", icon: "grid" },
  {
    key: "dapur",
    label: "Kerja Harian Dapur",
    icon: "bread",
    items: [
      { id: "Rencana Produksi", label: "Perintah Kerja & Hasil", icon: "layers" },
      { id: "Proses Produksi", label: "Jalankan 8 Tahap Dapur", icon: "target" },
      { id: "Stok Barang Jadi", label: "Stok Roti Jadi", icon: "bread" },
      { id: "Pesanan", label: "Pesanan Pelanggan", icon: "receipt" },
      { id: "Penjadwalan", label: "Jadwal Mingguan", icon: "clock" },
    ],
  },
  {
    key: "bahan",
    label: "Bahan Baku Dapur",
    icon: "box",
    items: [
      { id: "Bahan Baku", label: "Cek Stok Bahan", icon: "box" },
      { id: "Distribusi Bahan", label: "Catat Pakai Bahan", icon: "out" },
      { id: "Pengajuan Bahan", label: "Ajukan Beli Bahan", icon: "receipt" },
      { id: "Riwayat Mutasi", label: "Riwayat Keluar-Masuk", icon: "history" },
    ],
  },
  {
    key: "ringkasan",
    label: "Rekap & Prediksi",
    icon: "doc",
    items: [
      { id: "Laporan Produksi", label: "Laporan Hasil Produksi", icon: "doc" },
      { id: "Validasi Hapus", label: "Status Hapus Data", icon: "shield" },
      { id: "Peramalan", label: "Perkiraan Kebutuhan", icon: "trend" },
    ],
  },
];

// Menu datar & cepat untuk Kasir (front office).
const KASIR_MENU = [
  { id: "Dashboard", label: "Beranda Kasir", icon: "grid" },
  { id: "Kasir POS", label: "Kasir POS (Jualan)", icon: "wallet" },
  { id: "Stok Barang Jadi", label: "Stok Roti Siap Jual", icon: "bread" },
  { id: "Pesanan", label: "Pesanan Pelanggan", icon: "receipt" },
  { id: "Riwayat Penjualan", label: "Riwayat Transaksi", icon: "history" },
  { id: "Bahan Baku", label: "Cek Bahan Gudang", icon: "box" },
];

const BOTTOM = [
  { id: "Bantuan", label: "Panduan Penggunaan", icon: "help" },
  { id: "Keluar", label: "Ganti Akun / Keluar", icon: "logout" },
];

export default function Sidebar({ page, setPage, lowStockCount, allowedPages, role, badges = {}, mobileOpen = false, onCloseMobile, onRequestLogout }) {
  const isKasir = role.id === "kasir";
  const menuTree = role.id === "produksi" ? PRODUKSI_MENU : UTAMA_MENU;
  const groupOfPage = (p) => (menuTree.find((g) => g.items && g.items.some((i) => i.id === p)) || {}).key;
  const [open, setOpen] = useState(() => ({
    [groupOfPage(page) || (role.id === "produksi" ? "dapur" : "perencanaan")]: true,
  }));
  const [q, setQ] = useState("");

  useEffect(() => {
    const k = groupOfPage(page);
    if (k) setOpen((o) => (o[k] ? o : { ...o, [k]: true }));
  }, [page, role.id]);

  const term = q.trim().toLowerCase();
  const match = (it) => !term || (it.label || it.id).toLowerCase().includes(term) || it.id.toLowerCase().includes(term);

  const handleNav = (id) => {
    if (id === "Keluar" && onRequestLogout) {
      if (onCloseMobile) onCloseMobile();
      onRequestLogout();
      return;
    }
    setPage(id);
    if (onCloseMobile) onCloseMobile();
  };

  const link = (it, sub) => (
    <button
      type="button"
      key={it.id}
      className={"nav" + (sub ? " sub" : "") + (page === it.id ? " active" : "")}
      onClick={() => handleNav(it.id)}
    >
      <Icon name={it.icon} size={sub ? 15 : 17} />
      <span className="nav-text">{it.label || it.id}</span>
      {badges[it.id] && <span className={"nav-badge" + (it.id === "Pengajuan Bahan" || it.id === "Validasi Hapus" ? " warn" : "")}>{badges[it.id]}</span>}
    </button>
  );

  return (
    <>
      {mobileOpen && <div className="sidebar-backdrop" onClick={onCloseMobile} />}
      <aside className={"sidebar" + (mobileOpen ? " open" : "")} aria-label="Menu navigasi">
        <div className="logo">
          <div className="logo-main">
            <div className="logo-badge"><Icon name="bread" size={18} style={{ color: "#fff" }} /></div>
            <div>
              <div className="logo-name">TEFA Bakery</div>
              <div className="logo-sub">Politeknik Negeri Jember</div>
            </div>
          </div>
          {onCloseMobile && (
            <button type="button" className="sidebar-close" aria-label="Tutup menu" onClick={onCloseMobile}>
              <Icon name="close" size={18} />
            </button>
          )}
        </div>

        <div className="role-pill-box">
          <span className={"role-badge role-" + role.id}>{role.label}</span>
          <span className="role-pill-sub">{role.id === "utama" ? "Manajemen & Kontrol" : role.id === "produksi" ? "Pelaksana Dapur" : "Penjualan Toko"}</span>
        </div>

        {!isKasir && (
          <div className="search">
            <Icon name="search" size={15} />
            <input placeholder="Cari menu..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari menu" />
            {q && (
              <button type="button" className="search-clear" aria-label="Hapus pencarian menu" onClick={() => setQ("")}>
                <Icon name="close" size={13} />
              </button>
            )}
          </div>
        )}

        <div className="nav-tree">
          {isKasir ? (
            <div className="nav-group">
              <div className="nav-label">Menu Kasir</div>
              {KASIR_MENU.filter((it) => allowedPages.includes(it.id) && match(it)).map((it) => link(it, false))}
            </div>
          ) : (
            menuTree.map((g) => {
              if (!g.items) return allowedPages.includes(g.id) && match(g) ? link(g) : null;
              const items = g.items.filter((it) => allowedPages.includes(it.id) && match(it));
              if (items.length === 0) return null;
              const isOpen = term ? true : !!open[g.key];
              const hasActive = items.some((i) => i.id === page);
              const groupBadge = (g.key === "persediaan" || g.key === "bahan") && lowStockCount > 0 ? lowStockCount : null;
              return (
                <div key={g.key} className="nav-group">
                  <button
                    type="button"
                    className={"nav-group-toggle" + (hasActive ? " has-active" : "")}
                    aria-expanded={isOpen}
                    onClick={() => setOpen((o) => ({ ...o, [g.key]: !o[g.key] }))}
                  >
                    <span className="group-label"><Icon name={g.icon} size={16} />{g.label}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {groupBadge && <span className="nav-badge warn">{groupBadge}</span>}
                      <span className={"chev" + (isOpen ? " open" : "")}><Icon name="chevD" size={14} /></span>
                    </span>
                  </button>
                  {isOpen && <div className="nav-submenu">{items.map((it) => link(it, true))}</div>}
                </div>
              );
            })
          )}
        </div>

        <div className="nav-bottom">{BOTTOM.filter((it) => allowedPages.includes(it.id) && match(it)).map((it) => link(it))}</div>
      </aside>
    </>
  );
}
