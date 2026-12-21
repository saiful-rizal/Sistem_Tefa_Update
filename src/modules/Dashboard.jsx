import React, { useState, useMemo } from "react";
import AlurKerja from "../components/AlurKerja.jsx";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import StepModal from "../components/StepModal.jsx";
import ChartCard from "../components/ChartCard.jsx";
import DashboardTrendChart from "../components/DashboardTrendChart.jsx";
import OrdersCard from "../components/OrdersCard.jsx";
import QuickAdd from "../components/QuickAdd.jsx";
import { rp, fmtQty, fmtJam, fmtJamKerja } from "../lib/format.js";
import { solveMILP, stockStatusClass } from "../lib/optimasi-lp.js";
import { can } from "../lib/roles.js";
import { localYmd } from "../lib/stokjadi.js";
import { PaginatedTable } from "../components/TablePagination.jsx";

const statusOf = (c) =>
  c.expiredQty > 0
    ? ["err", "Ada kedaluwarsa"]
    : c.soon > 0
      ? ["warn", "Segera jual"]
      : c.fresh > 0
        ? ["ok", "Siap jual"]
        : ["warn", "Stok kosong"];

export default function Dashboard({
  params,
  set,
  setParam,
  notify,
  reset,
  goParams,
  goGudang,
  res,
  coverage,
  materials,
  orders,
  requests = [],
  lowStockCount,
  stockValue,
  chartData,
  mode,
  setMode,
  tiles,
  SLIDERS,
  barRow,
  totalUnit,
  deltaStr,
  modalPct,
  onAddLog,
  onAddOrder,
  canResetData,
  canManageSettings,
  plan,
  approved,
  go,
  roleId,
  kasirView = false,
  trx = [],
  sales = [],
  stokJadi = {},
  products = [],
  onUpdateOrderStatus,
  canDeleteData = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  pendingDeleteCount = 0,
  onRequestDelete,
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [paramModalOpen, setParamModalOpen] = useState(false);
  const [draftParams, setDraftParams] = useState(() => ({ ...params }));
  const [paramUpdated, setParamUpdated] = useState(false);

  const openParamPopup = () => {
    setDraftParams({ ...params });
    setParamModalOpen(true);
  };

  const previewRes = useMemo(() => {
    if (!paramModalOpen || !products.length) return res;
    return solveMILP({ ...params, ...draftParams }, materials, products);
  }, [paramModalOpen, draftParams, params, materials, products, res]);

  const simulationRows = products.map((product, index) => ({
    id: product.id || product.name || String(index),
    name: product.name,
    quantity: Math.max(0, Math.round(Number((res.x || [])[index]) || 0)),
  }));
  const totalSimulationUnits = simulationRows.reduce((total, row) => total + row.quantity, 0);
  const maxSimulationUnits = Math.max(1, ...simulationRows.map((row) => row.quantity));

  const applyParamPopup = () => {
    const keys = ["modal", "ovenJam", "mixerJam", "sdmJam", "orderMin"];
    if (setParam) {
      keys.forEach((k) => setParam(k, Number(draftParams[k]) || 0));
    } else if (set) {
      keys.forEach((k) => set(k)({ target: { value: Number(draftParams[k]) || 0 } }));
    }
    setParamModalOpen(false);
    setParamUpdated(true);
    if (notify) notify("Parameter simulasi diterapkan. Hasil rekomendasi di layar diperbarui.");
  };

  if (kasirView) {
    const today = localYmd();
    const todayTrx = trx.filter((t) => t.date === today);
    const todaySales = (sales || []).filter((s) => s.date === today);
    const todaySold = todaySales.reduce((s, x) => s + x.qty, 0);
    const todayRevenue = todayTrx.reduce((sum, t) => sum + t.total, 0);
    const totalFresh = Object.values(stokJadi || {}).reduce((s, c) => s + (c.fresh || 0), 0);
    const totalSoon = Object.values(stokJadi || {}).reduce((s, c) => s + (c.soon || 0), 0);
    const totalExpired = Object.values(stokJadi || {}).reduce((s, c) => s + (c.expiredQty || 0), 0);
    const activeOrders = orders.filter((o) => !["Selesai", "Dibatalkan"].includes(o.status));
    const lowStock = materials.filter((m) => {
      const c = coverage[m.id];
      return c && (c.status === "Kritis" || c.status === "Habis");
    });

    const kasirAlerts = {
      ...(activeOrders.length > 0 ? { Pesanan: `${activeOrders.length} aktif` } : {}),
      ...(totalExpired > 0 || totalSoon > 0 ? { "Stok Barang Jadi": totalExpired > 0 ? `${totalExpired} kedaluwarsa` : `${totalSoon} segera jual` } : {}),
    };

    return (
      <div className="dashboard-page dashboard-kasir-home">
        <div className="page-head">
          <div>
            <h1>Beranda Kasir</h1>
            <div className="sub">Layani transaksi pelanggan, pantau stok roti siap jual, dan kelola pesanan masuk.</div>
          </div>
          <div className="head-actions">
            <QuickAdd materials={materials} onAddLog={onAddLog} onAddOrder={onAddOrder} preset="pesanan" />
            <button type="button" className="primary-btn" onClick={() => go("Kasir POS")}>
              <Icon name="wallet" size={16} /> Buka Kasir POS
            </button>
          </div>
        </div>

        <section className="hero-banner role-kasir">
          <div>
            <span className="hero-eyebrow">Front Office TEFA Bakery</span>
            <h2>Siap melayani penjualan hari ini</h2>
            <p>
              {todayTrx.length > 0
                ? `Sudah tercatat ${todayTrx.length} transaksi (${todaySold} pcs) senilai ${rp(todayRevenue)} hari ini.`
                : "Belum ada transaksi hari ini. Tekan Buka Kasir POS untuk mulai mencatat penjualan."}
            </p>
          </div>
          <div className="hero-actions">
            <button type="button" className="primary-btn big" onClick={() => go("Kasir POS")}>
              <Icon name="wallet" size={18} /> Mulai Transaksi Kasir
            </button>
            <button type="button" className="pill" onClick={() => go("Riwayat Penjualan")}>
              Lihat Riwayat
            </button>
          </div>
        </section>

        {(totalExpired > 0 || totalSoon > 0) && (
          <div className={"alert-strip " + (totalExpired > 0 ? "err" : "warn")}>
            <Icon name="alert" size={18} />
            <div>
              <b>{totalExpired > 0 ? `${totalExpired} pcs roti sudah kedaluwarsa` : `${totalSoon} pcs roti harus segera dijual hari ini`}</b>
              <span>{totalExpired > 0 ? "Pisahkan roti yang lewat masa simpan agar tidak terjual ke pelanggan." : "Tawarkan produk ini terlebih dahulu di etalase."}</span>
            </div>
            <button type="button" className="pill" onClick={() => go("Stok Barang Jadi")}>Cek Stok Roti</button>
          </div>
        )}

        <section className="module-grid four">
          <button type="button" className="card stat stat-clickable green" onClick={() => go("Riwayat Penjualan")}>
            <div className="stat-top">
              <div className="stat-ico"><Icon name="wallet" size={19} /></div>
              <div>
                <div className="stat-title">Omzet Hari Ini</div>
                <div className="stat-sub">{todayTrx.length} transaksi • {todaySold} pcs</div>
              </div>
            </div>
            <div className="stat-val">{rp(todayRevenue)}</div>
            <div className="stat-foot"><span>Lihat riwayat transaksi</span><span className="foot-arrow"><Icon name="arrowR" size={13} /></span></div>
          </button>

          <button type="button" className="card stat stat-clickable" onClick={() => go("Stok Barang Jadi")}>
            <div className="stat-top">
              <div className="stat-ico"><Icon name="bread" size={19} /></div>
              <div>
                <div className="stat-title">Roti Siap Jual</div>
                <div className="stat-sub">Total stok layak jual di etalase</div>
              </div>
            </div>
            <div className="stat-val">{totalFresh}<small> pcs</small></div>
            <div className="stat-foot"><span>Cek masa simpan</span><span className="foot-arrow"><Icon name="arrowR" size={13} /></span></div>
          </button>

          <button type="button" className="card stat stat-clickable" onClick={() => go("Pesanan")}>
            <div className="stat-top">
              <div className="stat-ico"><Icon name="receipt" size={19} /></div>
              <div>
                <div className="stat-title">Pesanan Aktif</div>
                <div className="stat-sub">Menunggu atau sedang diproses</div>
              </div>
            </div>
            <div className="stat-val">{activeOrders.length}<small> pesanan</small></div>
            <div className="stat-foot"><span>Kelola pesanan</span><span className="foot-arrow"><Icon name="arrowR" size={13} /></span></div>
          </button>

          <button type="button" className="card stat stat-clickable" onClick={() => go("Bahan Baku")}>
            <div className="stat-top">
              <div className="stat-ico"><Icon name="box" size={19} /></div>
              <div>
                <div className="stat-title">Bahan Gudang</div>
                <div className="stat-sub">Informasi ketersediaan bahan</div>
              </div>
            </div>
            <div className="stat-val">{lowStock.length > 0 ? `${lowStock.length} kritis` : "Aman"}</div>
            <div className="stat-foot"><span>Lihat bahan baku</span><span className="foot-arrow"><Icon name="arrowR" size={13} /></span></div>
          </button>
        </section>

        <AlurKerja roleId="kasir" go={go} alerts={kasirAlerts} />

        <div className="module-grid two">
          <section className="card">
            <div className="module-card-title">
              <div>
                <h3>Stok Roti Siap Jual</h3>
                <p>Klik Buka Kasir POS untuk melayani pembeli secara langsung.</p>
              </div>
              <button type="button" className="primary-btn" onClick={() => go("Kasir POS")}>
                <Icon name="wallet" size={15} /> Kasir POS
              </button>
            </div>
            <PaginatedTable>
              <table className="data-table" style={{ minWidth: 0 }}>
                <thead><tr><th>Produk</th><th>Siap jual</th><th>Status</th></tr></thead>
                <tbody>
                  {(products || []).map((p) => {
                    const c = (stokJadi || {})[p.id];
                    const [cls, text] = statusOf(c || { expiredQty: 0, soon: 0, fresh: 0, shelf: 0 });
                    return (
                      <tr key={p.id}>
                        <td><b>{p.name.replace("Roti Kering ", "Kue Kering ")}</b><small style={{ display: "block", color: "var(--muted)" }}>{rp(p.price)} / pcs</small></td>
                        <td><b>{c ? c.fresh : 0} pcs</b></td>
                        <td><span className={"chip-status " + cls}><span className="dot"></span>{text}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </PaginatedTable>
          </section>

          <section className="card">
            <div className="module-card-title">
              <div>
                <h3>Transaksi Terbaru</h3>
                <p>Pembayaran terakhir dari Kasir POS.</p>
              </div>
              <button type="button" className="pill" onClick={() => go("Riwayat Penjualan")}>Semua</button>
            </div>
            <PaginatedTable>
              <table className="data-table" style={{ minWidth: 0 }}>
                <thead><tr><th>No. Transaksi</th><th>Total</th><th>Metode</th></tr></thead>
                <tbody>
                  {trx.length === 0 && <tr><td colSpan={3} className="empty-cell">Belum ada transaksi.</td></tr>}
                  {trx.slice(0, 6).map((t) => (
                    <tr key={t.id}>
                      <td><b>{t.id}</b><small style={{ display: "block", color: "var(--muted)" }}>{t.date}</small></td>
                      <td><b>{rp(t.total)}</b></td>
                      <td><span className={"chip-status " + (t.method === "Tunai" ? "ok" : t.method === "QRIS" ? "info" : "warn")}><span className="dot"></span>{t.method}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </PaginatedTable>
          </section>
        </div>

        <DashboardTrendChart
          title="Penjualan 7 Hari Terakhir"
          description="Jumlah roti yang terjual setiap hari."
          records={sales}
          valueOf={(sale) => sale.qty}
        />

        <OrdersCard
          orders={orders}
          materials={materials}
          onAddLog={onAddLog}
          onAddOrder={onAddOrder}
          onUpdateOrderStatus={onUpdateOrderStatus}
        />
      </div>
    );
  }

  const pendingReq = requests.filter((r) => r.status === "Menunggu").length;
  const isPlanApproved = approved && approved.status === "approved";
  const today = localYmd();
  const todayPos = trx.filter((t) => t.date === today);
  const todayPosTotal = todayPos.reduce((s, t) => s + t.total, 0);

  const utamaAlerts = {
    ...(pendingReq > 0 ? { "Pengajuan Bahan": `${pendingReq} menunggu` } : {}),
    ...(!isPlanApproved ? { "Perencanaan Modal": "Belum disetujui" } : {}),
  };

  return (
    <div className="dashboard-page dashboard-admin">
      <div className="page-head">
        <div>
          <h1>Beranda Admin Utama</h1>
          <div className="sub">Pantau modal, setujui rencana produksi & belanja bahan, serta awasi kondisi stok dan penjualan toko.</div>
        </div>
        <div className="head-actions">
          {canManageSettings && (
            <button type="button" className="primary-btn" onClick={openParamPopup}>
              <Icon name="plus" size={14} /> Input Parameter
            </button>
          )}
          <QuickAdd materials={materials} onAddLog={onAddLog} onAddOrder={onAddOrder} preset="semua" />
          {canResetData && (
            <button type="button" className="pill" onClick={() => setConfirmReset(true)} title="Kembalikan data contoh ke kondisi awal">
              <Icon name="refresh" size={14} /> Reset Demo
            </button>
          )}
        </div>
      </div>

      {(pendingReq > 0 || pendingDeleteCount > 0 || !isPlanApproved || lowStockCount > 0) && (
        <div className="action-alerts-grid">
          {pendingDeleteCount > 0 && (
            <div className="alert-strip err">
              <Icon name="trash" size={18} />
              <div>
                <b>{pendingDeleteCount} permintaan hapus data dari Admin Produksi menunggu validasi</b>
                <span>Data tersebut belum benar-benar terhapus sebelum Anda menyetujuinya.</span>
              </div>
              <button type="button" className="primary-btn" onClick={() => go("Validasi Hapus")}>Validasi Sekarang</button>
            </div>
          )}
          {pendingReq > 0 && (
            <div className="alert-strip info">
              <Icon name="receipt" size={18} />
              <div>
                <b>{pendingReq} pengajuan belanja bahan menunggu persetujuan</b>
                <span>Tim dapur membutuhkan persetujuan Anda sebelum membeli bahan.</span>
              </div>
              <button type="button" className="primary-btn" onClick={() => go("Pengajuan Bahan")}>Tinjau</button>
            </div>
          )}
          {!isPlanApproved && (
            <div className="alert-strip warn">
              <Icon name="wallet" size={18} />
              <div>
                <b>Rencana bulanan masih berstatus Draft</b>
                <span>Setujui rencana agar tim Admin Produksi dapat melihat perintah kerja bulanan.</span>
              </div>
              <button type="button" className="primary-btn" onClick={() => go("Perencanaan Modal")}>Buka Rencana</button>
            </div>
          )}
          {lowStockCount > 0 && (
            <div className="alert-strip err">
              <Icon name="box" size={18} />
              <div>
                <b>{lowStockCount} bahan baku kritis / di bawah minimum</b>
                <span>Periksa stok gudang agar proses produksi tidak terhambat.</span>
              </div>
              <button type="button" className="pill" onClick={goGudang}>Cek Gudang</button>
            </div>
          )}
        </div>
      )}

      <section className="stat-grid">
        {can(roleId, "finance.view") && (
          <>
            <button type="button" className="card stat stat-clickable green" onClick={() => go("Optimasi")}>
              <div className="stat-top">
                <div className="stat-ico"><Icon name="coins" size={19} /></div>
                <div>
                  <div className="stat-title">Estimasi Laba Harian</div>
                  <div className="stat-sub">Hasil simulasi produksi optimal</div>
                </div>
              </div>
              <div className="stat-val">{rp(res.profit)}<span className="badge">{deltaStr}</span></div>
              <div className="stat-foot"><span>Lihat rincian simulasi</span><span className="foot-arrow"><Icon name="arrowR" size={13} /></span></div>
            </button>
            <button type="button" className="card stat stat-clickable" onClick={canManageSettings ? openParamPopup : goParams}>
              <div className="stat-top">
                <div className="stat-ico"><Icon name="wallet" size={19} /></div>
                <div>
                  <div className="stat-title">Modal Bahan Harian</div>
                  <div className="stat-sub">Batas belanja bahan baku per hari</div>
                </div>
              </div>
              <div className="stat-val">{rp(params.modal)}<span className="badge">{modalPct}% terpakai</span></div>
              <div className="stat-foot"><span>Ubah parameter simulasi</span><span className="foot-arrow"><Icon name="arrowR" size={13} /></span></div>
            </button>
          </>
        )}
        <button type="button" className="card stat stat-clickable" onClick={goGudang}>
          <div className="stat-top">
            <div className="stat-ico"><Icon name="box" size={19} /></div>
            <div>
              <div className="stat-title">Target Produksi & Stok</div>
              <div className="stat-sub">Kendala utama: {res.bottleneck || "belum ada"}</div>
            </div>
          </div>
          <div className="stat-val">
            {totalUnit.toLocaleString("id-ID")} <small>unit</small>
            <span className="badge">{lowStockCount > 0 ? `${lowStockCount} bahan kritis` : "Stok aman"}</span>
          </div>
          <div className="stat-foot"><span>Nilai gudang {rp(stockValue)}</span><span className="foot-arrow"><Icon name="arrowR" size={13} /></span></div>
        </button>
      </section>

      <AlurKerja roleId={roleId} go={go} alerts={utamaAlerts} />

      <div className="module-grid two">
        {plan && (
          <div className="card">
            <div className="module-card-title">
              <div>
                <h3>Rencana Bulanan</h3>
                <p>Modal {rp(plan.modal)} • proyeksi omzet {rp(plan.monthly.revenue)} • laba {rp(plan.monthly.profit)}</p>
              </div>
              <span className={"chip-status " + (isPlanApproved ? "ok" : "warn")}>
                <span className="dot"></span>{isPlanApproved ? "Disetujui" : "Draft"}
              </span>
            </div>
            <div className="module-actions">
              <button type="button" className="primary-btn" onClick={() => go("Perencanaan Modal")}>
                Kelola Rencana Bulanan <Icon name="arrowR" size={14} />
              </button>
              <button type="button" className="pill" onClick={() => go("Biaya & Kapasitas")}>
                Atur Kapasitas
              </button>
            </div>
          </div>
        )}

        <div className="card">
          <div className="module-card-title">
            <div>
              <h3>Penjualan Kasir Hari Ini</h3>
              <p>Data transaksi nyata yang dicatat oleh Kasir di toko.</p>
            </div>
            <button type="button" className="pill" onClick={() => go("Riwayat Penjualan")}>Detail</button>
          </div>
          <div className="stat-val" style={{ fontSize: 22 }}>
            {rp(todayPosTotal)} <small>({todayPos.length} transaksi)</small>
          </div>
        </div>
      </div>

      <section className="row reco">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Rekomendasi Produksi Harian</h3>
              <div className="sub">Jumlah produk paling menguntungkan sesuai modal, kapasitas alat, dan stok gudang</div>
            </div>
            <div className="right">
              <span className={"chip-status " + (res.status === "Optimal" ? "ok" : "err")}>
                <span className="dot"></span>{res.status === "Optimal" ? "Optimal" : "Perlu Penyesuaian"}
              </span>
            </div>
          </div>
          <div className="tile-grid">
            {tiles.map((t, i) => (
              <div className="tile" key={i}>
                <div className="tile-top">
                  <div className="tile-ico" style={{ background: t.tint }}><Icon name={t.icon} size={16} /></div>
                  <div className="tile-name">{t.name}</div>
                </div>
                {t.val ? (
                  <div className="tile-val">{t.val}</div>
                ) : (
                  <div className="tile-val">{t.qty.toLocaleString("id-ID")} <small>unit</small></div>
                )}
                <div className="tile-sub">{t.sub}</div>
                <span className={"tile-status " + t.st[0]}>{t.st[1]}</span>
              </div>
            ))}
          </div>
          {res.stockConstrained && res.status === "Optimal" && (
            <div className="infeasible" style={{ background: "var(--amber-soft)", color: "var(--amber)" }}>
              Stok gudang membatasi produksi ({res.bottleneck} {res.bottleneckPct}%). Tambah stok bahan agar target bisa naik.
            </div>
          )}
          {res.status !== "Optimal" && (
            <div className="infeasible">{res.reason || "Target pesanan minimum belum terpenuhi. Kurangi pesanan khusus atau tambah modal & kapasitas."}</div>
          )}
        </div>
        <ChartCard data={chartData} mode={mode} setMode={setMode} />
      </section>

      <div className="card">
        <div className="card-head">
          <div>
            <h3>Ketahanan Stok Bahan Baku</h3>
            <div className="sub">Perkiraan berapa hari stok bertahan berdasarkan rencana produksi harian, beserta saran belanja untuk 7 hari.</div>
          </div>
          <div className="right">
            <span className={"chip-status " + (lowStockCount > 0 ? "warn" : "ok")}>
              <span className="dot"></span>{lowStockCount > 0 ? `${lowStockCount} perlu restock` : "Semua aman"}
            </span>
            <button type="button" className="pill" onClick={goGudang}>Buka Gudang <Icon name="arrowR" size={13} /></button>
          </div>
        </div>
        <PaginatedTable>
          <table className="data-table">
            <thead><tr><th>Bahan</th><th>Sisa Stok</th><th>Pakai / Hari</th><th>Tahan</th><th>Status</th><th>Saran Beli (7 Hari)</th></tr></thead>
            <tbody>
              {materials.map((m) => {
                const c = coverage[m.id] || { need: 0, left: m.stock, daysLabel: "Belum terpakai", suggest7: 0, status: "Aman" };
                return (
                  <tr key={m.id}>
                    <td><b>{m.name}</b><small style={{ display: "block", color: "var(--muted)", marginTop: 3 }}>{rp(m.price || 0)} / {m.unit}</small></td>
                    <td><b>{fmtQty(c.left)} {m.unit}</b></td>
                    <td>{fmtQty(c.need)} {m.unit}</td>
                    <td><b>{c.daysLabel}</b> {c.daysLabel !== "Belum terpakai" ? "hari" : ""}</td>
                    <td><span className={"st " + stockStatusClass(c.status)}><span className="dot"></span>{c.status}</span></td>
                    <td>
                      {c.suggest7 > 0.05 ? (
                        <b>{fmtQty(Math.ceil(c.suggest7 * 10) / 10)} {m.unit}</b>
                      ) : (
                        <span style={{ color: "var(--faint)" }}>Cukup</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PaginatedTable>
      </div>

      <section className="row param" id="parameter">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Simulasi Parameter Harian</h3>
              <div className="sub">{canManageSettings ? "Gunakan tombol Input Parameter di pojok kanan atas untuk mengubah modal, kapasitas alat, atau pesanan khusus." : "Parameter dikelola oleh Admin Utama."}</div>
            </div>
            <div className="right">
              <span className="chip-status ok"><span className="dot"></span>Live</span>
            </div>
          </div>
          {paramUpdated && (
            <div className="result-flash" style={{ marginBottom: 14 }}>
              <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />Hasil simulasi di layar telah diperbarui ({res.status} • Laba {rp(res.profit)}).</span>
              <button type="button" className="text-btn" onClick={() => setParamUpdated(false)}>Tutup</button>
            </div>
          )}
          <div className="popup-summary-grid">
            {SLIDERS.map((s) => (
              <div className="popup-summary-item" key={s.k}>
                <span>{s.label}</span>
                <strong>{s.fmt(params[s.k])}</strong>
              </div>
            ))}
          </div>
          <div className="formula">
            <b>Cara kerja simulasi:</b> Sistem mencari kombinasi Roti Manis, Roti Tawar, dan Bagelan dengan laba tertinggi tanpa melebihi modal, jam oven, mixer, SDM, dan stok bahan di gudang.
          </div>
          <div className="dashboard-simulation-plan">
            <div className="dashboard-simulation-plan-head">
              <strong>Target produksi harian</strong>
              <span className={"chip-status " + (res.status === "Optimal" ? "ok" : "warn")}>
                <span className="dot"></span>{res.status === "Optimal" ? "Rencana optimal" : "Perlu penyesuaian"}
              </span>
            </div>
            <div className="dashboard-simulation-products">
              {simulationRows.length > 0 ? simulationRows.map((row) => (
                <div className="dashboard-simulation-product" key={row.id}>
                  <span>{row.name}</span>
                  <div className="dashboard-simulation-track" aria-hidden="true">
                    <div style={{ width: `${(row.quantity / maxSimulationUnits) * 100}%` }} />
                  </div>
                  <strong>{row.quantity.toLocaleString("id-ID")} unit</strong>
                </div>
              )) : (
                <div className="dashboard-simulation-empty">Data produk belum tersedia.</div>
              )}
            </div>
            <div className="dashboard-simulation-summary">
              <div><span>Total produksi</span><strong>{totalSimulationUnits.toLocaleString("id-ID")} unit</strong></div>
              <div><span>Estimasi laba harian</span><strong>{rp(res.profit)}</strong></div>
              <div><span>Kendala utama</span><strong>{res.bottleneck || "Belum ada"}</strong></div>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Pemakaian Kapasitas & Sisa Bahan</h3>
              <div className="sub">Beban kerja dan perkiraan sisa stok setelah target harian dijalankan</div>
            </div>
            <div className="right"><button type="button" className="pill" onClick={goGudang}>Kelola Stok</button></div>
          </div>
          <div className="bars">
            {barRow("Modal Bahan Baku", res.used.modal, params.modal, true)}
            {barRow("Kapasitas Oven", res.used.oven, res.caps.oven)}
            {barRow("Kapasitas Mixer", res.used.mixer, res.caps.mixer)}
            {barRow("Kapasitas SDM", res.used.sdm, res.caps.sdm)}
          </div>
          <div className="divider"></div>
          <div className="btop">
            <span style={{ fontWeight: 700 }}>Perkiraan sisa stok setelah produksi</span>
            <em>Kendala utama: {res.bottleneck} ({res.bottleneckPct}%)</em>
          </div>
          <div className="chips2">
            {materials.map((m) => {
              const awal = m.stock + (res.usage[m.id] || 0);
              const left = Math.max(0, res.remain[m.id] ?? m.stock);
              const p2 = awal > 0 ? (left / awal) * 100 : 100;
              const c = coverage[m.id];
              return (
                <div className="chip" key={m.id}>
                  <div className="cname">
                    <span>{m.name}</span>
                    <em>{fmtQty(left)} {m.unit}</em>
                  </div>
                  <div className="ctrack">
                    <div
                      className="cfill"
                      style={{
                        width: Math.min(100, Math.max(0, p2)) + "%",
                        background: c && (c.status === "Kritis" || c.status === "Habis") ? "#DC2626" : p2 < 25 ? "#F59E0B" : "var(--green)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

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

      {paramModalOpen && (
        <StepModal
          title="Simulasi Parameter Harian"
          desc="Ubah modal, kapasitas, dan pesanan khusus, lalu tampilkan hasilnya di layar."
          icon="sliders"
          submitLabel="Terapkan & Tampilkan Hasil"
          onSubmit={applyParamPopup}
          onClose={() => setParamModalOpen(false)}
          steps={[
            {
              title: "Modal & Pesanan",
              subtitle: "Tentukan batas modal harian bahan baku dan target pesanan khusus Roti Manis.",
              valid: Number(draftParams.modal) >= 0 && Number(draftParams.orderMin) >= 0,
              invalidMsg: "Modal dan pesanan minimum tidak boleh negatif.",
              content: (
                <>
                  <div>
                    <label>Modal Bahan Baku Harian (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      step="50000"
                      value={draftParams.modal ?? 0}
                      onChange={(e) => setDraftParams((d) => ({ ...d, modal: Number(e.target.value) }))}
                    />
                    <input
                      type="range"
                      min="250000"
                      max="2000000"
                      step="50000"
                      value={Math.min(2000000, Math.max(250000, Number(draftParams.modal) || 0))}
                      onChange={(e) => setDraftParams((d) => ({ ...d, modal: Number(e.target.value) }))}
                      style={{ marginTop: 6 }}
                    />
                  </div>
                  <div>
                    <label>Pesanan Khusus Roti Manis Minimum (unit)</label>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      value={draftParams.orderMin ?? 0}
                      onChange={(e) => setDraftParams((d) => ({ ...d, orderMin: Number(e.target.value) }))}
                    />
                  </div>
                </>
              ),
            },
            {
              title: "Kapasitas Alat & SDM",
              subtitle: "Atur jam kerja maksimal oven, mixer, dan tenaga kerja per hari.",
              valid: Number(draftParams.ovenJam) > 0 && Number(draftParams.mixerJam) > 0 && Number(draftParams.sdmJam) > 0,
              invalidMsg: "Kapasitas oven, mixer, dan SDM harus lebih dari nol.",
              content: (
                <div className="plan-row3">
                  <div>
                    <label>Oven (jam/hari)</label>
                    <input
                      type="number"
                      min="1"
                      max="24"
                      step="0.5"
                      value={draftParams.ovenJam ?? 8}
                      onChange={(e) => setDraftParams((d) => ({ ...d, ovenJam: Number(e.target.value) }))}
                    />
                    <small style={{ color: "var(--muted)", display: "block", marginTop: 4 }}>{fmtJam(draftParams.ovenJam || 0)}</small>
                  </div>
                  <div>
                    <label>Mixer (jam/hari)</label>
                    <input
                      type="number"
                      min="1"
                      max="24"
                      step="0.5"
                      value={draftParams.mixerJam ?? 4}
                      onChange={(e) => setDraftParams((d) => ({ ...d, mixerJam: Number(e.target.value) }))}
                    />
                    <small style={{ color: "var(--muted)", display: "block", marginTop: 4 }}>{fmtJam(draftParams.mixerJam || 0)}</small>
                  </div>
                  <div>
                    <label>SDM (jam kerja/hari)</label>
                    <input
                      type="number"
                      min="1"
                      max="48"
                      step="1"
                      value={draftParams.sdmJam ?? 16}
                      onChange={(e) => setDraftParams((d) => ({ ...d, sdmJam: Number(e.target.value) }))}
                    />
                    <small style={{ color: "var(--muted)", display: "block", marginTop: 4 }}>{fmtJamKerja(draftParams.sdmJam || 0)}</small>
                  </div>
                </div>
              ),
            },
            {
              title: "Pratinjau Hasil",
              subtitle: "Berikut hasil perhitungan sistem berdasarkan input Anda. Klik Terapkan untuk menampilkan di layar.",
              valid: true,
              content: (
                <div className="step-preview-box">
                  <div className="confirm-details">
                    <div className="confirm-detail-row"><span>Status Solver</span><b style={{ color: previewRes.status === "Optimal" ? "var(--green-text)" : "var(--red)" }}>{previewRes.status}</b></div>
                    <div className="confirm-detail-row"><span>Estimasi Laba Harian</span><b>{rp(previewRes.profit)}</b></div>
                    <div className="confirm-detail-row"><span>Estimasi Pendapatan</span><b>{rp(previewRes.revenue)}</b></div>
                    <div className="confirm-detail-row"><span>Total Produksi</span><b>{(previewRes.x || []).reduce((a, b) => a + b, 0).toLocaleString("id-ID")} unit</b></div>
                    <div className="confirm-detail-row"><span>Kendala Utama</span><b>{previewRes.bottleneck} ({previewRes.bottleneckPct}%)</b></div>
                  </div>
                  {previewRes.status !== "Optimal" && (
                    <div className="infeasible" style={{ marginTop: 0 }}>{previewRes.reason}</div>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {confirmReset && (
        <ConfirmModal
          title="Reset Semua Data ke Awal?"
          message="Seluruh transaksi kasir, realisasi produksi, stok, dan pesanan yang baru ditambahkan akan dikembalikan ke data simulasi awal."
          tone="danger"
          icon="refresh"
          confirmLabel="Ya, Reset Data"
          onConfirm={() => {
            setConfirmReset(false);
            reset();
          }}
          onCancel={() => setConfirmReset(false)}
        />
      )}
    </div>
  );
}
