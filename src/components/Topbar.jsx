import React from "react";
import Icon from "./Icon.jsx";
import NotificationPanel from "./NotificationPanel.jsx";

const PAGE_LABELS = {
  Dashboard: "Beranda",
  "Perencanaan Modal": "Rencana Modal Bulanan",
  "Biaya & Kapasitas": "Kapasitas & Biaya",
  Optimasi: "Simulasi Target Harian",
  "Frekuensi Produksi": "Jadwal 1x vs 2x",
  Peramalan: "Prediksi Permintaan",
  "Bahan Baku": "Stok Bahan Baku",
  "Pengajuan Bahan": "Pengajuan Belanja Bahan",
  "Barang Masuk": "Catat Barang Masuk",
  "Distribusi Bahan": "Bahan Keluar (Dapur)",
  "Pengelolaan Bahan Baku": "Daftar & Harga Bahan",
  "Riwayat Mutasi": "Riwayat Keluar Masuk",
  "Rencana Produksi": "Perintah Kerja & Realisasi",
  "Proses Produksi": "Proses 8 Tahap Dapur",
  Penjadwalan: "Jadwal Mingguan",
  "Stok Barang Jadi": "Stok Roti Siap Jual",
  Pesanan: "Pesanan Pelanggan",
  "Kasir POS": "Kasir TEFA Bakery",
  "Riwayat Penjualan": "Riwayat Transaksi",
  Laporan: "Laporan Keuangan",
  "Laporan Produksi": "Laporan Produksi",
  "Master Data": "Produk & Resep",
  "Validasi Hapus": "Validasi Hapus Data",
  "Hak Akses": "Peran & Log Aktivitas",
  Pengaturan: "Pengaturan Sistem",
  Notifikasi: "Semua Notifikasi",
  Bantuan: "Panduan Penggunaan",
  Keluar: "Keluar",
};

export default function Topbar({
  page,
  notify,
  notificationsOpen,
  setNotificationsOpen,
  setHelpOpen,
  setPage,
  notifCount,
  notificationProps,
  role,
  user,
  onLogout,
  onOpenMobileMenu,
  apiStatus,
}) {
  const pageLabel = PAGE_LABELS[page] || page;
  const openPageFilter = () => {
    const filterSection = document.querySelector(".table-toolbar, [data-filter-section], .filter-row");
    if (!filterSection) {
      notify("Halaman ini belum memiliki bagian filter.");
      return;
    }
    filterSection.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => {
      const control = filterSection.querySelector("input:not([type=hidden]), select, button");
      if (control) control.focus();
    }, 350);
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        {onOpenMobileMenu && (
          <button type="button" className="icon-btn mobile-menu-btn" aria-label="Buka menu navigasi" onClick={onOpenMobileMenu}>
            <Icon name="menu" size={18} />
          </button>
        )}
        <div className="crumbs">
          <span>TEFA Bakery</span>
          <span className="sep">&rsaquo;</span>
          <b>{pageLabel}</b>
          {apiStatus && (
            <span
              title={apiStatus === "connected" ? "Terhubung ke Backend REST API & Supabase PostgreSQL" : apiStatus === "loading" ? "Menghubungkan ke Backend..." : "Backend/Supabase belum aktif (menggunakan cache lokal)"}
              style={{
                marginLeft: 10,
                padding: "2px 8px",
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 600,
                background: apiStatus === "connected" ? "#E7F6EE" : apiStatus === "loading" ? "#EAF1FE" : "#FEF3E2",
                color: apiStatus === "connected" ? "#157347" : apiStatus === "loading" ? "#1D4ED8" : "#B45309",
              }}
            >
              {apiStatus === "connected" ? "Supabase API" : apiStatus === "loading" ? "Memuat..." : "Mode Lokal"}
            </span>
          )}
        </div>
      </div>

      <div className="top-right">
        <button type="button" className="topbar-filter-btn" aria-label="Buka filter halaman" title="Filter halaman" onClick={openPageFilter}>
          <Icon name="filter" size={15} />
          <span>Filter</span>
        </button>
        <button type="button" className="icon-btn" aria-label="Buka panduan" title="Panduan Cepat" onClick={() => setHelpOpen(true)}>
          <Icon name="help" size={16} />
        </button>
        <div className="notification-wrap">
          <button type="button" className="icon-btn" aria-label="Buka notifikasi" title="Notifikasi" onClick={() => setNotificationsOpen((v) => !v)}>
            <Icon name="bell" size={16} />
            {notifCount > 0 && <span className="notification-dot">{notifCount}</span>}
          </button>
          {notificationsOpen && (
            <NotificationPanel
              onClose={() => setNotificationsOpen(false)}
              onAction={(target) => {
                setNotificationsOpen(false);
                setPage(target);
              }}
              roleId={role.id}
              {...notificationProps}
            />
          )}
        </div>
        <div className="user">
          <div className={"avatar role-" + role.id}>{role.initials}</div>
          <div className="user-meta">
            <div className="user-name">{user.name}</div>
            <div className="role-select">{role.label}</div>
          </div>
          <button type="button" className="icon-btn" aria-label="Keluar" title="Ganti Akun / Keluar" onClick={onLogout}>
            <Icon name="logout" size={15} />
          </button>
        </div>
        {role.id !== "kasir" && (
          <button
            type="button"
            className="btn-export"
            onClick={() => {
              notify("Dialog cetak halaman dibuka.");
              window.print();
            }}
          >
            <Icon name="download" size={15} /> Cetak
          </button>
        )}
      </div>
    </header>
  );
}
