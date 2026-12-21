import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import ModalForm from "../components/ModalForm.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { ROLES } from "../lib/roles.js";

const emptyUserForm = () => ({ username: "", email: "", name: "", role: "utama", password: "", adminPassword: "" });

export default function HakAksesModule({ audit, users = [], currentUsername, onCreateUser, onDeleteUser }) {
  const [auditSearch, setAuditSearch] = useState("");
  const [auditFilter, setAuditFilter] = useState("all");
  const [auditDateFrom, setAuditDateFrom] = useState("");
  const [auditDateTo, setAuditDateTo] = useState("");
  const [userForm, setUserForm] = useState(emptyUserForm);
  const [addUserOpen, setAddUserOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const closeAddUser = () => {
    setAddUserOpen(false);
    setUserForm(emptyUserForm());
  };
  const aq = auditSearch.trim().toLowerCase();
  const visibleAudit = audit.filter((a) => {
    const matchF = auditFilter === "all" || (auditFilter === "denied" ? a.denied : !a.denied);
    const aDate = (a.ts || "").slice(0, 10);
    const matchFrom = !auditDateFrom || aDate >= auditDateFrom;
    const matchTo = !auditDateTo || aDate <= auditDateTo;
    const matchQ = !aq || `${a.user} ${a.role} ${a.action} ${a.detail || ""}`.toLowerCase().includes(aq);
    return matchF && matchFrom && matchTo && matchQ;
  });
  const auditPg = usePagination(visibleAudit, 100);
  return (
    <>
      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Kelola Akun Pengguna</h3>
            <p>Akun Admin Utama permanen selalu tersedia. Tambahkan akun biasa sesuai peran dan hapus akun yang sudah tidak digunakan.</p>
          </div>
          <button type="button" className="primary-btn" onClick={() => setAddUserOpen(true)}>
            <Icon name="plus" size={14} /> Tambah Akun
          </button>
        </div>
        <PaginatedTable>
          <table className="data-table">
            <thead><tr><th>Nama</th><th>Username</th><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              {users.length === 0 && <tr><td colSpan={6} className="empty-cell">Belum ada akun.</td></tr>}
              {users.map((user) => {
                const permanent = user.isPermanent || user.username === "admin.utama";
                const isCurrent = user.username === currentUsername;
                return (
                  <tr key={user.username}>
                    <td><b>{user.name}</b></td>
                    <td>{user.username}</td>
                    <td>{user.email || <span style={{ color: "var(--muted)" }}>Belum diatur</span>}</td>
                    <td>{ROLES[user.role]?.label || user.role}</td>
                    <td>
                      <span className={"chip-status " + (permanent ? "ok" : "info")}>
                        <span className="dot"></span>{permanent ? "Permanen • tidak dapat dihapus" : isCurrent ? "Sedang digunakan" : "Akun biasa"}
                      </span>
                    </td>
                    <td>
                      {permanent ? (
                        <span style={{ color: "var(--muted)", fontSize: 12 }}>Terlindungi</span>
                      ) : (
                        <button
                          type="button"
                          className="icon-act danger"
                          disabled={isCurrent}
                          title={isCurrent ? "Akun yang sedang digunakan tidak dapat dihapus" : "Hapus akun"}
                          onClick={() => setDeleteTarget(user)}
                        >
                          <Icon name="trash" size={13} /> Hapus
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PaginatedTable>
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
          <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
            <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aktivitas</th></tr></thead>
            <tbody>{auditPg.paged.length === 0 && <tr><td colSpan={3} className="empty-cell">{audit.length === 0 ? "Belum ada aktivitas." : "Tidak ada log yang cocok."}</td></tr>}
              {auditPg.paged.map((a) => (<tr key={a.id}><td style={{ whiteSpace: "nowrap" }}>{new Date(a.ts).toLocaleString("id-ID")}</td><td>{a.user}<small style={{ display: "block", color: "var(--muted)" }}>{a.role}</small></td><td><b style={a.denied ? { color: "var(--red)" } : null}>{a.action}</b><small style={{ display: "block", color: "var(--muted)" }}>{a.detail}</small></td></tr>))}</tbody>
          </table></PaginatedTable>
          <TablePagination
            page={auditPg.page}
            totalPages={auditPg.totalPages}
            total={auditPg.total}
            pageSize={auditPg.pageSize}
            onPageChange={auditPg.setPage}
            onPageSizeChange={auditPg.setPageSize}
          />
      </div>
      {addUserOpen && (
        <ModalForm
          title="Tambah Akun Pengguna"
          desc="Isi detail akun baru dan konfirmasi dengan kata sandi Admin Utama."
          onClose={closeAddUser}
          footer={(
            <div className="modal-form-actions">
              <button type="button" className="pill" onClick={closeAddUser}>Batal</button>
              <button type="submit" form="add-user-form" className="primary-btn"><Icon name="plus" size={14} /> Tambah Akun</button>
            </div>
          )}
        >
          <form
            id="add-user-form"
            className="gudang-form add-user-form"
            onSubmit={async (event) => {
              event.preventDefault();
              if (await onCreateUser(userForm)) closeAddUser();
            }}
          >
            <div><label htmlFor="account-name">Nama pengguna</label><input id="account-name" value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} required maxLength={120} /></div>
            <div><label htmlFor="account-username">Username</label><input id="account-username" value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} required minLength={3} maxLength={32} pattern="[a-zA-Z0-9._-]+" autoComplete="username" /></div>
            <div><label htmlFor="account-email">Email</label><input id="account-email" type="email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} required maxLength={191} autoComplete="email" /></div>
            <div>
              <label htmlFor="account-role">Peran</label>
              <select id="account-role" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
                {Object.values(ROLES).map((role) => <option key={role.id} value={role.id}>{role.label} (biasa)</option>)}
              </select>
            </div>
            <div><label htmlFor="account-password">Kata sandi (min. 8 karakter)</label><input id="account-password" type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} required minLength={8} autoComplete="new-password" /></div>
            <div><label htmlFor="account-admin-password">Konfirmasi sandi Admin Utama</label><input id="account-admin-password" type="password" value={userForm.adminPassword} onChange={(e) => setUserForm({ ...userForm, adminPassword: e.target.value })} required autoComplete="current-password" /></div>
          </form>
        </ModalForm>
      )}
      {deleteTarget && (
        <ConfirmModal
          title="Hapus Akun Pengguna?"
          message="Akun ini tidak dapat digunakan untuk masuk lagi. Akun Admin Utama permanen dilindungi dan tidak bisa dihapus."
          details={[
            ["Nama", deleteTarget.name],
            ["Username", deleteTarget.username],
            ["Peran", ROLES[deleteTarget.role]?.label || deleteTarget.role],
          ]}
          tone="danger"
          icon="trash"
          confirmLabel="Ya, Hapus Akun"
          onConfirm={async () => {
            const username = deleteTarget.username;
            if (await onDeleteUser(username, userForm.adminPassword)) {
              setDeleteTarget(null);
              setUserForm((current) => ({ ...current, adminPassword: "" }));
            }
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}
