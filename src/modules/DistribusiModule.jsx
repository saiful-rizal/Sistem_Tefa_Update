import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import { StockStepModal } from "../components/QuickAdd.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { fmtQty } from "../lib/format.js";

export default function DistribusiModule({
  materials,
  logs,
  onAddLog,
  canDeleteData = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  onRequestDelete,
  inputSignal = 0,
}) {
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [distOpen, setDistOpen] = useState(false);
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const [search, setSearch] = useState("");
  const [matFilter, setMatFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("newest");
  const lastSignal = useRef(0);
  const distributions = logs.filter((log) => log.type === "Keluar");
  const mat = (id) => materials.find((item) => item.id === id) || { name: id, unit: "" };
  const filteredDist = distributions
    .filter((log) => {
      const material = mat(log.materialId);
      const q = search.trim().toLowerCase();
      const matchF = matFilter === "all" || log.materialId === matFilter;
      const matchFrom = !dateFrom || log.date >= dateFrom;
      const matchTo = !dateTo || log.date <= dateTo;
      const matchQ = !q || `${log.date} ${log.id} ${material.name} ${log.materialId} ${log.by || ""} ${log.note || ""}`.toLowerCase().includes(q);
      return matchF && matchFrom && matchTo && matchQ;
    })
    .sort((a, b) => {
      if (sort === "oldest") return a.date.localeCompare(b.date);
      if (sort === "qty_desc") return Number(b.qty) - Number(a.qty);
      if (sort === "qty_asc") return Number(a.qty) - Number(b.qty);
      return b.date.localeCompare(a.date);
    });
  const pg = usePagination(filteredDist, 100);

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      setDistOpen(true);
    }
  }, [inputSignal]);

  const handleAddLog = (payload) => {
    const ok = onAddLog(payload);
    if (ok) {
      const material = mat(payload.materialId);
      setUpdatedBanner(`${payload.type === "Masuk" ? "Barang masuk" : "Distribusi"} ${fmtQty(payload.qty)} ${material.unit} ${material.name} berhasil dicatat.`);
    }
    return ok;
  };

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}
      <div className="module-grid three">
        <div className="card metric-card">
          <div className="metric-label">Total distribusi</div>
          <div className="metric-value">{distributions.length}</div>
          <div className="metric-note">Transaksi bahan keluar</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Unit bahan tersalur</div>
          <div className="metric-value">{fmtQty(distributions.reduce((sum, log) => sum + Number(log.qty || 0), 0))}</div>
          <div className="metric-note">Akumulasi seluruh bahan</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Status distribusi</div>
          <div className="metric-value">Aktif</div>
          <div className="metric-note">Terhubung ke stok gudang</div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Distribusi bahan ke produksi</h3>
            <p>Gunakan tombol <b>Catat Distribusi</b> di pojok kanan atas untuk mencatat bahan keluar ke dapur.</p>
          </div>
        </div>
        <div className="formula" style={{ marginTop: 0 }}>
          <b>Catatan stok:</b> setiap distribusi otomatis mengurangi stok dan langsung terlihat oleh Admin Utama pada laporan serta dashboard.
        </div>
      </div>

      {distOpen && (
        <StockStepModal
          materials={materials}
          arahAwal="Keluar"
          fixedType="Keluar"
          onAddLog={handleAddLog}
          onDone={() => setDistOpen(false)}
          title="Catat Distribusi Bahan Baku"
          desc="Catat bahan yang disalurkan untuk produksi dalam 3 langkah."
        />
      )}

      <div className="card">
        <div className="module-card-title">
          <div><h3>Riwayat distribusi</h3><p>{distributions.length} transaksi distribusi tercatat.</p></div>
          <button type="button" className="primary-btn" onClick={() => window.print()}><Icon name="download" size={14} /> Cetak</button>
        </div>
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
          total={distributions.length}
          shown={filteredDist.length}
        />
        <PaginatedTable>
          <table className="data-table">
            <thead><tr><th>Tanggal</th><th>Bahan</th><th>Jumlah</th><th>Pencatat</th><th>Keterangan</th>{canDeleteData && <th>Aksi</th>}</tr></thead>
            <tbody>
              {pg.paged.length === 0 && <tr><td colSpan={canDeleteData ? 6 : 5} className="empty-cell">{distributions.length === 0 ? "Belum ada distribusi." : "Tidak ada data yang cocok."}</td></tr>}
              {pg.paged.map((log) => {
                const material = mat(log.materialId);
                const isPendingDel = !!pendingDeleteKeys["log:" + log.id];
                return (
                  <tr key={log.id} className={isPendingDel ? "row-pending-del" : undefined}>
                    <td>{log.date}</td>
                    <td>
                      <b>{material.name}</b>
                      <small style={{ display: "block", color: "var(--muted)" }}>{log.materialId} • {log.id}</small>
                      {isPendingDel && <span className="chip-status warn" style={{ marginTop: 4, display: "inline-flex" }}><span className="dot"></span>Menunggu validasi hapus</span>}
                    </td>
                    <td><b>Keluar {fmtQty(log.qty)} {material.unit}</b></td>
                    <td>{log.by || "-"}</td>
                    <td>{log.note}</td>
                    {canDeleteData && (
                      <td style={{ whiteSpace: "nowrap" }}>
                        <button type="button" className="icon-act danger" disabled={isPendingDel} onClick={() => setDeleteTarget(log)}>
                          <Icon name="trash" size={13} /> {isPendingDel ? "Menunggu" : "Hapus"}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PaginatedTable>
        <TablePagination
          page={pg.page}
          totalPages={pg.totalPages}
          total={pg.total}
          pageSize={pg.pageSize}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
        />
      </div>

      {deleteTarget && (
        <ConfirmModal
          title={canValidateDelete ? `Hapus Catatan Distribusi ${deleteTarget.id}?` : `Ajukan Hapus Distribusi ${deleteTarget.id}?`}
          message={
            canValidateDelete
              ? "Catatan distribusi dikeluarkan dari daftar aktif dan disimpan di arsip agar dapat dipulihkan."
              : "Data tidak akan langsung terhapus. Permintaan penghapusan akan dikirim ke Admin Utama untuk divalidasi."
          }
          details={[
            ["Bahan", mat(deleteTarget.materialId).name],
            ["Jumlah", `${fmtQty(deleteTarget.qty)} ${mat(deleteTarget.materialId).unit}`],
            ["Pencatat", deleteTarget.by || "-"],
            ["Tanggal", deleteTarget.date],
          ]}
          note={canValidateDelete ? "Arsip mencatat siapa yang menghapus dan menyediakan opsi pemulihan." : "Data tetap tersimpan sampai divalidasi Admin Utama."}
          tone="danger"
          icon="trash"
          requireReason={!canValidateDelete}
          confirmLabel={canValidateDelete ? "Ya, Hapus & Arsipkan" : "Kirim Permintaan Hapus"}
          onConfirm={(reason) => {
            const target = deleteTarget;
            const m = mat(target.materialId);
            setDeleteTarget(null);
            onRequestDelete({
              targetType: "log",
              targetLabel: "Distribusi Bahan",
              targetId: target.id,
              summary: `${target.date} • ${m.name} (${fmtQty(target.qty)} ${m.unit})`,
              reason,
            });
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}
