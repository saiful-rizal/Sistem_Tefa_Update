import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { localYmd } from "../lib/stokjadi.js";

const STATUS_STYLE = {
  Menunggu: "warn",
  Disetujui: "ok",
  Ditolak: "err",
  Dipulihkan: "info",
};

export default function ValidasiHapusModule({
  deleteRequests = [],
  deletedRecords = [],
  currentUser,
  canValidate = false,
  onValidate,
  onRestore,
}) {
  const [filter, setFilter] = useState("Semua");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [confirmItem, setConfirmItem] = useState(null);
  const [restoreTarget, setRestoreTarget] = useState(null);

  const visibleRequests = canValidate
    ? deleteRequests
    : deleteRequests.filter((d) => d.requestedBy === currentUser);
  const visibleDeletedRecords = canValidate
    ? deletedRecords
    : deletedRecords.filter((record) => record.requestedBy === currentUser);
  const count = (s) => visibleRequests.filter((d) => d.status === s).length;
  const rows = visibleRequests.filter((d) => {
    const matchF = filter === "Semua" || d.status === filter;
    const dDate = localYmd(d.requestedAt || "");
    const matchFrom = !dateFrom || dDate >= dateFrom;
    const matchTo = !dateTo || dDate <= dateTo;
    const q = search.trim().toLowerCase();
    const matchQ = !q || `${d.targetLabel} ${d.summary || ""} ${d.reason || ""} ${d.requestedBy || ""}`.toLowerCase().includes(q);
    return matchF && matchFrom && matchTo && matchQ;
  });
  const pg = usePagination(rows, 100);
  const archivePg = usePagination(visibleDeletedRecords, 100);
  const deletedCount = visibleDeletedRecords.filter((record) => !record.restoredAt).length;
  const restoredCount = visibleDeletedRecords.filter((record) => record.restoredAt).length;

  return (
    <>
      <div className="guide">
        <b>Cara kerja Validasi Hapus Data:</b> Ketika Admin Produksi atau Kasir mengajukan penghapusan data, data tetap tersimpan sampai disetujui Admin Utama. Item yang sudah dihapus tercatat di arsip dan dapat dipulihkan oleh Admin Utama.
      </div>

      <div className="module-grid four">
        <div className="card metric-card">
          <div className="metric-label">Menunggu Validasi</div>
          <div className="metric-value" style={count("Menunggu") ? { color: "var(--amber)" } : undefined}>{count("Menunggu")}</div>
          <div className="metric-note">Data masih tersimpan aman</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Terhapus & Bisa Dipulihkan</div>
          <div className="metric-value" style={{ color: "var(--green-text)" }}>{deletedCount}</div>
          <div className="metric-note">Tersimpan di arsip</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Ditolak (Dipertahankan)</div>
          <div className="metric-value">{count("Ditolak")}</div>
          <div className="metric-note">Data tetap disimpan</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Sudah Dipulihkan</div>
          <div className="metric-value">{restoredCount}</div>
          <div className="metric-note">Data dikembalikan ke sistem</div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>{canValidate ? "Daftar Permintaan Hapus Data" : "Status Permintaan Hapus Saya"}</h3>
            <p>{rows.length} permintaan ditampilkan.</p>
          </div>
          <div className="pos-cat-tabs" role="tablist" aria-label="Filter status validasi">
            {["Semua", "Menunggu", "Disetujui", "Dipulihkan", "Ditolak"].map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={filter === s}
                className={"pos-cat-btn" + (filter === s ? " on" : "")}
                onClick={() => setFilter(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <TableToolbar
          search={search}
          onSearch={(v) => { setSearch(v); pg.resetPage(); }}
          placeholder="Cari jenis data, ringkasan, alasan, atau pengaju..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); pg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); pg.resetPage(); }}
          filter={filter === "Semua" ? "all" : filter}
          onFilter={(v) => { setFilter(v === "all" ? "Semua" : v); pg.resetPage(); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "Menunggu", label: "Menunggu" },
            { value: "Disetujui", label: "Disetujui" },
            { value: "Dipulihkan", label: "Dipulihkan" },
            { value: "Ditolak", label: "Ditolak" },
          ]}
          total={visibleRequests.length}
          shown={rows.length}
        />

        <PaginatedTable>
          <table className="data-table">
            <thead>
              <tr>
                <th>Waktu Ajuan</th>
                <th>Jenis Data</th>
                <th>Ringkasan Data</th>
                <th>Alasan Hapus</th>
                <th>Pengaju</th>
                <th>Status</th>
                {canValidate && <th>Validasi Admin Utama</th>}
              </tr>
            </thead>
            <tbody>
              {pg.paged.length === 0 && (
                <tr>
                  <td colSpan={canValidate ? 7 : 6} className="empty-cell">
                    Belum ada permintaan penghapusan data{filter !== "Semua" ? ` dengan status ${filter}` : ""}.
                  </td>
                </tr>
              )}
              {pg.paged.map((d) => (
                <tr key={d.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{new Date(d.requestedAt).toLocaleString("id-ID")}</td>
                  <td><b>{d.targetLabel}</b></td>
                  <td>{d.summary}</td>
                  <td>{d.reason || "-"}</td>
                  <td>{d.requestedBy}<small style={{ display: "block", color: "var(--muted)" }}>{d.requestedRole}</small></td>
                  <td>
                    <span className={"chip-status " + (STATUS_STYLE[d.status] || "warn")}>
                    <span className="dot"></span>{d.status === "Disetujui" ? "Disetujui (Terhapus)" : d.status === "Dipulihkan" ? "Dipulihkan (Data Kembali)" : d.status === "Ditolak" ? "Ditolak (Tetap Ada)" : "Menunggu Validasi"}
                    </span>
                    {d.decidedBy && (
                      <small style={{ display: "block", color: "var(--muted)", marginTop: 3 }}>
                        oleh {d.decidedBy}
                      </small>
                    )}
                  </td>
                  {canValidate && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      {d.status === "Menunggu" ? (
                        <span style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            type="button"
                            className="primary-btn confirm-btn-danger"
                            style={{ minHeight: 34, padding: "6px 12px" }}
                            onClick={() => setConfirmItem({ item: d, approve: true })}
                          >
                            <Icon name="trash" size={13} /> Setujui & Hapus
                          </button>
                          <button
                            type="button"
                            className="pill"
                            style={{ minHeight: 34, padding: "6px 12px" }}
                            onClick={() => setConfirmItem({ item: d, approve: false })}
                          >
                            Tolak
                          </button>
                        </span>
                      ) : (
                        <span style={{ color: "var(--muted)", fontSize: 12 }}>Selesai</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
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

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Arsip Penghapusan</h3>
            <p>{visibleDeletedRecords.length} item tercatat, termasuk data yang sudah dipulihkan.</p>
          </div>
        </div>
        <PaginatedTable>
          <table className="data-table">
            <thead>
              <tr>
                <th>Waktu Hapus</th>
                <th>Jenis Data</th>
                <th>Ringkasan</th>
                <th>Diajukan oleh</th>
                <th>Dihapus oleh</th>
                <th>Status Arsip</th>
                {canValidate && <th>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {archivePg.paged.length === 0 && (
                <tr>
                  <td colSpan={canValidate ? 7 : 6} className="empty-cell">Belum ada data di arsip penghapusan.</td>
                </tr>
              )}
              {archivePg.paged.map((record) => (
                <tr key={record.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{new Date(record.deletedAt).toLocaleString("id-ID")}</td>
                  <td><b>{record.targetLabel}</b></td>
                  <td>{record.summary}</td>
                  <td>{record.requestedBy}<small style={{ display: "block", color: "var(--muted)" }}>{record.requestedRole}</small></td>
                  <td>{record.deletedBy}</td>
                  <td>
                    <span className={"chip-status " + (record.restoredAt ? "info" : "err")}>
                      <span className="dot"></span>{record.restoredAt ? "Dipulihkan" : "Terhapus (dapat dipulihkan)"}
                    </span>
                    {record.restoredAt && (
                      <small style={{ display: "block", color: "var(--muted)", marginTop: 3 }}>
                        oleh {record.restoredBy} • {new Date(record.restoredAt).toLocaleString("id-ID")}
                      </small>
                    )}
                  </td>
                  {canValidate && (
                    <td>
                      {!record.restoredAt ? (
                        <button type="button" className="primary-btn" style={{ minHeight: 34, padding: "6px 12px" }} onClick={() => setRestoreTarget(record)}>
                          Pulihkan
                        </button>
                      ) : <span style={{ color: "var(--muted)", fontSize: 12 }}>Selesai</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </PaginatedTable>
        <TablePagination
          page={archivePg.page}
          totalPages={archivePg.totalPages}
          total={archivePg.total}
          pageSize={archivePg.pageSize}
          onPageChange={archivePg.setPage}
          onPageSizeChange={archivePg.setPageSize}
        />
      </div>

      {confirmItem && (
        <ConfirmModal
          title={confirmItem.approve ? "Setujui & Hapus Data?" : "Tolak Permintaan Hapus?"}
          message={
            confirmItem.approve
              ? "Data akan dikeluarkan dari daftar aktif dan disimpan di arsip agar dapat dipulihkan oleh Admin Utama."
              : "Data asli akan tetap dipertahankan dan tanda menunggu validasi dihapus."
          }
          details={[
            ["Jenis Data", confirmItem.item.targetLabel],
            ["Ringkasan", confirmItem.item.summary],
            ["Diajukan oleh", confirmItem.item.requestedBy],
            ["Alasan", confirmItem.item.reason || "-"],
          ]}
          tone={confirmItem.approve ? "danger" : "primary"}
          icon={confirmItem.approve ? "trash" : "shield"}
          confirmLabel={confirmItem.approve ? "Ya, Setujui & Arsipkan" : "Ya, Tolak & Pertahankan Data"}
          onConfirm={() => {
            const { item, approve } = confirmItem;
            setConfirmItem(null);
            onValidate(item.id, approve);
          }}
          onCancel={() => setConfirmItem(null)}
        />
      )}
      {restoreTarget && (
        <ConfirmModal
          title="Pulihkan Item?"
          message="Data akan dikembalikan ke tabel asal dengan ID dan isi yang tersimpan di arsip."
          details={[
            ["Jenis Data", restoreTarget.targetLabel],
            ["Ringkasan", restoreTarget.summary],
            ["Dihapus oleh", restoreTarget.deletedBy],
            ["Diajukan oleh", restoreTarget.requestedBy],
          ]}
          tone="primary"
          icon="history"
          confirmLabel="Ya, Pulihkan Data"
          onConfirm={() => {
            const id = restoreTarget.id;
            setRestoreTarget(null);
            onRestore(id);
          }}
          onCancel={() => setRestoreTarget(null)}
        />
      )}
    </>
  );
}
