import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import QuickAdd from "../components/QuickAdd.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import { fmtQty } from "../lib/format.js";

export default function DistribusiModule({
  materials,
  logs,
  onAddLog,
  onAddOrder,
  canDeleteData = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  onRequestDelete,
}) {
  const [deleteTarget, setDeleteTarget] = useState(null);
  const distributions = logs.filter((log) => log.type === "Keluar");
  const mat = (id) => materials.find((item) => item.id === id) || { name: id, unit: "" };

  return (
    <>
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
            <p>Catat bahan baku yang dikeluarkan untuk pemakaian produksi, kerusakan, atau susut.</p>
          </div>
          <QuickAdd materials={materials} onAddLog={onAddLog} onAddOrder={onAddOrder} preset="distribusi" />
        </div>
        <div className="formula">
          <b>Catatan stok:</b> setiap distribusi otomatis mengurangi stok dan langsung terlihat oleh Admin Utama pada laporan serta dashboard.
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div><h3>Riwayat distribusi</h3><p>{distributions.length} transaksi distribusi tercatat.</p></div>
          <button type="button" className="primary-btn" onClick={() => window.print()}><Icon name="download" size={14} /> Cetak</button>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead><tr><th>Tanggal</th><th>Bahan</th><th>Jumlah</th><th>Keterangan</th>{canDeleteData && <th>Aksi</th>}</tr></thead>
            <tbody>
              {distributions.length === 0 && <tr><td colSpan={canDeleteData ? 5 : 4} className="empty-cell">Belum ada distribusi.</td></tr>}
              {distributions.map((log) => {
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
                    <td><b>− {fmtQty(log.qty)} {material.unit}</b></td>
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
        </div>
      </div>

      {deleteTarget && (
        <ConfirmModal
          title={canValidateDelete ? `Hapus Catatan Distribusi ${deleteTarget.id}?` : `Ajukan Hapus Distribusi ${deleteTarget.id}?`}
          message={
            canValidateDelete
              ? "Catatan distribusi ini akan dihapus permanen dari riwayat."
              : "Data tidak akan langsung terhapus. Permintaan penghapusan akan dikirim ke Admin Utama untuk divalidasi."
          }
          details={[
            ["Bahan", mat(deleteTarget.materialId).name],
            ["Jumlah", `${fmtQty(deleteTarget.qty)} ${mat(deleteTarget.materialId).unit}`],
            ["Tanggal", deleteTarget.date],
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
