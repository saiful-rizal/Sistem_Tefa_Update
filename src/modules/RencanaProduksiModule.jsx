import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import { fmtQty } from "../lib/format.js";
import { dayNameID } from "../lib/planner.js";

export default function RencanaProduksiModule({
  stokJadi,
  approved,
  products,
  materials,
  realisasi,
  onReport,
  go,
  canDeleteData = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  onRequestDelete,
}) {
  const snap = approved && approved.status === "approved" ? approved.snapshot : null;
  const today = dayNameID();
  const [openReport, setOpenReport] = useState(false);
  const [form, setForm] = useState({ x1: "", x2: "", x3: "", reject: "", note: "", deduct: true });
  const [confirmSave, setConfirmSave] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const upd = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const renderRealisasiTable = (rows, showKeringCombined = false) => (
    <div className="data-table-wrap" style={{ marginTop: 14 }}>
      <table className="data-table" style={{ minWidth: 0 }}>
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Oleh</th>
            <th>Roti Manis</th>
            <th>Roti Tawar</th>
            <th>Kue Kering</th>
            <th>Reject</th>
            <th>Catatan</th>
            {canDeleteData && <th>Aksi</th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={canDeleteData ? 8 : 7} className="empty-cell">Belum ada realisasi.</td></tr>}
          {rows.slice(0, 15).map((r) => {
            const isPendingDel = !!pendingDeleteKeys["realisasi:" + r.id];
            const kering = showKeringCombined ? (r.x3 || 0) + (r.x4 || 0) + (r.x5 || 0) : r.x3;
            return (
              <tr key={r.id} className={isPendingDel ? "row-pending-del" : undefined}>
                <td>
                  {r.date} <small>{r.day}</small>
                  {isPendingDel && <span className="chip-status warn" style={{ marginTop: 4, display: "inline-flex" }}><span className="dot"></span>Menunggu validasi hapus</span>}
                </td>
                <td>{r.by}</td>
                <td>{r.x1}</td>
                <td>{r.x2}</td>
                <td>{kering}</td>
                <td>{r.reject}</td>
                <td>{r.note}</td>
                {canDeleteData && (
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button
                      type="button"
                      className="icon-act danger"
                      disabled={isPendingDel}
                      onClick={() => setDeleteTarget(r)}
                    >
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
  );

  const deleteModal = deleteTarget && (
    <ConfirmModal
      title={canValidateDelete ? "Hapus Catatan Realisasi?" : "Ajukan Hapus Catatan Realisasi?"}
      message={
        canValidateDelete
          ? "Catatan realisasi produksi ini akan dihapus permanen."
          : "Data tidak akan langsung terhapus. Permintaan penghapusan dikirim ke Admin Utama untuk divalidasi."
      }
      details={[
        ["Tanggal", `${deleteTarget.date} (${deleteTarget.day})`],
        ["Hasil", `Manis ${deleteTarget.x1}, Tawar ${deleteTarget.x2}, Kering ${deleteTarget.x3}`],
        ["Dicatat oleh", deleteTarget.by],
      ]}
      note={canValidateDelete ? "Tindakan ini tidak dapat dibatalkan." : "Data tetap tersimpan sampai divalidasi Admin Utama."}
      tone="danger"
      icon="trash"
      requireReason={!canValidateDelete}
      confirmLabel={canValidateDelete ? "Ya, Hapus Permanen" : "Kirim Permintaan Hapus"}
      onConfirm={(reason) => {
        const target = deleteTarget;
        setDeleteTarget(null);
        onRequestDelete({
          targetType: "realisasi",
          targetLabel: "Realisasi Produksi",
          targetId: target.id,
          summary: `${target.date} • Manis ${target.x1}, Tawar ${target.x2}, Kering ${target.x3}`,
          reason,
        });
      }}
      onCancel={() => setDeleteTarget(null)}
    />
  );

  if (!snap) {
    return (
      <>
        <div className="card empty-state">
          <div className="ph-ico"><Icon name="layers" size={26} /></div>
          <h2>Menunggu Rencana Disetujui Admin Utama</h2>
          <p>Admin Utama perlu menyetujui rencana bulanan di menu Rencana Modal Bulanan terlebih dahulu agar perintah kerja muncul di sini. Sementara itu, Anda tetap bisa menjalankan batch di Proses 8 Tahap Dapur.</p>
          <div className="module-actions" style={{ justifyContent: "center", marginTop: 18 }}>
            <button type="button" className="primary-btn" onClick={() => go("Proses Produksi")}>Buka Proses 8 Tahap Dapur</button>
            <button type="button" className="pill" onClick={() => go("Distribusi Bahan")}>Catat Bahan Keluar</button>
          </div>
        </div>
        <div className="card">
          <div className="module-card-title"><div><h3>Riwayat Realisasi Produksi</h3><p>{realisasi.length} laporan tercatat. Batch yang selesai di Proses 8 Tahap Dapur juga masuk ke sini.</p></div></div>
          {renderRealisasiTable(realisasi, true)}
        </div>
        {deleteModal}
      </>
    );
  }

  const hariRoti = today === "Senin" || today === "Kamis";
  const hariKering = today === "Selasa" || today === "Jumat";
  const todayItems = hariRoti ? snap.days.find((d) => d.group === "roti").items : hariKering ? snap.days.find((d) => d.group === "kering").items : [];
  const target = { PRD01: snap.cycle.roti.x1, PRD02: snap.cycle.roti.x2, PRD03: snap.cycle.kering.x3 };
  const monthlyTarget = { PRD01: snap.monthly.x1, PRD02: snap.monthly.x2, PRD03: snap.monthly.x3 };
  const done = { PRD01: 0, PRD02: 0, PRD03: 0 };
  const since = new Date(approved.approvedAt).toISOString().slice(0, 10);
  realisasi.filter((r) => r.date >= since).forEach((r) => { done.PRD01 += r.x1; done.PRD02 += r.x2; done.PRD03 += r.x3; });

  const fillTarget = () => {
    setForm((f) => ({
      ...f,
      x1: String(hariRoti ? (target.PRD01 || 0) : 0),
      x2: String(hariRoti ? (target.PRD02 || 0) : 0),
      x3: String(hariKering ? (target.PRD03 || 0) : 0),
    }));
  };

  const doSaveReport = () => {
    setConfirmSave(false);
    const ok = onReport({ x1: Number(form.x1) || 0, x2: Number(form.x2) || 0, x3: Number(form.x3) || 0, reject: Number(form.reject) || 0, note: form.note, deduct: form.deduct });
    if (ok) { setForm({ x1: "", x2: "", x3: "", reject: "", note: "", deduct: true }); setOpenReport(false); }
  };

  return (
    <>
      <div className="module-grid three">
        <div className="card metric-card"><div className="metric-label">Hari ini</div><div className="metric-value">{today}</div><div className="metric-note">{hariRoti ? "Produksi roti manis & tawar" : hariKering ? "Produksi kue kering" : "Bukan hari produksi rutin"}</div></div>
        <div className="card metric-card"><div className="metric-label">Rencana disetujui</div><div className="metric-value" style={{ fontSize: 18 }}>{new Date(approved.approvedAt).toLocaleDateString("id-ID")}</div><div className="metric-note">oleh {approved.approvedBy}</div></div>
        <div className="card metric-card"><div className="metric-label">Realisasi tercatat</div><div className="metric-value">{realisasi.length}</div><div className="metric-note">laporan hasil produksi</div></div>
      </div>

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title"><div><h3>Perintah Kerja Hari Ini</h3><p>Target per siklus dari rencana bulanan.</p></div></div>
          {todayItems.length === 0 ? <div className="formula" style={{ marginTop: 0 }}>Tidak ada jadwal rutin hari ini. Jadwal rutin: Senin & Kamis (roti), Selasa & Jumat (kue kering).</div> : (
            <div className="module-list">{todayItems.map((it) => (
              <div className="module-list-row" key={it.pid}><div className="row-icon"><Icon name="bread" size={16} /></div><div className="row-main"><strong>Produksi {it.qty} {it.name}</strong><span>{stokJadi && stokJadi[it.pid] && stokJadi[it.pid].rec && stokJadi[it.pid].avg.real ? `Saran sesuai penjualan & sisa stok: ${stokJadi[it.pid].rec.rekom} pcs (rencana ${it.qty})` : "Target siklus hari ini"}</span></div></div>
            ))}</div>
          )}
          <h3 style={{ fontSize: 15, margin: "18px 0 10px" }}>Kebutuhan Bahan Siklus Ini</h3>
          <div className="data-table-wrap"><table className="data-table" style={{ minWidth: 0 }}>
            <thead><tr><th>Bahan</th><th>Dibutuhkan</th><th>Stok Gudang</th></tr></thead>
            <tbody>{materials.map((m) => {
              const need = products.reduce((s, p) => s + (p.bom[m.id] || 0) * (todayItems.find((t) => t.pid === p.id)?.qty || 0), 0);
              return (<tr key={m.id}><td>{m.name}</td><td>{fmtQty(need)} {m.unit}</td><td style={need > m.stock ? { color: "var(--red)", fontWeight: 700 } : null}>{fmtQty(m.stock)} {m.unit}</td></tr>);
            })}</tbody>
          </table></div>
        </div>

        <div className="card">
          <div className="module-card-title"><div><h3>Input Realisasi Produksi</h3><p>Catat jumlah roti jadi yang selesai diproduksi di dapur.</p></div></div>
          <div className="module-actions">
            <button type="button" className="primary-btn" style={{ flex: 1, justifyContent: "center" }} onClick={() => { setForm({ x1: "", x2: "", x3: "", reject: "", note: "", deduct: true }); setOpenReport((v) => !v); }}>
              <Icon name="check" size={14} /> {openReport ? "Tutup Form" : "Catat Hasil Produksi"}
            </button>
          </div>
          {openReport && (
            <form className="gudang-form inline-entry-form" onSubmit={(e) => { e.preventDefault(); setConfirmSave(true); }}>
              <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>Klik untuk mengisi cepat angka sesuai target hari ini:</span>
                <button type="button" className="pill" onClick={fillTarget}>Isi Sesuai Target</button>
              </div>
              {products.slice(0, 3).map((p, i) => (
                <div key={p.id}><label>{p.name} (target {target[p.id] || 0})</label><input type="number" min="0" value={form["x" + (i + 1)]} onChange={upd("x" + (i + 1))} placeholder="0" /></div>
              ))}
              <div><label>Produk gagal / reject (pcs)</label><input type="number" min="0" value={form.reject} onChange={upd("reject")} placeholder="0" /></div>
              <div style={{ gridColumn: "1 / -1" }}><label>Catatan (opsional)</label><input value={form.note} onChange={upd("note")} placeholder="Contoh: semua matang merata" /></div>
              <label style={{ gridColumn: "1 / -1", display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}><input type="checkbox" checked={form.deduct} onChange={upd("deduct")} style={{ width: "auto", minHeight: 0 }} /> Kurangi stok bahan baku otomatis sesuai resep</label>
              <button type="submit" className="primary-btn" style={{ gridColumn: "1 / -1", width: "100%", justifyContent: "center" }}><Icon name="check" size={14} /> Simpan Hasil Produksi</button>
            </form>
          )}
        </div>
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Capaian vs Target Bulanan</h3><p>Dihitung sejak rencana disetujui.</p></div></div>
        {products.slice(0, 3).map((p) => {
          const pct = monthlyTarget[p.id] > 0 ? Math.min(100, (done[p.id] / monthlyTarget[p.id]) * 100) : 0;
          return (<div className="progress-item" key={p.id}><div className="progress-label"><span>{p.name}</span><span>{done[p.id]} / {monthlyTarget[p.id]} unit ({Math.round(pct)}%)</span></div><div className="track"><div className="fill" style={{ width: pct + "%" }} /></div></div>);
        })}
        {renderRealisasiTable(realisasi, false)}
        <button type="button" className="pill" style={{ marginTop: 12 }} onClick={() => go("Pengajuan Bahan")}>Bahan kurang? Ajukan pembelian</button>
      </div>

      {confirmSave && (
        <ConfirmModal
          title="Konfirmasi Simpan Realisasi Produksi"
          message="Pastikan jumlah roti jadi dan catatan sudah sesuai hasil di dapur."
          details={[
            ["Roti Manis", `${Number(form.x1) || 0} pcs`],
            ["Roti Tawar", `${Number(form.x2) || 0} pcs`],
            ["Kue Kering", `${Number(form.x3) || 0} pcs`],
            ["Produk Reject", `${Number(form.reject) || 0} pcs`],
            ["Potong Stok Bahan", form.deduct ? "Ya, otomatis sesuai resep" : "Tidak"],
          ]}
          confirmLabel="Ya, Simpan Realisasi"
          onConfirm={doSaveReport}
          onCancel={() => setConfirmSave(false)}
        />
      )}
      {deleteModal}
    </>
  );
}
