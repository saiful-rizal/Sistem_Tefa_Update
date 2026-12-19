import React from "react";
import Icon from "../components/Icon.jsx";

export default function LaporanProduksiModule({ approved, realisasi, products }) {
  const snap = approved && approved.status === "approved" ? approved.snapshot : null;
  const since = snap ? new Date(approved.approvedAt).toISOString().slice(0, 10) : "0000";
  const rows = realisasi.filter((r) => r.date >= since);
  const tot = { reject: rows.reduce((sum, row) => sum + (Number(row.reject) || 0), 0) };
  const target = products.map((_, index) => snap ? snap.monthly[`x${index + 1}`] || 0 : 0);
  const done = products.map((_, index) => rows.reduce((sum, row) => sum + (Number(row[`x${index + 1}`]) || 0), 0));
  const jadi = done.reduce((s, x) => s + x, 0);
  const rejectPct = jadi + tot.reject > 0 ? Math.round((tot.reject / (jadi + tot.reject)) * 100) : 0;
  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Laporan produksi</div><div className="metric-value">{rows.length}</div><div className="metric-note">sejak rencana disetujui</div></div>
        <div className="card metric-card"><div className="metric-label">Unit jadi</div><div className="metric-value">{jadi.toLocaleString("id-ID")}</div><div className="metric-note">semua produk</div></div>
        <div className="card metric-card"><div className="metric-label">Reject</div><div className="metric-value">{tot.reject}</div><div className="metric-note">{rejectPct}% dari total</div></div>
        <div className="card metric-card"><div className="metric-label">Rencana</div><div className="metric-value" style={{ fontSize: 18 }}>{snap ? "Disetujui" : "Belum ada"}</div></div>
      </div>
      <div className="card">
        <div className="module-card-title"><div><h3>Capaian vs target bulanan</h3></div><button className="pill" onClick={() => window.print()}><Icon name="download" size={13} /> Cetak</button></div>
        {products.map((p, i) => { const pct = target[i] > 0 ? Math.min(100, (done[i] / target[i]) * 100) : 0; return (
          <div className="progress-item" key={p.id}><div className="progress-label"><span>{p.name}</span><span>{done[i]} / {target[i]} unit ({Math.round(pct)}%)</span></div><div className="track"><div className="fill" style={{ width: pct + "%" }} /></div></div>); })}
      </div>
      <div className="card">
        <div className="module-card-title"><div><h3>Rincian realisasi harian</h3></div></div>
        <div className="data-table-wrap"><table className="data-table">
          <thead><tr><th>Tanggal</th><th>Dicatat oleh</th>{products.map((product) => <th key={product.id}>{product.name}</th>)}<th>Reject</th><th>Catatan</th></tr></thead>
          <tbody>{rows.length === 0 && <tr><td colSpan={products.length + 4} style={{ textAlign: "center", color: "var(--faint)" }}>Belum ada realisasi.</td></tr>}
            {rows.map((r) => (<tr key={r.id}><td>{r.date} <small>{r.day}</small></td><td>{r.by}</td>{products.map((product, index) => <td key={product.id}>{r[`x${index + 1}`] || 0}</td>)}<td>{r.reject}</td><td>{r.note}</td></tr>))}</tbody>
        </table></div>
      </div>
    </>
  );
}
