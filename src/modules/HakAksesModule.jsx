import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination } from "../components/TablePagination.jsx";
import { PERMISSIONS, ROLES, USERS } from "../lib/roles.js";

export default function HakAksesModule({ audit }) {
  const [permSearch, setPermSearch] = useState("");
  const [permGroup, setPermGroup] = useState("all");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditFilter, setAuditFilter] = useState("all");
  const [auditDateFrom, setAuditDateFrom] = useState("");
  const [auditDateTo, setAuditDateTo] = useState("");
  const groups = [...new Set(PERMISSIONS.map((p) => p.group))];
  const tick = (v) => <span style={{ color: v ? "var(--green-text)" : "var(--faint)", fontWeight: 800 }}>{v ? "Ya" : "Tidak"}</span>;
  const pq = permSearch.trim().toLowerCase();
  const visiblePerms = PERMISSIONS.filter((p) => (permGroup === "all" || p.group === permGroup) && (!pq || `${p.label} ${p.group}`.toLowerCase().includes(pq)));
  const visibleGroups = [...new Set(visiblePerms.map((p) => p.group))];
  const aq = auditSearch.trim().toLowerCase();
  const visibleAudit = audit.filter((a) => {
    const matchF = auditFilter === "all" || (auditFilter === "denied" ? a.denied : !a.denied);
    const aDate = (a.ts || "").slice(0, 10);
    const matchFrom = !auditDateFrom || aDate >= auditDateFrom;
    const matchTo = !auditDateTo || aDate <= auditDateTo;
    const matchQ = !aq || `${a.user} ${a.role} ${a.action} ${a.detail || ""}`.toLowerCase().includes(aq);
    return matchF && matchFrom && matchTo && matchQ;
  });
  const auditPg = usePagination(visibleAudit, 10);
  return (
    <>
      <div className="card">
        <div className="module-card-title"><div><h3>Matriks Hak Akses</h3><p>Pengecekan izin dilakukan di setiap tindakan, bukan sekadar menyembunyikan tombol.</p></div></div>
        <TableToolbar
          search={permSearch}
          onSearch={setPermSearch}
          placeholder="Cari nama fungsi atau grup..."
          filter={permGroup}
          onFilter={setPermGroup}
          filterLabel="Grup"
          filters={[{ value: "all", label: "Semua grup" }, ...groups.map((g) => ({ value: g, label: g }))]}
          total={PERMISSIONS.length}
          shown={visiblePerms.length}
        />
        <div className="data-table-wrap"><table className="data-table">
          <thead><tr><th>Fungsi</th><th>Admin Utama</th><th>Admin Produksi</th><th>Kasir</th></tr></thead>
          <tbody>
            {visibleGroups.length === 0 && <tr><td colSpan={4} className="empty-cell">Tidak ada fungsi yang cocok.</td></tr>}
            {visibleGroups.map((g) => (<React.Fragment key={g}><tr><td colSpan={4} style={{ background: "#F4F7FA", fontWeight: 800, fontSize: 11, letterSpacing: 1 }}>{g.toUpperCase()}</td></tr>
            {visiblePerms.filter((p) => p.group === g).map((p) => (<tr key={p.id}><td>{p.label}</td><td>{tick(p.utama)}</td><td>{tick(p.produksi)}</td><td>{tick(p.kasir)}</td></tr>))}</React.Fragment>))}
          </tbody>
        </table></div>
      </div>
      <div className="module-grid two" style={{ gridTemplateColumns: "1fr 1.4fr" }}>
        <div className="card">
          <div className="module-card-title"><div><h3>Akun Demo Tersedia</h3><p>Klik Ganti Akun / Keluar di sidebar untuk mencoba peran lain.</p></div></div>
          {USERS.map((u) => (<div className="setting-row" key={u.username}><div><strong>{u.name}</strong><span>{u.username}</span></div><span className="chip-status ok"><span className="dot"></span>{ROLES[u.role].label}</span></div>))}
        </div>
        <div className="card">
          <div className="module-card-title"><div><h3>Log Aktivitas</h3><p>{audit.length} catatan terakhir, termasuk tindakan yang ditolak.</p></div><button type="button" className="pill" onClick={() => window.print()}><Icon name="download" size={13} /> Cetak</button></div>
          <TableToolbar
            search={auditSearch}
            onSearch={(v) => { setAuditSearch(v); auditPg.resetPage(); }}
            placeholder="Cari pengguna, peran, atau aktivitas..."
            dateFrom={auditDateFrom}
            onDateFrom={(v) => { setAuditDateFrom(v); auditPg.resetPage(); }}
            dateTo={auditDateTo}
            onDateTo={(v) => { setAuditDateTo(v); auditPg.resetPage(); }}
            filter={auditFilter}
            onFilter={(v) => { setAuditFilter(v); auditPg.resetPage(); }}
            filterLabel="Status"
            filters={[
              { value: "all", label: "Semua" },
              { value: "ok", label: "Diizinkan" },
              { value: "denied", label: "Ditolak" },
            ]}
            total={audit.length}
            shown={visibleAudit.length}
          />
          <div className="data-table-wrap"><table className="data-table" style={{ minWidth: 0 }}>
            <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aktivitas</th></tr></thead>
            <tbody>{auditPg.paged.length === 0 && <tr><td colSpan={3} className="empty-cell">{audit.length === 0 ? "Belum ada aktivitas." : "Tidak ada log yang cocok."}</td></tr>}
              {auditPg.paged.map((a) => (<tr key={a.id}><td style={{ whiteSpace: "nowrap" }}>{new Date(a.ts).toLocaleString("id-ID")}</td><td>{a.user}<small style={{ display: "block", color: "var(--muted)" }}>{a.role}</small></td><td><b style={a.denied ? { color: "var(--red)" } : null}>{a.action}</b><small style={{ display: "block", color: "var(--muted)" }}>{a.detail}</small></td></tr>))}</tbody>
          </table></div>
          <TablePagination
            page={auditPg.page}
            totalPages={auditPg.totalPages}
            total={auditPg.total}
            pageSize={auditPg.pageSize}
            onPageChange={auditPg.setPage}
            onPageSizeChange={auditPg.setPageSize}
          />
        </div>
      </div>
    </>
  );
}
