import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import StepModal from "../components/StepModal.jsx";
import { fmtQty } from "../lib/format.js";
import { dayNameID } from "../lib/optimasi-lp.js";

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
  inputSignal = 0,
}) {
  const snap = approved && approved.status === "approved" ? approved.snapshot : null;
  const today = dayNameID();
  const [openReport, setOpenReport] = useState(false);
  const [form, setForm] = useState({ reject: "", note: "", deduct: true });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const lastSignal = useRef(0);
  const upd = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current && snap) {
      lastSignal.current = inputSignal;
      setForm({ reject: "", note: "", deduct: true });
      setOpenReport(true);
    }
  }, [inputSignal, snap]);

  const renderRealisasiTable = (rows) => (
    <div className="data-table-wrap" style={{ marginTop: 14 }}>
      <table className="data-table" style={{ minWidth: 0 }}>
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Oleh</th>
            {products.map((product) => <th key={product.id}>{product.name}</th>)}
            <th>Reject</th>
            <th>Catatan</th>
            {canDeleteData && <th>Aksi</th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={products.length + (canDeleteData ? 5 : 4)} className="empty-cell">Belum ada realisasi.</td></tr>}
          {rows.slice(0, 15).map((r) => {
            const isPendingDel = !!pendingDeleteKeys["realisasi:" + r.id];
            return (
              <tr key={r.id} className={isPendingDel ? "row-pending-del" : undefined}>
                <td>
                  {r.date} <small>{r.day}</small>
                  {isPendingDel && <span className="chip-status warn" style={{ marginTop: 4, display: "inline-flex" }}><span className="dot"></span>Menunggu validasi hapus</span>}
                </td>
                <td>{r.by}</td>
                {products.map((product, index) => <td key={product.id}>{r[`x${index + 1}`] || 0}</td>)}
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
        ["Hasil", products.map((product, index) => `${product.name} ${deleteTarget[`x${index + 1}`] || 0}`).join(", ")],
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
          summary: `${target.date} • ${products.map((product, index) => `${product.name} ${target[`x${index + 1}`] || 0}`).join(", ")}`,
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
          {renderRealisasiTable(realisasi)}
        </div>
        {deleteModal}
      </>
    );
  }

  const hariRoti = today === "Senin" || today === "Kamis";
  const hariKering = today === "Selasa" || today === "Jumat";
  const todayItems = hariRoti ? snap.days.find((d) => d.group === "roti").items : hariKering ? snap.days.find((d) => d.group === "kering").items : [];
  const target = Object.fromEntries(products.map((product, index) => [
    product.id,
    index < 2 ? snap.cycle.roti[`x${index + 1}`] || 0 : snap.cycle.kering[`x${index + 1}`] || 0,
  ]));
  const monthlyTarget = Object.fromEntries(products.map((product, index) => [product.id, snap.monthly[`x${index + 1}`] || 0]));
  const done = Object.fromEntries(products.map((product) => [product.id, 0]));
  const since = new Date(approved.approvedAt).toISOString().slice(0, 10);
  realisasi.filter((r) => r.date >= since).forEach((row) => {
    products.forEach((product, index) => { done[product.id] += Number(row[`x${index + 1}`]) || 0; });
  });

  const fillTarget = () => {
    setForm((previous) => ({
      ...previous,
      ...Object.fromEntries(products.map((product, index) => [
        `x${index + 1}`,
        String((index < 2 ? hariRoti : hariKering) ? target[product.id] || 0 : 0),
      ])),
    }));
  };

  const hasAnyUnit = products.some((_, index) => (Number(form[`x${index + 1}`]) || 0) > 0);
  const totalInputUnits = products.reduce((sum, _, index) => sum + (Number(form[`x${index + 1}`]) || 0), 0);

  const doSaveReport = () => {
    const report = Object.fromEntries(products.map((_, index) => [`x${index + 1}`, Number(form[`x${index + 1}`]) || 0]));
    const ok = onReport({ ...report, reject: Number(form.reject) || 0, note: form.note, deduct: form.deduct });
    if (ok) {
      setUpdatedBanner(`Realisasi produksi (${totalInputUnits} pcs) tersimpan dan ditampilkan di capaian bulanan.`);
      setForm({ reject: "", note: "", deduct: true });
      setOpenReport(false);
    }
  };

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}

      <div className="module-grid three">
        <div className="card metric-card"><div className="metric-label">Hari ini</div><div className="metric-value">{today}</div><div className="metric-note">{hariRoti ? "Produksi roti manis & tawar" : hariKering ? "Produksi kue kering" : "Bukan hari produksi rutin"}</div></div>
        <div className="card metric-card"><div className="metric-label">Rencana disetujui</div><div className="metric-value" style={{ fontSize: 18 }}>{new Date(approved.approvedAt).toLocaleDateString("id-ID")}</div><div className="metric-note">oleh {approved.approvedBy}</div></div>
        <div className="card metric-card"><div className="metric-label">Realisasi tercatat</div><div className="metric-value">{realisasi.length}</div><div className="metric-note">laporan hasil produksi</div></div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div><h3>Perintah Kerja Hari Ini &amp; Kebutuhan Bahan</h3><p>Target per siklus dari rencana bulanan. Gunakan tombol <b>Catat Hasil Produksi</b> di pojok kanan atas untuk menginput realisasi.</p></div>
        </div>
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
        <div className="module-card-title"><div><h3>Capaian vs Target Bulanan</h3><p>Dihitung sejak rencana disetujui.</p></div></div>
        {products.map((p) => {
          const pct = monthlyTarget[p.id] > 0 ? Math.min(100, (done[p.id] / monthlyTarget[p.id]) * 100) : 0;
          return (<div className="progress-item" key={p.id}><div className="progress-label"><span>{p.name}</span><span>{done[p.id]} / {monthlyTarget[p.id]} unit ({Math.round(pct)}%)</span></div><div className="track"><div className="fill" style={{ width: pct + "%" }} /></div></div>);
        })}
        {renderRealisasiTable(realisasi)}
        <button type="button" className="pill" style={{ marginTop: 12 }} onClick={() => go("Pengajuan Bahan")}>Bahan kurang? Ajukan pembelian</button>
      </div>

      {openReport && (
        <StepModal
          title="Catat Realisasi Produksi"
          desc="Masukkan hasil produksi dapur dalam 3 langkah singkat."
          icon="layers"
          submitLabel="Simpan & Tampilkan Capaian"
          onSubmit={doSaveReport}
          onClose={() => setOpenReport(false)}
          steps={[
            {
              title: "Jumlah Hasil Jadi",
              subtitle: "Isi jumlah unit yang berhasil diproduksi untuk setiap produk.",
              valid: hasAnyUnit,
              invalidMsg: "Isi minimal satu produk dengan jumlah lebih dari nol.",
              content: (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12.5, color: "var(--muted)" }}>Klik untuk mengisi cepat angka sesuai target hari ini:</span>
                    <button type="button" className="pill" onClick={fillTarget}>Isi Sesuai Target</button>
                  </div>
                  <div className="inline-entry-grid" style={{ marginBottom: 0 }}>
                    {products.map((p, i) => (
                      <div key={p.id}>
                        <label>{p.name} (target {target[p.id] || 0})</label>
                        <input type="number" min="0" value={form["x" + (i + 1)] || ""} onChange={upd("x" + (i + 1))} placeholder="0" />
                      </div>
                    ))}
                  </div>
                </>
              ),
            },
            {
              title: "Reject & Bahan",
              subtitle: "Catat jumlah produk gagal (reject), catatan dapur, dan opsi pengurangan stok bahan.",
              valid: (Number(form.reject) || 0) >= 0,
              content: (
                <>
                  <div className="g-row2">
                    <div><label>Produk gagal / reject (pcs)</label><input type="number" min="0" value={form.reject} onChange={upd("reject")} placeholder="0" /></div>
                    <div><label>Catatan (opsional)</label><input value={form.note} onChange={upd("note")} placeholder="Contoh: semua matang merata" /></div>
                  </div>
                  <label className="chk" style={{ marginTop: 4 }}>
                    <input type="checkbox" checked={form.deduct} onChange={upd("deduct")} style={{ width: "auto", minHeight: 0 }} />
                    Kurangi stok bahan baku otomatis sesuai resep
                  </label>
                </>
              ),
            },
            {
              title: "Pratinjau & Simpan",
              subtitle: "Periksa ringkasan realisasi produksi sebelum disimpan ke layar.",
              valid: hasAnyUnit,
              content: (
                <div className="confirm-details">
                  {products.map((product, index) => (
                    <div className="confirm-detail-row" key={product.id}>
                      <span>{product.name}</span>
                      <b>{Number(form[`x${index + 1}`]) || 0} pcs</b>
                    </div>
                  ))}
                  <div className="confirm-detail-row"><span>Produk Reject</span><b>{Number(form.reject) || 0} pcs</b></div>
                  <div className="confirm-detail-row"><span>Potong Stok Bahan</span><b>{form.deduct ? "Ya, otomatis sesuai resep" : "Tidak"}</b></div>
                  {form.note && <div className="confirm-detail-row"><span>Catatan</span><b>{form.note}</b></div>}
                </div>
              ),
            },
          ]}
        />
      )}
      {deleteModal}
    </>
  );
}
