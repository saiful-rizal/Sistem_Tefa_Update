import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination } from "../components/TablePagination.jsx";

const STATUS_STYLE = {
  Menunggu: "warn",
  Disetujui: "ok",
  Ditolak: "err",
};

export default function ValidasiHapusModule({ deleteRequests = [], canValidate = false, onValidate }) {
  const [filter, setFilter] = useState("Semua");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [confirmItem, setConfirmItem] = useState(null);

  const count = (s) => deleteRequests.filter((d) => d.status === s).length;
  const rows = deleteRequests.filter((d) => {
    const matchF = filter === "Semua" || d.status === filter;
    const dDate = (d.requestedAt || "").slice(0, 10);
    const matchFrom = !dateFrom || dDate >= dateFrom;
    const matchTo = !dateTo || dDate <= dateTo;
    const q = search.trim().toLowerCase();
    const matchQ = !q || `${d.targetLabel} ${d.summary || ""} ${d.reason || ""} ${d.requestedBy || ""}`.toLowerCase().includes(q);
    return matchF && matchFrom && matchTo && matchQ;
  });
  const pg = usePagination(rows, 5);

  return (
    <>
      <div className="guide">
        <b>Cara kerja Validasi Hapus Data:</b> Ketika Admin Produksi menghapus data (pesanan, realisasi, batch produksi, distribusi bahan, atau pengajuan), data tersebut <b>tidak langsung terhapus</b>. Penghapusan hanya terjadi secara permanen setelah divalidasi oleh Admin Utama di halaman ini.
      </div>

      <div className="module-grid three">
        <div className="card metric-card">
          <div className="metric-label">Menunggu Validasi</div>
          <div className="metric-value" style={count("Menunggu") ? { color: "var(--amber)" } : undefined}>{count("Menunggu")}</div>
          <div className="metric-note">Data masih tersimpan aman</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Disetujui & Dihapus</div>
          <div className="metric-value" style={{ color: "var(--green-text)" }}>{count("Disetujui")}</div>
          <div className="metric-note">Divalidasi Admin Utama</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Ditolak (Dipertahankan)</div>
          <div className="metric-value">{count("Ditolak")}</div>
          <div className="metric-note">Data tetap disimpan</div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>{canValidate ? "Daftar Permintaan Hapus Data" : "Status Permintaan Hapus Saya"}</h3>
            <p>{rows.length} permintaan ditampilkan.</p>
          </div>
          <div className="pos-cat-tabs" role="tablist" aria-label="Filter status validasi">
            {["Semua", "Menunggu", "Disetujui", "Ditolak"].map((s) => (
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
            { value: "Ditolak", label: "Ditolak" },
          ]}
          total={deleteRequests.length}
          shown={rows.length}
        />

        <div className="data-table-wrap">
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
                      <span className="dot"></span>{d.status === "Disetujui" ? "Disetujui (Terhapus)" : d.status === "Ditolak" ? "Ditolak (Tetap Ada)" : "Menunggu Validasi"}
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
        </div>
        <TablePagination
          page={pg.page}
          totalPages={pg.totalPages}
          total={pg.total}
          pageSize={pg.pageSize}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
        />
      </div>

      {confirmItem && (
        <ConfirmModal
          title={confirmItem.approve ? "Setujui & Hapus Data Permanen?" : "Tolak Permintaan Hapus?"}
          message={
            confirmItem.approve
              ? "Setelah disetujui, data asli akan benar-benar dihapus permanen dari sistem."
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
          confirmLabel={confirmItem.approve ? "Ya, Hapus Permanen" : "Ya, Tolak & Pertahankan Data"}
          onConfirm={() => {
            const { item, approve } = confirmItem;
            setConfirmItem(null);
            onValidate(item.id, approve);
          }}
          onCancel={() => setConfirmItem(null)}
        />
      )}
    </>
  );
}
