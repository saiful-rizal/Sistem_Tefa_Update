import React from "react";
import AlurKerja from "../components/AlurKerja.jsx";
import Icon from "../components/Icon.jsx";
import QuickAdd from "../components/QuickAdd.jsx";
import OrdersCard from "../components/OrdersCard.jsx";
import DashboardTrendChart from "../components/DashboardTrendChart.jsx";
import { fmtQty } from "../lib/format.js";
import { dayNameID, stockStatusClass } from "../lib/optimasi-lp.js";
import { PRODUCTION_PROCESS } from "../lib/roles.js";
import { capacityOf } from "../lib/pos.js";
import { PaginatedTable } from "../components/TablePagination.jsx";

export default function DashboardProduksi({
  stokJadi,
  approved,
  materials,
  coverage,
  orders,
  requests,
  realisasi,
  runs = [],
  params = {},
  go,
  onAddLog,
  onAddOrder,
  onUpdateOrderStatus,
  canDeleteData = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  pendingDeleteCount = 0,
  onRequestDelete,
}) {
  const snap = approved && approved.status === "approved" ? approved.snapshot : null;
  const today = dayNameID();
  const group = today === "Senin" || today === "Kamis" ? "roti" : today === "Selasa" || today === "Jumat" ? "kering" : null;
  const dayData = snap && group ? snap.days.find((d) => d.group === group) : null;
  const items = dayData ? dayData.items : [];
  const kritis = materials.filter((m) => ["Kritis", "Habis"].includes((coverage[m.id] || {}).status));
  const menunggu = requests.filter((r) => r.status === "Menunggu").length;
  const siapTerima = requests.filter((r) => r.status === "Disetujui").length;
  const activeRuns = runs.filter((r) => r.status === "jalan");
  const totalFresh = Object.values(stokJadi).reduce((s, c) => s + c.fresh, 0);
  const totalExpired = Object.values(stokJadi).reduce((s, c) => s + c.expiredQty, 0);
  const cap = capacityOf(params);

  const produksiAlerts = {
    ...(activeRuns.length > 0 ? { "Proses Produksi": `${activeRuns.length} batch berjalan` } : {}),
    ...(siapTerima > 0 ? { "Pengajuan Bahan": `${siapTerima} siap diterima` } : kritis.length > 0 ? { "Pengajuan Bahan": `${kritis.length} bahan kritis` } : {}),
  };

  return (
    <div className="dashboard-page dashboard-produksi">
      <div className="page-head">
        <div>
          <h1>Beranda Admin Produksi</h1>
          <div className="sub">
            Hari {today}: {group === "roti" ? "jadwal produksi Roti Manis & Roti Tawar." : group === "kering" ? "jadwal produksi Kue Kering." : "tidak ada jadwal produksi rutin hari ini."} Mode kapasitas aktif: <b>{cap.label}</b>.
          </div>
        </div>
        <div className="head-actions">
          <QuickAdd materials={materials} onAddLog={onAddLog} onAddOrder={onAddOrder} preset="semua" canIn={false} />
          <button type="button" className="primary-btn" onClick={() => go("Proses Produksi")}>
            <Icon name="target" size={16} /> Proses 8 Tahap
          </button>
        </div>
      </div>

      {activeRuns.length > 0 ? (
        <div className="hero-banner role-produksi">
          <div>
            <span className="hero-eyebrow">Sedang Berjalan di Dapur</span>
            <h2>
              {activeRuns[0].productName.replace("Roti Kering ", "Kue Kering ")} • {activeRuns[0].kg} kg (±{activeRuns[0].units} pcs)
            </h2>
            <p>
              Saat ini di <b>Tahap {activeRuns[0].current + 1} dari {PRODUCTION_PROCESS.length}: {(PRODUCTION_PROCESS[activeRuns[0].current] || {}).name}</b>. Buka Proses Produksi untuk lanjut ke tahap berikutnya.
            </p>
          </div>
          <div className="hero-actions">
            <button type="button" className="primary-btn big" onClick={() => go("Proses Produksi")}>
              Lanjutkan Batch <Icon name="arrowR" size={16} />
            </button>
          </div>
        </div>
      ) : (
        siapTerima > 0 && (
          <div className="alert-strip ok">
            <Icon name="in" size={18} />
            <div>
              <b>{siapTerima} pengajuan bahan sudah disetujui Admin Utama</b>
              <span>Jika barang sudah datang di dapur, catat penerimaan agar stok bertambah otomatis.</span>
            </div>
            <button type="button" className="primary-btn" onClick={() => go("Pengajuan Bahan")}>Catat Diterima</button>
          </div>
        )
      )}

      {kritis.length > 0 && (
        <div className="alert-strip warn">
          <Icon name="alert" size={18} />
          <div>
            <b>{kritis.length} bahan baku menipis / kritis: {kritis.slice(0, 3).map((m) => m.name).join(", ")}{kritis.length > 3 ? "…" : ""}</b>
            <span>Segera ajukan pembelian bahan agar proses produksi tidak terhenti.</span>
          </div>
          <button type="button" className="pill" onClick={() => go("Pengajuan Bahan")}>Ajukan Beli</button>
        </div>
      )}

      {pendingDeleteCount > 0 && (
        <div className="alert-strip info">
          <Icon name="shield" size={18} />
          <div>
            <b>{pendingDeleteCount} penghapusan data sedang menunggu validasi Admin Utama</b>
            <span>Data yang Anda hapus belum benar-benar terhapus sebelum disetujui Admin Utama.</span>
          </div>
          <button type="button" className="pill" onClick={() => go("Validasi Hapus")}>Lihat Status</button>
        </div>
      )}

      <div className="module-grid four">
        <button type="button" className="card metric-card stat-clickable" onClick={() => go("Rencana Produksi")}>
          <div className="metric-label">Status Rencana</div>
          <div className="metric-value" style={{ fontSize: 20 }}>{snap ? "Disetujui" : "Menunggu"}</div>
          <div className="metric-note">{snap ? "Siap dijalankan • buka target" : "Menunggu Admin Utama"}</div>
        </button>

        <button type="button" className="card metric-card stat-clickable" onClick={() => go("Bahan Baku")}>
          <div className="metric-label">Bahan Kritis</div>
          <div className="metric-value" style={kritis.length ? { color: "var(--red)" } : { color: "var(--green-text)" }}>{kritis.length}</div>
          <div className="metric-note">{kritis.length ? "Perlu diajukan pembelian" : "Semua stok aman"}</div>
        </button>

        <button type="button" className="card metric-card stat-clickable" onClick={() => go("Pengajuan Bahan")}>
          <div className="metric-label">Pengajuan Bahan</div>
          <div className="metric-value">{siapTerima > 0 ? `${siapTerima} siap` : menunggu}</div>
          <div className="metric-note">{siapTerima > 0 ? "Klik untuk catat barang datang" : `${menunggu} menunggu persetujuan`}</div>
        </button>

        <button type="button" className="card metric-card stat-clickable" onClick={() => go("Stok Barang Jadi")}>
          <div className="metric-label">Roti Siap Jual</div>
          <div className="metric-value">{totalFresh}<small> pcs</small></div>
          <div className="metric-note" style={totalExpired > 0 ? { color: "var(--red)", fontWeight: 700 } : undefined}>
            {totalExpired > 0 ? `${totalExpired} pcs kedaluwarsa` : "Semua masih layak jual"}
          </div>
        </button>
      </div>

      <AlurKerja roleId="produksi" go={go} alerts={produksiAlerts} />

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title">
            <div>
              <h3>Perintah Kerja Hari Ini</h3>
              <p>Target produksi untuk hari {today}.</p>
            </div>
            <div className="module-actions">
              <button type="button" className="pill" onClick={() => go("Proses Produksi")}>Mulai Batch</button>
              <button type="button" className="primary-btn" onClick={() => go("Rencana Produksi")}><Icon name="plus" size={14} /> Input Hasil</button>
            </div>
          </div>
          {items.length === 0 ? (
            <div className="formula" style={{ marginTop: 0 }}>
              {snap
                ? `Hari ${today} bukan jadwal produksi rutin (Senin/Kamis untuk Roti, Selasa/Jumat untuk Kue Kering). Anda tetap bisa memproses pesanan khusus.`
                : "Rencana bulanan belum disetujui Admin Utama. Anda tetap bisa menjalankan batch produksi atau mencatat distribusi bahan."}
            </div>
          ) : (
            <div className="module-list">
              {items.map((it) => (
                <div className="module-list-row" key={it.pid}>
                  <div className="row-icon"><Icon name="bread" size={16} /></div>
                  <div className="row-main">
                    <strong>Produksi {it.qty} pcs {it.name}</strong>
                    <span>Target per siklus sesuai rencana bulanan</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="module-card-title">
            <div>
              <h3>Kondisi Stok Bahan</h3>
              <p>Bahan dengan status kritis perlu segera diajukan pembelian.</p>
            </div>
            <button type="button" className="pill" onClick={() => go("Bahan Baku")}>Detail</button>
          </div>
          <PaginatedTable>
            <table className="data-table" style={{ minWidth: 0 }}>
              <thead><tr><th>Bahan</th><th>Stok</th><th>Status</th></tr></thead>
              <tbody>
                {materials.slice(0, 7).map((m) => {
                  const c = coverage[m.id] || { status: "Aman" };
                  return (
                    <tr key={m.id}>
                      <td><b>{m.name}</b></td>
                      <td>{fmtQty(m.stock)} {m.unit}</td>
                      <td><span className={"st " + stockStatusClass(c.status)}><span className="dot"></span>{c.status}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </PaginatedTable>
        </div>
      </div>

      <DashboardTrendChart
        title="Hasil Produksi 7 Hari Terakhir"
        description="Jumlah unit yang selesai diproduksi setiap hari."
        records={realisasi}
        valueOf={(entry) => Object.keys(entry).filter((key) => /^x\d+$/.test(key)).reduce((sum, key) => sum + (Number(entry[key]) || 0), 0)}
      />

      <OrdersCard
        orders={orders}
        materials={materials}
        onAddLog={onAddLog}
        onAddOrder={onAddOrder}
        onUpdateOrderStatus={onUpdateOrderStatus}
        canDelete={canDeleteData}
        canValidateDelete={canValidateDelete}
        pendingDeleteKeys={pendingDeleteKeys}
        onRequestDelete={onRequestDelete}
      />
    </div>
  );
}
