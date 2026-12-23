import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import StepModal from "../components/StepModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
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
  inputSignal = 0,
}) {
  const [openAdd, setOpenAdd] = useState(false);
  const [initialStep, setInitialStep] = useState(0);
  const [f, setF] = useState({ materialId: materials[0]?.id || "", qty: "", reason: "" });
  const [confirmModal, setConfirmModal] = useState(null);
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const [reqSearch, setReqSearch] = useState("");
  const [reqStatus, setReqStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState("newest");
  const lastSignal = useRef(0);
  const filteredReq = requests
    .filter((r) => {
      const m = materials.find((x) => x.id === r.materialId) || { name: r.materialId };
      const q = reqSearch.trim().toLowerCase();
      const matchQ = !q || `${r.date} ${m.name} ${r.by || ""} ${r.reason || ""} ${r.status || ""}`.toLowerCase().includes(q);
      const matchF = reqStatus === "all" || r.status === reqStatus;
      const matchFrom = !dateFrom || r.date >= dateFrom;
      const matchTo = !dateTo || r.date <= dateTo;
      return matchQ && matchF && matchFrom && matchTo;
    })
    .sort((a, b) => {
      if (sort === "oldest") return a.date.localeCompare(b.date);
      if (sort === "qty_desc") return Number(b.qty) - Number(a.qty);
      if (sort === "qty_asc") return Number(a.qty) - Number(b.qty);
      return b.date.localeCompare(a.date);
    });
  const pg = usePagination(filteredReq, 100);

  const mat = (id) => materials.find((m) => m.id === id) || { name: id, unit: "", price: 0, stock: 0 };
  const st = { Menunggu: "warn", Disetujui: "ok", Diterima: "ok", Ditolak: "err" };
  const count = (s) => requests.filter((r) => r.status === s).length;
  const kritis = materials.filter((m) => ["Kritis", "Habis"].includes((coverage[m.id] || {}).status));

  const quickFill = (m) => {
    const sug = coverage[m.id] && coverage[m.id].suggest7 > 0 ? Math.ceil(coverage[m.id].suggest7) : Math.max(1, (m.minStock || 5) - m.stock);
    setF({ materialId: m.id, qty: String(Math.max(1, sug)), reason: "Stok menipis / di bawah minimum" });
    setInitialStep(1);
    setOpenAdd(true);
  };

  const openBlank = () => {
    setF({ materialId: materials[0]?.id || "", qty: "", reason: "" });
    setInitialStep(0);
    setOpenAdd(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current && canCreate) {
      lastSignal.current = inputSignal;
      openBlank();
    }
  }, [inputSignal, canCreate]);

  const curMat = mat(f.materialId);
  const qtyNum = Number(f.qty);
  const step1Valid = Boolean(f.materialId);
  const step2Valid = Number.isFinite(qtyNum) && qtyNum > 0;

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}

      <div className="module-grid four">
        {["Menunggu", "Disetujui", "Diterima", "Ditolak"].map((s) => (
          <div className="card metric-card" key={s}><div className="metric-label">{s}</div><div className="metric-value">{count(s)}</div><div className="metric-note">pengajuan</div></div>
        ))}
      </div>

      {kritis.length > 0 && canCreate && (
        <div className="card">
          <div className="module-card-title">
            <div><h3>Bahan Kritis Siap Diajukan</h3><p>Klik bahan untuk langsung membuka popup pengajuan dengan jumlah yang disarankan.</p></div>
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

      <div className="card">
        <div className="module-card-title"><div><h3>Alur Persetujuan</h3><p>Gunakan tombol <b>Buat Pengajuan</b> di pojok kanan atas untuk mengajukan pembelian bahan baku.</p></div></div>
        <div className="module-list">
          {[["1. Tim Produksi mengajukan", "Status: Menunggu pemeriksaan"], ["2. Admin Utama menyetujui / menolak", "Status: Disetujui siap dibeli"], ["3. Tim Produksi mencatat barang datang", "Status: Diterima → stok gudang bertambah otomatis"]].map((x, i) => (
            <div className="module-list-row" key={i}><div className="row-icon">{i + 1}</div><div className="row-main"><strong>{x[0]}</strong><span>{x[1]}</span></div></div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Daftar Pengajuan</h3></div></div>
        <TableToolbar
          search={reqSearch}
          onSearch={(v) => { setReqSearch(v); pg.resetPage(); }}
          placeholder="Cari tanggal, bahan, pengaju, atau alasan..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); pg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); pg.resetPage(); }}
          filter={reqStatus}
          onFilter={(v) => { setReqStatus(v); pg.resetPage(); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "Menunggu", label: "Menunggu" },
            { value: "Disetujui", label: "Disetujui" },
            { value: "Ditolak", label: "Ditolak" },
            { value: "Diterima", label: "Diterima" },
          ]}
          sort={sort}
          onSort={(v) => { setSort(v); pg.resetPage(); }}
          sorts={[
            { value: "newest", label: "Terbaru" },
            { value: "oldest", label: "Terlama" },
            { value: "qty_desc", label: "Jumlah terbanyak" },
            { value: "qty_asc", label: "Jumlah terkecil" },
          ]}
          total={requests.length}
          shown={filteredReq.length}
        />
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Tanggal</th><th>Bahan</th><th>Jumlah</th>{canFinance && <th>Estimasi Biaya</th>}<th>Pengaju</th><th>Alasan</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>{pg.paged.length === 0 && <tr><td colSpan={canFinance ? 8 : 7} className="empty-cell">{requests.length === 0 ? "Belum ada pengajuan." : "Tidak ada pengajuan yang cocok."}</td></tr>}
            {pg.paged.map((r) => {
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
                  <td><span className={"chip-status " + st[r.status]}><span className="dot"></span>{r.status}</span>{r.decidedBy && <small style={{ display: "block", color: "var(--muted)", marginTop: 3 }}>oleh {r.decidedBy}</small>}{r.receivedBy && <small style={{ display: "block", color: "var(--muted)", marginTop: 3 }}>diterima {r.receivedBy}</small>}</td>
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

      {openAdd && (
        <StepModal
          title="Ajukan Pembelian Bahan Baku"
          desc="Lengkapi 3 langkah untuk mengirim pengajuan pembelian ke Admin Utama."
          icon="receipt"
          initialStep={initialStep}
          submitLabel="Kirim Pengajuan"
          onSubmit={() => {
            if (onCreate(f)) {
              setUpdatedBanner(`Pengajuan pembelian ${fmtQty(qtyNum)} ${curMat.unit} ${curMat.name} berhasil dikirim.`);
              setF({ materialId: materials[0]?.id || "", qty: "", reason: "" });
              setOpenAdd(false);
            }
          }}
          onClose={() => setOpenAdd(false)}
          steps={[
            {
              title: "Pilih Bahan",
              subtitle: "Pilih bahan baku yang perlu dibeli untuk operasional dapur.",
              valid: step1Valid,
              invalidMsg: "Pilih bahan baku terlebih dahulu.",
              content: (
                <>
                  <div>
                    <label>Pilih Bahan</label>
                    <select value={f.materialId} onChange={(e) => setF({ ...f, materialId: e.target.value })}>
                      {materials.map((m) => <option key={m.id} value={m.id}>{m.name} (sisa {fmtQty(m.stock)} {m.unit})</option>)}
                    </select>
                  </div>
                  <div className="formula" style={{ marginTop: 0 }}>
                    Stok <b>{curMat.name}</b> saat ini: <b>{fmtQty(curMat.stock || 0)} {curMat.unit}</b>.
                  </div>
                </>
              ),
            },
            {
              title: "Jumlah & Alasan",
              subtitle: `Masukkan jumlah pembelian ${curMat.name} dan alasannya.`,
              valid: step2Valid,
              invalidMsg: "Isi jumlah pengajuan lebih dari nol.",
              content: (
                <>
                  <div><label>Jumlah ({curMat.unit})</label><input type="number" min="0" step="0.1" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="Contoh: 10" autoFocus /></div>
                  <div><label>Alasan Pengajuan</label><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Contoh: stok tinggal untuk 2 hari" /></div>
                </>
              ),
            },
            {
              title: "Pratinjau & Kirim",
              subtitle: "Periksa rincian pengajuan sebelum dikirim ke daftar persetujuan.",
              valid: step1Valid && step2Valid,
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Bahan Baku</span><b>{curMat.name}</b></div>
                  <div className="confirm-detail-row"><span>Jumlah Pengajuan</span><b>{f.qty || 0} {curMat.unit}</b></div>
                  {canFinance && <div className="confirm-detail-row"><span>Estimasi Biaya</span><b>{rp((qtyNum || 0) * (curMat.price || 0))}</b></div>}
                  <div className="confirm-detail-row"><span>Alasan</span><b>{f.reason || "-"}</b></div>
                </div>
              ),
            },
          ]}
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
            ["Jumlah Masuk", `${fmtQty(confirmModal.item.qty)} ${mat(confirmModal.item.materialId).unit}`],
            ["Disetujui oleh", confirmModal.item.decidedBy || "-"],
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
              ? "Pengajuan dikeluarkan dari daftar aktif dan disimpan di arsip agar dapat dipulihkan."
              : "Data tidak akan langsung terhapus. Permintaan penghapusan dikirim ke Admin Utama untuk divalidasi."
          }
          details={[
            ["Bahan", mat(confirmModal.item.materialId).name],
            ["Jumlah", `${fmtQty(confirmModal.item.qty)} ${mat(confirmModal.item.materialId).unit}`],
            ["Status", confirmModal.item.status],
          ]}
          note={canValidateDelete ? "Arsip mencatat siapa yang menghapus dan menyediakan opsi pemulihan." : "Data tetap tersimpan sampai divalidasi Admin Utama."}
          tone="danger"
          icon="trash"
          requireReason={!canValidateDelete}
          confirmLabel={canValidateDelete ? "Ya, Hapus & Arsipkan" : "Kirim Permintaan Hapus"}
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
