import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import StepModal from "../components/StepModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { rp, fmtQty } from "../lib/format.js";

export default function BarangMasukModule({ materials, logs, plan, onAddLog, inputSignal = 0 }) {
  const [openMasuk, setOpenMasuk] = useState(false);
  const [initialStep, setInitialStep] = useState(0);
  const [f, setF] = useState({ materialId: materials[0] ? materials[0].id : "", qty: "", note: "" });
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const [search, setSearch] = useState("");
  const [matFilter, setMatFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("newest");
  const lastSignal = useRef(0);

  const mat = (id) => materials.find((m) => m.id === id) || { name: id, unit: "", stock: 0 };
  const masuk = logs.filter((l) => l.type === "Masuk");
  const filteredMasuk = masuk
    .filter((l) => {
      const m = mat(l.materialId);
      const q = search.trim().toLowerCase();
      const matchF = matFilter === "all" || l.materialId === matFilter;
      const matchFrom = !dateFrom || l.date >= dateFrom;
      const matchTo = !dateTo || l.date <= dateTo;
      const matchQ = !q || `${l.date} ${l.id} ${m.name} ${l.by || ""} ${l.note || ""}`.toLowerCase().includes(q);
      return matchF && matchFrom && matchTo && matchQ;
    })
    .sort((a, b) => {
      if (sort === "oldest") return a.date.localeCompare(b.date);
      if (sort === "qty_desc") return Number(b.qty) - Number(a.qty);
      if (sort === "qty_asc") return Number(a.qty) - Number(b.qty);
      return b.date.localeCompare(a.date);
    });
  const pg = usePagination(filteredMasuk, 100);
  const saran = (plan && plan.shopping ? plan.shopping : []).filter((s) => s.buy > 0);

  const openBlank = () => {
    setF({ materialId: materials[0] ? materials[0].id : "", qty: "", note: "" });
    setInitialStep(0);
    setOpenMasuk(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      openBlank();
    }
  }, [inputSignal]);

  const openFromSaran = (s) => {
    setF({ materialId: s.id, qty: String(s.buy), note: "Sesuai rencana bulanan" });
    setInitialStep(1);
    setOpenMasuk(true);
  };

  const curMat = mat(f.materialId);
  const qtyNum = Number(f.qty);
  const step1Valid = Boolean(f.materialId);
  const step2Valid = Number.isFinite(qtyNum) && qtyNum > 0;
  const projected = Math.round(((curMat.stock || 0) + (qtyNum || 0)) * 100) / 100;

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}

      <div className="card">
        <div className="module-card-title"><div><h3>Saran dari rencana bulanan</h3><p>Kekurangan bahan menurut Perencanaan Modal. Klik untuk langsung membuka popup terisi, atau gunakan <b>Barang Masuk</b> di pojok kanan atas.</p></div></div>
        {saran.length === 0 ? <div className="formula" style={{ marginTop: 0 }}>Stok sudah cukup untuk rencana bulan ini. Total transaksi barang masuk: <b>{masuk.length}</b>.</div> : (
          <div className="module-list">{saran.map((s) => (
            <div className="module-list-row" key={s.id}>
              <div className="row-main"><strong>{s.name}: {fmtQty(s.buy)} {s.unit}</strong><span>{rp(s.cost)} • {s.freq}</span></div>
              <button type="button" className="pill" onClick={() => openFromSaran(s)}><Icon name="plus" size={13} /> Input</button>
            </div>))}</div>
        )}
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Riwayat barang masuk</h3><p>{masuk.length} transaksi.</p></div></div>
        <TableToolbar
          search={search}
          onSearch={(v) => { setSearch(v); pg.resetPage(); }}
          placeholder="Cari tanggal, bahan, kode, atau keterangan..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); pg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); pg.resetPage(); }}
          filter={matFilter}
          onFilter={(v) => { setMatFilter(v); pg.resetPage(); }}
          filterLabel="Bahan"
          filters={[{ value: "all", label: "Semua bahan" }, ...materials.map((m) => ({ value: m.id, label: m.name }))]}
          sort={sort}
          onSort={(v) => { setSort(v); pg.resetPage(); }}
          sorts={[
            { value: "newest", label: "Terbaru" },
            { value: "oldest", label: "Terlama" },
            { value: "qty_desc", label: "Jumlah terbanyak" },
            { value: "qty_asc", label: "Jumlah terkecil" },
          ]}
          total={masuk.length}
          shown={filteredMasuk.length}
        />
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Tanggal</th><th>Bahan</th><th>Jumlah</th><th>Pencatat</th><th>Keterangan</th></tr></thead>
          <tbody>{pg.paged.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--faint)" }}>{masuk.length === 0 ? "Belum ada barang masuk." : "Tidak ada data yang cocok."}</td></tr>}
            {pg.paged.map((l) => (<tr key={l.id}><td>{l.date}</td><td><b>{mat(l.materialId).name}</b><small style={{ display: "block", color: "var(--muted)" }}>{l.id}</small></td><td><b>Masuk {fmtQty(l.qty)} {mat(l.materialId).unit}</b></td><td>{l.by || "-"}</td><td>{l.note}</td></tr>))}</tbody>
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

      {openMasuk && (
        <StepModal
          title="Catat Barang Masuk"
          desc="Tambahkan stok bahan baku ke gudang dalam 3 langkah."
          icon="in"
          initialStep={initialStep}
          submitLabel="Simpan & Tambah Stok"
          onSubmit={() => {
            if (onAddLog({ materialId: f.materialId, type: "Masuk", qty: f.qty, note: f.note })) {
              setUpdatedBanner(`Barang masuk ${fmtQty(qtyNum)} ${curMat.unit} ${curMat.name} berhasil dicatat.`);
              setF({ ...f, qty: "", note: "" });
              setOpenMasuk(false);
            }
          }}
          onClose={() => setOpenMasuk(false)}
          steps={[
            {
              title: "Pilih Bahan",
              subtitle: "Pilih bahan baku yang masuk ke gudang.",
              valid: step1Valid,
              invalidMsg: "Pilih bahan baku terlebih dahulu.",
              content: (
                <>
                  <div>
                    <label>Bahan Baku</label>
                    <select value={f.materialId} onChange={(e) => setF({ ...f, materialId: e.target.value })}>
                      {materials.map((m) => <option key={m.id} value={m.id}>{m.name} (sisa {fmtQty(m.stock)} {m.unit})</option>)}
                    </select>
                  </div>
                  <div className="formula" style={{ marginTop: 0 }}>
                    Stok <b>{curMat.name}</b> saat ini: <b>{fmtQty(curMat.stock || 0)} {curMat.unit}</b>.
                  </div>
                </>
              ),
            },
            {
              title: "Jumlah & Supplier",
              subtitle: `Masukkan jumlah ${curMat.name} yang diterima beserta keterangan.`,
              valid: step2Valid,
              invalidMsg: "Isi jumlah barang masuk lebih dari nol.",
              content: (
                <div className="g-row2">
                  <div><label>Jumlah ({curMat.unit})</label><input type="number" min="0" step="0.1" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="Contoh: 10" autoFocus /></div>
                  <div><label>Keterangan / Supplier</label><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Contoh: beli ke Toko Makmur" /></div>
                </div>
              ),
            },
            {
              title: "Pratinjau Stok",
              subtitle: "Periksa hasil penambahan stok sebelum disimpan ke riwayat.",
              valid: step1Valid && step2Valid,
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Bahan Baku</span><b>{curMat.name}</b></div>
                  <div className="confirm-detail-row"><span>Jumlah Masuk</span><b style={{ color: "var(--green-text)" }}>{f.qty || 0} {curMat.unit}</b></div>
                  <div className="confirm-detail-row"><span>Stok Sebelum → Sesudah</span><b>{fmtQty(curMat.stock || 0)} → {fmtQty(projected)} {curMat.unit}</b></div>
                  <div className="confirm-detail-row"><span>Keterangan</span><b>{f.note || "Pembelian atau restock"}</b></div>
                </div>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
