import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import { rp, fmtQty } from "../lib/format.js";

export default function PengajuanModule({
  requests,
  materials,
  coverage = {},
  canApprove,
  canReceive,
  canCreate = true,
  canFinance,
  onCreate,
  onDecide,
  onReceive,
  canDeleteData = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  onRequestDelete,
}) {
  const [openAdd, setOpenAdd] = useState(false);
  const [f, setF] = useState({ materialId: materials[0]?.id || "", qty: "", reason: "" });
  const [confirmModal, setConfirmModal] = useState(null);
  const mat = (id) => materials.find((m) => m.id === id) || { name: id, unit: "", price: 0 };
  const st = { Menunggu: "warn", Disetujui: "ok", Diterima: "ok", Ditolak: "err" };
  const submitAdd = (e) => {
    e.preventDefault();
    if (!f.materialId || !(Number(f.qty) > 0)) return;
    setConfirmModal({ type: "create" });
  };
  const count = (s) => requests.filter((r) => r.status === s).length;
  const kritis = materials.filter((m) => ["Kritis", "Habis"].includes((coverage[m.id] || {}).status));

  const quickFill = (m) => {
    const sug = coverage[m.id] && coverage[m.id].suggest7 > 0 ? Math.ceil(coverage[m.id].suggest7) : Math.max(1, (m.minStock || 5) - m.stock);
    setF({ materialId: m.id, qty: String(Math.max(1, sug)), reason: "Stok menipis / di bawah minimum" });
    setOpenAdd(true);
  };

  return (
    <>
      <div className="module-grid four">
        {["Menunggu", "Disetujui", "Diterima", "Ditolak"].map((s) => (
          <div className="card metric-card" key={s}><div className="metric-label">{s}</div><div className="metric-value">{count(s)}</div><div className="metric-note">pengajuan</div></div>
        ))}
      </div>

      {kritis.length > 0 && canCreate && (
        <div className="card">
          <div className="module-card-title">
            <div><h3>Bahan Kritis Siap Diajukan</h3><p>Klik untuk langsung mengisi formulir pengajuan dengan jumlah yang disarankan.</p></div>
          </div>
          <div className="preset-row">
            {kritis.map((m) => (
              <button type="button" key={m.id} className="pill" onClick={() => quickFill(m)}>
                <Icon name="plus" size={13} /> {m.name} (sisa {fmtQty(m.stock)} {m.unit})
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title"><div><h3>Ajukan Pembelian Bahan</h3><p>Pengajuan diperiksa Admin Utama sebelum belanja dilakukan.</p></div></div>
          {canCreate && (
            <button type="button" className="primary-btn" style={{ width: "100%", justifyContent: "center" }} onClick={() => { setF({ materialId: materials[0]?.id || "", qty: "", reason: "" }); setOpenAdd((v) => !v); }}>
              <Icon name="plus" size={14} /> {openAdd ? "Tutup Form" : "Buat Pengajuan Baru"}
            </button>
          )}
          {openAdd && (
            <form className="gudang-form inline-entry-form" onSubmit={submitAdd}>
              <div><label>Pilih Bahan</label><select value={f.materialId} onChange={(e) => setF({ ...f, materialId: e.target.value })}>{materials.map((m) => <option key={m.id} value={m.id}>{m.name} — sisa {fmtQty(m.stock)} {m.unit}</option>)}</select></div>
              <div><label>Jumlah ({mat(f.materialId).unit})</label><input type="number" min="0" step="0.1" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="Contoh: 10" required /></div>
              <div style={{ gridColumn: "1 / -1" }}><label>Alasan Pengajuan</label><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Contoh: stok tinggal untuk 2 hari" /></div>
              <button type="submit" className="primary-btn" style={{ gridColumn: "1 / -1", width: "100%", justifyContent: "center" }}><Icon name="check" size={14} /> Kirim Pengajuan</button>
            </form>
          )}
        </div>
        <div className="card">
          <div className="module-card-title"><div><h3>Alur Persetujuan</h3><p>Langkah pengajuan hingga barang masuk ke stok gudang.</p></div></div>
          <div className="module-list">
            {[["1. Tim Produksi mengajukan", "Status: Menunggu pemeriksaan"], ["2. Admin Utama menyetujui / menolak", "Status: Disetujui siap dibeli"], ["3. Tim Produksi mencatat barang datang", "Status: Diterima → stok gudang bertambah otomatis"]].map((x, i) => (
              <div className="module-list-row" key={i}><div className="row-icon">{i + 1}</div><div className="row-main"><strong>{x[0]}</strong><span>{x[1]}</span></div></div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Daftar Pengajuan</h3></div></div>
        <div className="data-table-wrap"><table className="data-table">
          <thead><tr><th>Tanggal</th><th>Bahan</th><th>Jumlah</th>{canFinance && <th>Estimasi Biaya</th>}<th>Pengaju</th><th>Alasan</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>{requests.length === 0 && <tr><td colSpan={canFinance ? 8 : 7} className="empty-cell">Belum ada pengajuan.</td></tr>}
            {requests.map((r) => {
              const m = mat(r.materialId);
              const isPendingDel = !!pendingDeleteKeys["request:" + r.id];
              return (
                <tr key={r.id} className={isPendingDel ? "row-pending-del" : undefined}>
                  <td>{r.date}</td>
                  <td>
                    <b>{m.name}</b>
                    {isPendingDel && <span className="chip-status warn" style={{ marginTop: 4, display: "inline-flex" }}><span className="dot"></span>Menunggu validasi hapus</span>}
                  </td>
                  <td>{fmtQty(r.qty)} {m.unit}</td>
                  {canFinance && <td>{rp(r.qty * m.price)}</td>}
                  <td>{r.by}</td>
                  <td>{r.reason}</td>
                  <td><span className={"chip-status " + st[r.status]}><span className="dot"></span>{r.status}</span>{r.decidedBy && <small style={{ display: "block", color: "var(--muted)", marginTop: 3 }}>oleh {r.decidedBy}</small>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                      {r.status === "Menunggu" && canApprove && (
                        <>
                          <button type="button" className="primary-btn" style={{ minHeight: 34, padding: "6px 12px" }} onClick={() => setConfirmModal({ type: "approve", item: r })}>Setujui</button>
                          <button type="button" className="pill" style={{ minHeight: 34, padding: "6px 12px" }} onClick={() => setConfirmModal({ type: "reject", item: r })}>Tolak</button>
                        </>
                      )}
                      {r.status === "Disetujui" && canReceive && (
                        <button type="button" className="primary-btn" style={{ minHeight: 34, padding: "6px 12px" }} onClick={() => setConfirmModal({ type: "receive", item: r })}>Catat Diterima</button>
                      )}
                      {canDeleteData && onRequestDelete && (
                        <button type="button" className="icon-act danger" disabled={isPendingDel} onClick={() => setConfirmModal({ type: "delete", item: r })}>
                          <Icon name="trash" size={13} /> {isPendingDel ? "Menunggu" : "Hapus"}
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}</tbody>
        </table></div>
      </div>

      {confirmModal && confirmModal.type === "create" && (
        <ConfirmModal
          title="Kirim Pengajuan Pembelian?"
          message="Pengajuan akan dikirim ke Admin Utama untuk diperiksa."
          details={[
            ["Bahan Baku", mat(f.materialId).name],
            ["Jumlah", `${f.qty} ${mat(f.materialId).unit}`],
            ["Alasan", f.reason || "-"],
          ]}
          confirmLabel="Ya, Kirim Pengajuan"
          onConfirm={() => {
            setConfirmModal(null);
            if (onCreate(f)) { setF({ materialId: materials[0]?.id || "", qty: "", reason: "" }); setOpenAdd(false); }
          }}
          onCancel={() => setConfirmModal(null)}
        />
      )}

      {confirmModal && (confirmModal.type === "approve" || confirmModal.type === "reject") && (
        <ConfirmModal
          title={confirmModal.type === "approve" ? "Setujui Pengajuan Bahan?" : "Tolak Pengajuan Bahan?"}
          message={confirmModal.type === "approve" ? "Admin Produksi dapat melanjutkan pembelian dan mencatat penerimaan barang." : "Pengajuan ini akan ditandai Ditolak."}
          details={[
            ["Bahan", mat(confirmModal.item.materialId).name],
            ["Jumlah", `${fmtQty(confirmModal.item.qty)} ${mat(confirmModal.item.materialId).unit}`],
            ["Pengaju", confirmModal.item.by],
          ]}
          tone={confirmModal.type === "approve" ? "primary" : "danger"}
          confirmLabel={confirmModal.type === "approve" ? "Ya, Setujui" : "Ya, Tolak"}
          onConfirm={() => {
            const id = confirmModal.item.id;
            const ok = confirmModal.type === "approve";
            setConfirmModal(null);
            onDecide(id, ok);
          }}
          onCancel={() => setConfirmModal(null)}
        />
      )}

      {confirmModal && confirmModal.type === "receive" && (
        <ConfirmModal
          title="Catat Barang Sudah Diterima?"
          message="Stok bahan baku di gudang akan bertambah otomatis sejumlah pengajuan ini."
          details={[
            ["Bahan", mat(confirmModal.item.materialId).name],
            ["Jumlah Masuk", `+ ${fmtQty(confirmModal.item.qty)} ${mat(confirmModal.item.materialId).unit}`],
          ]}
          confirmLabel="Ya, Catat Diterima"
          onConfirm={() => {
            const id = confirmModal.item.id;
            setConfirmModal(null);
            onReceive(id);
          }}
          onCancel={() => setConfirmModal(null)}
        />
      )}

      {confirmModal && confirmModal.type === "delete" && (
        <ConfirmModal
          title={canValidateDelete ? "Hapus Pengajuan Bahan?" : "Ajukan Hapus Pengajuan Bahan?"}
          message={
            canValidateDelete
              ? "Pengajuan ini akan dihapus permanen."
              : "Data tidak akan langsung terhapus. Permintaan penghapusan dikirim ke Admin Utama untuk divalidasi."
          }
          details={[
            ["Bahan", mat(confirmModal.item.materialId).name],
            ["Jumlah", `${fmtQty(confirmModal.item.qty)} ${mat(confirmModal.item.materialId).unit}`],
            ["Status", confirmModal.item.status],
          ]}
          note={canValidateDelete ? "Tindakan ini tidak dapat dibatalkan." : "Data tetap tersimpan sampai divalidasi Admin Utama."}
          tone="danger"
          icon="trash"
          requireReason={!canValidateDelete}
          confirmLabel={canValidateDelete ? "Ya, Hapus Permanen" : "Kirim Permintaan Hapus"}
          onConfirm={(reason) => {
            const target = confirmModal.item;
            const m = mat(target.materialId);
            setConfirmModal(null);
            onRequestDelete({
              targetType: "request",
              targetLabel: "Pengajuan Bahan",
              targetId: target.id,
              summary: `${target.id} • ${m.name} (${fmtQty(target.qty)} ${m.unit})`,
              reason,
            });
          }}
          onCancel={() => setConfirmModal(null)}
        />
      )}
    </>
  );
}
