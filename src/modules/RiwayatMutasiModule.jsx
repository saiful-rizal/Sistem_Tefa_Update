import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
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
  const [deleteTarget, setDeleteTarget] = useState(null);
  const mat = (id) => materials.find((m) => m.id === id) || { name: id, unit: "" };
  const rows = logs.filter((l) => (jenis === "Semua" || l.type === jenis) && (bahan === "Semua" || l.materialId === bahan));
  const cnt = (t) => logs.filter((l) => l.type === t).length;
  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Total mutasi</div><div className="metric-value">{logs.length}</div></div>
        <div className="card metric-card"><div className="metric-label">Barang masuk</div><div className="metric-value">{cnt("Masuk")}</div></div>
        <div className="card metric-card"><div className="metric-label">Barang keluar</div><div className="metric-value">{cnt("Keluar")}</div></div>
        <div className="card metric-card"><div className="metric-label">Koreksi stok</div><div className="metric-value">{cnt("Penyesuaian")}</div></div>
      </div>
      <div className="card">
        <div className="module-card-title"><div><h3>Riwayat mutasi bahan baku</h3><p>{rows.length} dari {logs.length} transaksi. Dasar audit stok.</p></div>
          <div className="module-actions">
            <select className="table-input" style={{ width: 130 }} value={jenis} onChange={(e) => setJenis(e.target.value)}>{["Semua", "Masuk", "Keluar", "Penyesuaian"].map((x) => <option key={x}>{x}</option>)}</select>
            <select className="table-input" style={{ width: 170 }} value={bahan} onChange={(e) => setBahan(e.target.value)}><option value="Semua">Semua bahan</option>{materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <button type="button" className="pill" onClick={() => window.print()}><Icon name="download" size={13} /> Cetak</button>
          </div></div>
        <div className="data-table-wrap"><table className="data-table">
          <thead><tr><th>Tanggal</th><th>Bahan</th><th>Jenis</th><th>Jumlah</th><th>Keterangan</th>{canDeleteData && <th>Aksi</th>}</tr></thead>
          <tbody>{rows.length === 0 && <tr><td colSpan={canDeleteData ? 6 : 5} className="empty-cell">Tidak ada mutasi.</td></tr>}
            {rows.map((l) => {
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
        </table></div>
      </div>

      {deleteTarget && (
        <ConfirmModal
          title={canValidateDelete ? `Hapus Mutasi ${deleteTarget.id}?` : `Ajukan Hapus Mutasi ${deleteTarget.id}?`}
          message={
            canValidateDelete
              ? "Catatan mutasi ini akan dihapus permanen."
              : "Data tidak akan langsung terhapus. Permintaan penghapusan dikirim ke Admin Utama untuk divalidasi."
          }
          details={[
            ["Bahan", mat(deleteTarget.materialId).name],
            ["Jenis", deleteTarget.type],
            ["Jumlah", `${fmtQty(deleteTarget.qty)} ${mat(deleteTarget.materialId).unit}`],
          ]}
          note={canValidateDelete ? "Tindakan ini tidak dapat dibatalkan." : "Data tetap tersimpan sampai divalidasi Admin Utama."}
          tone="danger"
          icon="trash"
          requireReason={!canValidateDelete}
          confirmLabel={canValidateDelete ? "Ya, Hapus Permanen" : "Kirim Permintaan Hapus"}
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
