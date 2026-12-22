import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import { RingProgress } from "../components/RingProgress.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { localYmd } from "../lib/stokjadi.js";

export default function LaporanProduksiModule({ approved, realisasi, products }) {
  const [search, setSearch] = useState("");
  const [rejectFilter, setRejectFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("newest");
  const snap = approved && approved.status === "approved" ? approved.snapshot : null;
  const approvedDate = snap ? new Date(approved.approvedAt) : null;
  const since = approvedDate && !Number.isNaN(approvedDate.getTime()) ? localYmd(approvedDate) : "0000";
  const rows = realisasi.filter((r) => r.date >= since);
  const tot = { reject: rows.reduce((sum, row) => sum + (Number(row.reject) || 0), 0) };
  const target = products.map((_, index) => (snap ? snap.monthly[`x${index + 1}`] || 0 : 0));
  const done = products.map((_, index) => rows.reduce((sum, row) => sum + (Number(row[`x${index + 1}`]) || 0), 0));
  const jadi = done.reduce((s, x) => s + x, 0);
  const rejectPct = jadi + tot.reject > 0 ? Math.round((tot.reject / (jadi + tot.reject)) * 100) : 0;

  const filteredRows = rows
    .filter((r) => {
      const q = search.trim().toLowerCase();
      const matchF =
        rejectFilter === "all" ||
        (rejectFilter === "reject" && Number(r.reject) > 0) ||
        (rejectFilter === "clean" && Number(r.reject) <= 0);
      const matchFrom = !dateFrom || r.date >= dateFrom;
      const matchTo = !dateTo || r.date <= dateTo;
      const matchQ = !q || `${r.date} ${r.day || ""} ${r.by || ""} ${r.note || ""}`.toLowerCase().includes(q);
      return matchF && matchFrom && matchTo && matchQ;
    })
    .sort((a, b) => {
      if (sort === "oldest") return a.date.localeCompare(b.date);
      if (sort === "reject_desc") return Number(b.reject) - Number(a.reject);
      return b.date.localeCompare(a.date);
    });
  const pg = usePagination(filteredRows, 100);

  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Laporan produksi</div><div className="metric-value">{rows.length}</div><div className="metric-note">sejak rencana disetujui</div></div>
        <div className="card metric-card"><div className="metric-label">Unit jadi</div><div className="metric-value">{jadi.toLocaleString("id-ID")}</div><div className="metric-note">semua produk</div></div>
        <div className="card metric-card"><div className="metric-label">Reject</div><div className="metric-value">{tot.reject}</div><div className="metric-note">{rejectPct}% dari total</div></div>
        <div className="card metric-card"><div className="metric-label">Rencana</div><div className="metric-value" style={{ fontSize: 18 }}>{snap ? "Disetujui" : "Belum ada"}</div></div>
      </div>

      <div className="card">
        <div className="module-card-title" style={{ marginBottom: 12 }}>
          <div>
            <h3>Capaian vs target bulanan</h3>
            <p>{snap ? `Dihitung sejak rencana disetujui (${new Date(approved.approvedAt).toLocaleDateString("id-ID")}).` : "Belum ada rencana bulanan yang disetujui."}</p>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#157347", display: "inline-block" }} />
              Realisasi
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#E2E8F0", display: "inline-block" }} />
              Sisa Target
            </span>
            <button type="button" className="pill" onClick={() => window.print()}><Icon name="download" size={13} /> Cetak</button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          {products.map((p, i) => {
            const pct = target[i] > 0 ? Math.min(100, Math.round((done[i] / target[i]) * 100)) : 0;
            return (
              <div
                key={p.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  border: "1px solid var(--line)",
                  borderRadius: 12,
                  background: "#FAFCFB",
                }}
              >
                <RingProgress pct={pct} label={p.name} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)", lineHeight: 1.25 }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                    {done[i].toLocaleString("id-ID")} / {target[i].toLocaleString("id-ID")} unit
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Rincian realisasi harian</h3></div></div>
        <TableToolbar
          search={search}
          onSearch={(v) => { setSearch(v); pg.resetPage(); }}
          placeholder="Cari tanggal, petugas, atau catatan..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); pg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); pg.resetPage(); }}
          filter={rejectFilter}
          onFilter={(v) => { setRejectFilter(v); pg.resetPage(); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "clean", label: "Tanpa Reject" },
            { value: "reject", label: "Ada Reject" },
          ]}
          sort={sort}
          onSort={(v) => { setSort(v); pg.resetPage(); }}
          sorts={[
            { value: "newest", label: "Terbaru" },
            { value: "oldest", label: "Terlama" },
            { value: "reject_desc", label: "Reject terbanyak" },
          ]}
          total={rows.length}
          shown={filteredRows.length}
        />
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Tanggal</th><th>Dicatat oleh</th>{products.map((product) => <th key={product.id}>{product.name}</th>)}<th>Reject</th><th>Catatan</th></tr></thead>
          <tbody>
            {pg.paged.length === 0 && <tr><td colSpan={products.length + 4} style={{ textAlign: "center", color: "var(--faint)" }}>{rows.length === 0 ? "Belum ada realisasi." : "Tidak ada data yang cocok."}</td></tr>}
            {pg.paged.map((r) => (<tr key={r.id}><td>{r.date} <small>{r.day}</small></td><td>{r.by}</td>{products.map((product, index) => <td key={product.id}>{r[`x${index + 1}`] || 0}</td>)}<td>{r.reject}</td><td>{r.note}</td></tr>))}
          </tbody>
        </table></PaginatedTable>
        <TablePagination
          page={pg.page}
          totalPages={pg.totalPages}
          total={pg.total}
          pageSize={pg.pageSize}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
        />
      </div>
    </>
  );
}
