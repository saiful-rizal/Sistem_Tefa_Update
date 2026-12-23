import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { fmtQty } from "../lib/format.js";

export default function RiwayatMutasiModule({
  logs,
  materials,
  canDeleteData = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  onRequestDelete,
}) {
  const [jenis, setJenis] = useState("Semua");
  const [bahan, setBahan] = useState("Semua");
  const [q, setQ] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("newest");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const mat = (id) => materials.find((m) => m.id === id) || { name: id, unit: "" };
  const ql = q.trim().toLowerCase();
  const rows = logs
    .filter((l) => {
      const m = mat(l.materialId);
      const matchJenis = jenis === "Semua" || l.type === jenis;
      const matchBahan = bahan === "Semua" || l.materialId === bahan;
      const matchFrom = !dateFrom || l.date >= dateFrom;
      const matchTo = !dateTo || l.date <= dateTo;
      const matchQ = !ql || `${l.date} ${l.id} ${m.name} ${l.materialId} ${l.type} ${l.by || ""} ${l.note || ""}`.toLowerCase().includes(ql);
      return matchJenis && matchBahan && matchFrom && matchTo && matchQ;
    })
    .sort((a, b) => {
      if (sort === "oldest") return a.date.localeCompare(b.date);
      if (sort === "qty_desc") return Number(b.qty) - Number(a.qty);
      if (sort === "qty_asc") return Number(a.qty) - Number(b.qty);
      return b.date.localeCompare(a.date);
    });
  const cnt = (t) => logs.filter((l) => l.type === t).length;
  const pg = usePagination(rows, 100);
  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Total mutasi</div><div className="metric-value">{logs.length}</div></div>
        <div className="card metric-card"><div className="metric-label">Barang masuk</div><div className="metric-value">{cnt("Masuk")}</div></div>
        <div className="card metric-card"><div className="metric-label">Barang keluar</div><div className="metric-value">{cnt("Keluar")}</div></div>
        <div className="card metric-card"><div className="metric-label">Penambahan stok</div><div className="metric-value">{cnt("Penyesuaian")}</div></div>
      </div>
      <div className="card">
        <div className="module-card-title"><div><h3>Riwayat mutasi bahan baku</h3><p>{rows.length} dari {logs.length} transaksi. Dasar audit stok.</p></div>
          <div className="module-actions">
            <select className="table-input" style={{ width: 170 }} value={bahan} onChange={(e) => setBahan(e.target.value)}><option value="Semua">Semua bahan</option>{materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <button type="button" className="pill" onClick={() => window.print()}><Icon name="download" size={13} /> Cetak</button>
          </div></div>
        <TableToolbar
          search={q}
          onSearch={(v) => { setQ(v); pg.resetPage(); }}
          placeholder="Cari tanggal, bahan, kode, atau keterangan..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); pg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); pg.resetPage(); }}
          filter={jenis === "Semua" ? "all" : jenis}
          onFilter={(v) => { setJenis(v === "all" ? "Semua" : v); pg.resetPage(); }}
          filterLabel="Jenis"
          filters={[
            { value: "all", label: "Semua" },
            { value: "Masuk", label: "Masuk" },
            { value: "Keluar", label: "Keluar" },
            { value: "Penyesuaian", label: "Penyesuaian" },
          ]}
          sort={sort}
          onSort={(v) => { setSort(v); pg.resetPage(); }}
          sorts={[
            { value: "newest", label: "Terbaru" },
            { value: "oldest", label: "Terlama" },
            { value: "qty_desc", label: "Jumlah terbanyak" },
            { value: "qty_asc", label: "Jumlah terkecil" },
          ]}
          total={logs.length}
          shown={rows.length}
        />
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Tanggal</th><th>Bahan</th><th>Jenis</th><th>Jumlah</th><th>Pencatat</th><th>Keterangan</th>{canDeleteData && <th>Aksi</th>}</tr></thead>
          <tbody>{pg.paged.length === 0 && <tr><td colSpan={canDeleteData ? 7 : 6} className="empty-cell">Tidak ada mutasi.</td></tr>}
            {pg.paged.map((l) => {
              const isPendingDel = !!pendingDeleteKeys["log:" + l.id];
              return (
                <tr key={l.id} className={isPendingDel ? "row-pending-del" : undefined}>
                  <td>{l.date}</td>
                  <td>
                    <b>{mat(l.materialId).name}</b>
                    <small style={{ display: "block", color: "var(--muted)" }}>{l.materialId} • {l.id}</small>
                    {isPendingDel && <span className="chip-status warn" style={{ marginTop: 4, display: "inline-flex" }}><span className="dot"></span>Menunggu validasi hapus</span>}
                  </td>
                  <td><span className={"st " + (l.type === "Masuk" ? "done" : l.type === "Keluar" ? "wait" : "process")}><span className="dot"></span>{l.type}</span></td>
                  <td><b>{l.type === "Penyesuaian" ? "→ " : l.type === "Keluar" ? "Keluar " : "Masuk "}{fmtQty(l.qty)} {mat(l.materialId).unit}</b></td>
                  <td>{l.by || "-"}</td>
                  <td>{l.note}</td>
                  {canDeleteData && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      <button type="button" className="icon-act danger" disabled={isPendingDel} onClick={() => setDeleteTarget(l)}>
                        <Icon name="trash" size={13} /> {isPendingDel ? "Menunggu" : "Hapus"}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}</tbody>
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

      {deleteTarget && (
        <ConfirmModal
          title={canValidateDelete ? `Hapus Mutasi ${deleteTarget.id}?` : `Ajukan Hapus Mutasi ${deleteTarget.id}?`}
          message={
            canValidateDelete
              ? "Catatan mutasi dikeluarkan dari daftar aktif dan disimpan di arsip agar dapat dipulihkan."
              : "Data tidak akan langsung terhapus. Permintaan penghapusan dikirim ke Admin Utama untuk divalidasi."
          }
          details={[
            ["Bahan", mat(deleteTarget.materialId).name],
            ["Jenis", deleteTarget.type],
            ["Jumlah", `${fmtQty(deleteTarget.qty)} ${mat(deleteTarget.materialId).unit}`],
            ["Pencatat", deleteTarget.by || "-"],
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
              targetLabel: "Mutasi Bahan",
              targetId: target.id,
              summary: `${target.date} • ${target.type} ${m.name} (${fmtQty(target.qty)} ${m.unit})`,
              reason,
            });
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}
