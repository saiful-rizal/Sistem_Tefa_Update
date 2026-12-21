import React from "react";
import Icon from "../components/Icon.jsx";
import { rp } from "../lib/format.js";
import { PAY_METHODS } from "../lib/pos.js";
import { PaginatedTable } from "../components/TablePagination.jsx";

function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LaporanModule({ res, materials = [], stockValue, trx = [], posSummary, notify }) {
  const pos = posSummary;
  const margin = res.revenue > 0 ? Math.round((res.profit / res.revenue) * 100) : 0;

  const handleExport = (kind) => {
    if (kind === "trx") {
      const rows = [["ID", "Tanggal", "Total", "Metode", "Kasir"], ...trx.map((t) => [t.id, t.date, t.total, t.method, t.by])];
      downloadCsv("laporan-penjualan-tefa.csv", rows);
      if (notify) notify("File CSV rekap penjualan kasir diunduh.");
    } else if (kind === "bahan") {
      const rows = [["Kode", "Nama Bahan", "Stok", "Satuan", "Harga", "Nilai"], ...materials.map((m) => [m.id, m.name, m.stock, m.unit, m.price, (m.stock || 0) * (m.price || 0)])];
      downloadCsv("rekap-stok-bahan-tefa.csv", rows);
      if (notify) notify("File CSV rekap bahan baku diunduh.");
    } else {
      window.print();
      if (notify) notify("Dialog cetak / simpan PDF dibuka.");
    }
  };

  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Proyeksi Pendapatan</div><div className="metric-value">{rp(res.revenue)}</div><div className="metric-note">Estimasi harian optimal</div></div>
        <div className="card metric-card"><div className="metric-label">Proyeksi Laba Bersih</div><div className="metric-value" style={{ color: "var(--green-text)" }}>{rp(res.profit)}</div><div className="metric-note">Setelah dikurangi HPP</div></div>
        <div className="card metric-card"><div className="metric-label">Margin Laba</div><div className="metric-value">{margin}%</div><div className="metric-note">Rata-rata dari simulasi</div></div>
        <div className="card metric-card">
          <div className="metric-label">Nilai Stok Gudang</div>
          <div className="metric-value">{rp(stockValue || 0)}</div>
          <div className="metric-note">Kendala: {res.bottleneck} ({res.bottleneckPct}%)</div>
        </div>
      </div>

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title">
            <div><h3>Pemasukan Nyata Kasir POS</h3><p>Total penjualan yang benar-benar tercatat dari Kasir ({pos.count} transaksi).</p></div>
          </div>
          <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
            <thead><tr><th>Metode Pembayaran</th><th>Transaksi</th><th>Total Pemasukan</th></tr></thead>
            <tbody>
              {PAY_METHODS.map((m) => (
                <tr key={m.id}>
                  <td><b>{m.label}</b></td>
                  <td>{pos.byMethodCount[m.id] || 0}</td>
                  <td>{rp(pos.byMethod[m.id] || 0)}</td>
                </tr>
              ))}
              <tr><td><b>Total Keseluruhan</b></td><td><b>{pos.count}</b></td><td><b>{rp(pos.total)}</b></td></tr>
            </tbody>
          </table></PaginatedTable>
        </div>

        <div className="card">
          <div className="module-card-title">
            <div><h3>Unduh & Cetak Laporan</h3><p>Ekspor data ke file CSV (Excel) atau cetak laporan PDF.</p></div>
          </div>
          <div className="module-list">
            {[
              { key: "print", title: "Laporan Ringkas (PDF / Cetak)", sub: "Cetak tampilan laporan keuangan saat ini" },
              { key: "trx", title: "Rekap Transaksi Kasir (CSV)", sub: `${trx.length} transaksi penjualan POS` },
              { key: "bahan", title: "Rekap Nilai Bahan Baku (CSV)", sub: `${materials.length} jenis bahan baku di gudang` },
            ].map((x) => (
              <div className="module-list-row" key={x.key}>
                <div className="row-icon"><Icon name="doc" size={16} /></div>
                <div className="row-main"><strong>{x.title}</strong><span>{x.sub}</span></div>
                <button type="button" className="pill" onClick={() => handleExport(x.key)}><Icon name="download" size={13} /> Unduh</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
