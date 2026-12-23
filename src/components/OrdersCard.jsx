import React, { useState } from "react";
import Icon from "./Icon.jsx";
import QuickAdd from "./QuickAdd.jsx";
import ConfirmModal from "./ConfirmModal.jsx";
import { ORDERS as ORDERS_DEFAULT } from "../lib/optimasi-lp.js";
import { PaginatedTable } from "./TablePagination.jsx";

export default function OrdersCard({
  orders,
  materials,
  onAddLog,
  onAddOrder,
  onUpdateOrderStatus,
  showAdd = true,
  canDelete = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  onRequestDelete,
}) {
  const list = orders || ORDERS_DEFAULT;
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("Semua");
  const [filterOpen, setFilterOpen] = useState(false);
  const [detailOrder, setDetailOrder] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const rows = list.filter(
    (o) => (o.act + " " + o.id + " " + (o.sub || "") + " " + (o.by || "")).toLowerCase().includes(q.toLowerCase()) && (status === "Semua" || o.status === status)
  );

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>Pesanan Pelanggan</h3>
          <div className="sub">Pesanan khusus diprioritaskan menjadi target minimum produksi harian.</div>
        </div>
        <div className="right table-tools">
          {onAddOrder && showAdd && (
            <QuickAdd materials={materials || []} onAddLog={onAddLog} onAddOrder={onAddOrder} preset="pesanan" />
          )}
          <div className="tsearch">
            <Icon name="search" size={14} />
            <input placeholder="Cari produk atau ID..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari pesanan" />
          </div>
          <div className="filter-wrap">
            <button type="button" className="pill" onClick={() => setFilterOpen((v) => !v)}>
              Status: {status} <Icon name="filter" size={13} />
            </button>
            {filterOpen && (
              <div className="filter-menu">
                {["Semua", "Menunggu", "Diproses", "Selesai", "Dibatalkan"].map((item) => (
                  <button
                    type="button"
                    key={item}
                    onClick={() => {
                      setStatus(item);
                      setFilterOpen(false);
                    }}
                    className={status === item ? "selected" : ""}
                  >
                    {item}
                    <span>{item === "Semua" ? list.length : list.filter((o) => o.status === item).length}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <PaginatedTable>
        <table className="data-table">
          <thead>
            <tr>
              <th>Produk</th>
              <th>Kode</th>
              <th>Jumlah</th>
              <th>Pembayaran</th>
              <th>Pencatatan</th>
              <th>Pencatat</th>
              <th>Deadline</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => {
              const isPendingDel = !!pendingDeleteKeys["order:" + o.id];
              return (
              <tr key={o.id} className={isPendingDel ? "row-pending-del" : undefined}>
                <td>
                  <div className="act">
                    <div className="act-ico" style={{ background: o.tint }}>
                      <Icon name={o.act.includes("Kering") ? "cookie" : "bread"} size={15} />
                    </div>
                    <div>
                      <div className="act-name">{o.act}</div>
                      <div className="act-sub">{o.sub}</div>
                      {isPendingDel && <span className="chip-status warn" style={{ marginTop: 4 }}><span className="dot"></span>Menunggu validasi hapus</span>}
                    </div>
                  </div>
                </td>
                <td style={{ fontWeight: 600 }}>{o.id}</td>
                <td style={{ fontWeight: 600 }}>{o.qty} unit</td>
                <td><span className={"chip-status " + (o.paymentMethod === "QRIS" ? "ok" : o.paymentMethod === "Transfer" ? "info" : "warn")}><span className="dot"></span>{o.paymentMethod || "-"}</span></td>
                <td>{o.recordingMethod || "-"}</td>
                <td>{o.by || "-"}</td>
                <td>{o.deadline}</td>
                <td>
                  {onUpdateOrderStatus ? (
                    <select className="order-status-select" aria-label={`Status ${o.id}`} value={o.status} onChange={(e) => onUpdateOrderStatus(o.id, e.target.value)}>
                      {["Menunggu", "Diproses", "Selesai", "Dibatalkan"].map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  ) : <span className={"st " + o.st}><span className="dot"></span>{o.status}</span>}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <div style={{ display: "inline-flex", gap: 6 }}>
                    <button
                      type="button"
                      className="icon-act"
                      aria-label={"Lihat detail " + o.id}
                      onClick={() => setDetailOrder(o)}
                    >
                      Detail
                    </button>
                    {canDelete && onRequestDelete && (
                      <button
                        type="button"
                        className="icon-act danger"
                        disabled={isPendingDel}
                        title={isPendingDel ? "Menunggu validasi Admin Utama" : "Hapus pesanan"}
                        onClick={() => setDeleteTarget(o)}
                      >
                        <Icon name="trash" size={13} /> {isPendingDel ? "Menunggu" : "Hapus"}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="empty-cell">
                  Tidak ada pesanan yang cocok dengan pencarian.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </PaginatedTable>

      {detailOrder && (
        <div className="modal-backdrop" onMouseDown={() => setDetailOrder(null)}>
          <div className="help-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="modal-title-icon"><Icon name="receipt" size={19} /></div>
              <div>
                <h2>Detail Pesanan {detailOrder.id}</h2>
                <p>{detailOrder.sub || "Pesanan Pelanggan"}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setDetailOrder(null)} aria-label="Tutup">×</button>
            </div>
            <div style={{ padding: "16px 20px" }}>
              {[
                ["Produk", detailOrder.act],
                ["Jumlah", `${detailOrder.qty} unit`],
                ["Metode Pembayaran", detailOrder.paymentMethod || "-"],
                ["Metode Pencatatan", detailOrder.recordingMethod || "-"],
                ["Deadline", detailOrder.deadline || "-"],
                ["Status", detailOrder.status],
                ["Dicatat oleh", detailOrder.by || "-"],
                ["Terakhir diperbarui oleh", detailOrder.updatedBy || "-"],
                ["Catatan", detailOrder.note || "Tidak ada catatan"],
              ].map(([k, v]) => (
                <div className="setting-row" key={k}>
                  <div><strong>{k}</strong></div>
                  <span>{v}</span>
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <span>Ubah status langsung dari kolom Status di tabel.</span>
              <button type="button" className="primary-btn" onClick={() => setDetailOrder(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <ConfirmModal
          title={canValidateDelete ? `Hapus Pesanan ${deleteTarget.id}?` : `Ajukan Hapus Pesanan ${deleteTarget.id}?`}
          message={
            canValidateDelete
              ? "Pesanan dikeluarkan dari daftar aktif dan disimpan di arsip agar dapat dipulihkan."
              : "Data tidak akan langsung terhapus. Permintaan penghapusan akan dikirim ke Admin Utama untuk divalidasi terlebih dahulu."
          }
          details={[
            ["Produk", deleteTarget.act],
            ["Jumlah", `${deleteTarget.qty} unit`],
            ["Deadline", deleteTarget.deadline || "-"],
            ["Status", deleteTarget.status],
          ]}
          note={canValidateDelete ? "Arsip mencatat siapa yang menghapus dan menyediakan opsi pemulihan." : "Selama belum divalidasi Admin Utama, data pesanan tetap tersimpan di tabel."}
          tone="danger"
          icon="trash"
          requireReason={!canValidateDelete}
          confirmLabel={canValidateDelete ? "Ya, Hapus & Arsipkan" : "Kirim Permintaan Hapus"}
          onConfirm={(reason) => {
            const target = deleteTarget;
            setDeleteTarget(null);
            onRequestDelete({
              targetType: "order",
              targetLabel: "Pesanan Pelanggan",
              targetId: target.id,
              summary: `${target.id} • ${target.act} (${target.qty} unit)`,
              reason,
            });
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
