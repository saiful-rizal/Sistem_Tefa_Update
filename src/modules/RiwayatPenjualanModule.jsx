import React, { useState, useMemo } from "react";
import Icon from "../components/Icon.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { rp } from "../lib/format.js";
import { PAY_METHODS, summarize, hhmm, ymd } from "../lib/pos.js";

export default function RiwayatPenjualanModule({ trx, products }) {
  const [dateFrom, setDateFrom] = useState(ymd());
  const [dateTo, setDateTo] = useState(ymd());
  const [method, setMethod] = useState("Semua");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");
  const shortName = (n) => n.replace("Roti Kering ", "Kue Kering ");

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trx
      .filter((t) => {
        if (dateFrom && t.date < dateFrom) return false;
        if (dateTo && t.date > dateTo) return false;
        if (method !== "Semua" && t.method !== method) return false;
        if (!q) return true;
        const itemsText = (t.items || []).map((i) => `${i.qty}x ${i.name}`).join(" ");
        return `${t.id} ${t.date} ${t.method} ${t.ref || ""} ${t.by || ""} ${itemsText}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (sort === "oldest") return (a.ts || a.date).localeCompare(b.ts || b.date);
        if (sort === "total_desc") return Number(b.total) - Number(a.total);
        if (sort === "total_asc") return Number(a.total) - Number(b.total);
        return (b.ts || b.date).localeCompare(a.ts || a.date);
      });
  }, [trx, dateFrom, dateTo, method, search, sort]);

  const sum = useMemo(() => summarize(list), [list]);
  const recap = Object.entries(sum.byProduct);
  const pg = usePagination(list, 100);

  return (
    <>
      <div className="pos-summary">
        <div className="card metric-card"><div className="metric-label">Total penjualan</div><div className="metric-value">{rp(sum.total)}</div><div className="metric-note">{sum.count} transaksi</div></div>
        <div className="card metric-card"><div className="metric-label">Produk terjual</div><div className="metric-value">{sum.items}<small> pcs</small></div><div className="metric-note">sesuai filter</div></div>
        {PAY_METHODS.map((m) => (<div className="card metric-card" key={m.id}><div className="metric-label">{m.label}</div><div className="metric-value">{rp(sum.byMethod[m.id] || 0)}</div><div className="metric-note">sesuai filter</div></div>))}
      </div>

      <section className="card">
        <div className="module-card-title"><div><h3>Cari &amp; Filter</h3><p>Hasil otomatis berubah saat mengetik atau memilih rentang tanggal, metode, dan urutan.</p></div></div>
        <div className="filter-row" style={{ alignItems: "flex-end", flexWrap: "wrap", gap: 10 }}>
          <div className="gudang-form" style={{ flex: 1, minWidth: 210 }}>
            <div>
              <label>Cari Transaksi</label>
              <div style={{ position: "relative" }}>
                <Icon
                  name="search"
                  size={15}
                  style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)", pointerEvents: "none" }}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); pg.resetPage(); }}
                  placeholder="No. transaksi, produk, referensi, kasir..."
                  style={{ paddingLeft: 36 }}
                />
              </div>
            </div>
          </div>
          <div className="gudang-form"><div><label>Dari Tanggal</label><input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); pg.resetPage(); }} /></div></div>
          <div className="gudang-form"><div><label>Sampai Tanggal</label><input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); pg.resetPage(); }} /></div></div>
          <div className="gudang-form"><div><label>Metode</label><select value={method} onChange={(e) => { setMethod(e.target.value); pg.resetPage(); }}><option>Semua</option>{PAY_METHODS.map((m) => <option key={m.id}>{m.id}</option>)}</select></div></div>
          <div className="gudang-form">
            <div>
              <label>Urutkan</label>
              <select value={sort} onChange={(e) => { setSort(e.target.value); pg.resetPage(); }}>
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
                <option value="total_desc">Total terbesar</option>
                <option value="total_asc">Total terkecil</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            className="pill"
            onClick={() => {
              setDateFrom("");
              setDateTo("");
              setMethod("Semua");
              setSearch("");
              setSort("newest");
              pg.resetPage();
            }}
          >
            Tampilkan semua
          </button>
        </div>
      </section>

      <section className="card">
        <div className="module-card-title"><div><h3>Rekap per produk</h3><p>Jumlah dan nilai penjualan tiap produk.</p></div></div>
        <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Produk</th><th>Harga</th><th>Terjual</th><th>Nilai</th></tr></thead>
          <tbody>
            {recap.length === 0 && <tr><td colSpan={4} className="empty-cell">Belum ada penjualan pada filter ini.</td></tr>}
            {products.filter((p) => sum.byProduct[p.id]).map((p) => (<tr key={p.id}><td><b>{shortName(p.name)}</b></td><td>{rp(p.price)}</td><td>{sum.byProduct[p.id].qty} pcs</td><td><b>{rp(sum.byProduct[p.id].total)}</b></td></tr>))}
          </tbody>
        </table></PaginatedTable>
      </section>

      <section className="card">
        <div className="module-card-title"><div><h3>Daftar transaksi</h3><p>{list.length} transaksi sesuai filter.</p></div></div>
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Tanggal</th><th>Jam</th><th>No. transaksi</th><th>Barang</th><th>Total</th><th>Metode</th><th>Referensi</th><th>Kasir</th></tr></thead>
          <tbody>
            {pg.paged.length === 0 && <tr><td colSpan={8} className="empty-cell">{trx.length === 0 ? "Belum ada transaksi." : "Tidak ada transaksi yang cocok."}</td></tr>}
            {pg.paged.map((t) => (
              <tr key={t.id}><td>{t.date}</td><td>{hhmm(t.ts)}</td><td><b>{t.id}</b></td><td>{t.items.map((i) => `${i.qty}× ${shortName(i.name)}`).join(", ")}</td><td><b>{rp(t.total)}</b></td><td>{t.method}</td><td>{t.ref || "-"}</td><td>{t.by}</td></tr>
            ))}
          </tbody>
        </table></PaginatedTable>
        <TablePagination
          page={pg.page}
          totalPages={pg.totalPages}
          total={pg.total}
          pageSize={pg.pageSize}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
          pageSizes={[5, 10, 20, 50]}
        />
      </section>
    </>
  );
}
