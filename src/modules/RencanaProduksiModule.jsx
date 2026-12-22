import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import StepModal from "../components/StepModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { fmtQty } from "../lib/format.js";
import { dayNameID } from "../lib/optimasi-lp.js";
import { localYmd } from "../lib/stokjadi.js";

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
  const [matSearch, setMatSearch] = useState("");
  const [matFilter, setMatFilter] = useState("all");
  const [realSearch, setRealSearch] = useState("");
  const [realFilter, setRealFilter] = useState("all");
  const [realDateFrom, setRealDateFrom] = useState("");
  const [realDateTo, setRealDateTo] = useState("");
  const [realSort, setRealSort] = useState("newest");
  const [realPage, setRealPage] = useState(1);
  const [realPageSize, setRealPageSize] = useState(5);
  const [matPage, setMatPage] = useState(1);
  const [matPageSize, setMatPageSize] = useState(5);
  const lastSignal = useRef(0);
  const upd = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current && snap) {
      lastSignal.current = inputSignal;
      setForm({ reject: "", note: "", deduct: true });
      setOpenReport(true);
    }
  }, [inputSignal, snap]);

  const renderRealisasiTable = (rows) => {
    const q = realSearch.trim().toLowerCase();
    const filteredRows = rows
      .filter((r) => {
        const matchF =
          realFilter === "all" ||
          (realFilter === "reject" && Number(r.reject) > 0) ||
          (realFilter === "clean" && Number(r.reject) <= 0);
        const matchFrom = !realDateFrom || r.date >= realDateFrom;
        const matchTo = !realDateTo || r.date <= realDateTo;
        const matchQ = !q || `${r.date} ${r.day} ${r.by} ${r.note}`.toLowerCase().includes(q);
        return matchF && matchFrom && matchTo && matchQ;
      })
      .sort((a, b) => {
        if (realSort === "oldest") return a.date.localeCompare(b.date);
        if (realSort === "reject_desc") return Number(b.reject) - Number(a.reject);
        return b.date.localeCompare(a.date);
      });
    const totalPages = Math.max(1, Math.ceil(filteredRows.length / realPageSize));
    const safePage = Math.min(realPage, totalPages);
    const pagedRows = filteredRows.slice((safePage - 1) * realPageSize, safePage * realPageSize);
    return (
      <>
        <TableToolbar
          search={realSearch}
          onSearch={(v) => { setRealSearch(v); setRealPage(1); }}
          placeholder="Cari tanggal, petugas, atau catatan..."
          dateFrom={realDateFrom}
          onDateFrom={(v) => { setRealDateFrom(v); setRealPage(1); }}
          dateTo={realDateTo}
          onDateTo={(v) => { setRealDateTo(v); setRealPage(1); }}
          filter={realFilter}
          onFilter={(v) => { setRealFilter(v); setRealPage(1); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "clean", label: "Tanpa Reject" },
            { value: "reject", label: "Ada Reject" },
          ]}
          sort={realSort}
          onSort={(v) => { setRealSort(v); setRealPage(1); }}
          sorts={[
            { value: "newest", label: "Terbaru" },
            { value: "oldest", label: "Terlama" },
            { value: "reject_desc", label: "Reject terbanyak" },
          ]}
          total={rows.length}
          shown={filteredRows.length}
        />
        <PaginatedTable>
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
              {pagedRows.length === 0 && <tr><td colSpan={products.length + (canDeleteData ? 5 : 4)} className="empty-cell">{rows.length === 0 ? "Belum ada realisasi." : "Tidak ada data yang cocok dengan pencarian."}</td></tr>}
              {pagedRows.map((r) => {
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
        </PaginatedTable>
        <TablePagination
          page={safePage}
          totalPages={totalPages}
          total={filteredRows.length}
          pageSize={realPageSize}
          onPageChange={setRealPage}
          onPageSizeChange={(s) => { setRealPageSize(s); setRealPage(1); }}
        />
      </>
    );
  };

  const deleteModal = deleteTarget && (
    <ConfirmModal
      title={canValidateDelete ? "Hapus Catatan Realisasi?" : "Ajukan Hapus Catatan Realisasi?"}
      message={
        canValidateDelete
          ? "Catatan realisasi dikeluarkan dari daftar aktif dan disimpan di arsip agar dapat dipulihkan."
          : "Data tidak akan langsung terhapus. Permintaan penghapusan dikirim ke Admin Utama untuk divalidasi."
      }
      details={[
        ["Tanggal", `${deleteTarget.date} (${deleteTarget.day})`],
        ["Hasil", products.map((product, index) => `${product.name} ${deleteTarget[`x${index + 1}`] || 0}`).join(", ")],
        ["Dicatat oleh", deleteTarget.by],
      ]}
      note={canValidateDelete ? "Arsip mencatat siapa yang menghapus dan menyediakan opsi pemulihan." : "Data tetap tersimpan sampai divalidasi Admin Utama."}
      tone="danger"
      icon="trash"
      requireReason={!canValidateDelete}
      confirmLabel={canValidateDelete ? "Ya, Hapus & Arsipkan" : "Kirim Permintaan Hapus"}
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
  const approvedDate = new Date(approved.approvedAt);
  const since = Number.isNaN(approvedDate.getTime()) ? "0000" : localYmd(approvedDate);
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
        <div className="module-card-title" style={{ marginBottom: 12 }}>
          <div>
            <h3>Capaian vs Target Bulanan</h3>
            <p>Dihitung sejak rencana disetujui ({new Date(approved.approvedAt).toLocaleDateString("id-ID")}).</p>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 11.5, fontWeight: 600, color: "var(--muted)" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#157347", display: "inline-block" }} />
              Realisasi
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#E2E8F0", display: "inline-block" }} />
              Sisa Target
            </span>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
          {products.map((p) => {
            const tgt = monthlyTarget[p.id] || 0;
            const act = done[p.id] || 0;
            const pct = tgt > 0 ? Math.min(100, Math.round((act / tgt) * 100)) : 0;
            const r = 20;
            const circ = 2 * Math.PI * r;
            const dash = (pct / 100) * circ;
            return (
              <div
                key={p.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  border: "1px solid var(--line)",
                  borderRadius: 12,
                  background: "#FAFCFB",
                }}
              >
                <svg width="48" height="48" viewBox="0 0 48 48" style={{ flexShrink: 0 }} role="img" aria-label={`${p.name} ${pct}%`}>
                  <circle cx="24" cy="24" r={r} fill="none" stroke="#E2E8F0" strokeWidth="5" />
                  {pct > 0 && (
                    <circle
                      cx="24"
                      cy="24"
                      r={r}
                      fill="none"
                      stroke="#157347"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={`${dash} ${circ}`}
                      transform="rotate(-90 24 24)"
                    />
                  )}
                  <text x="24" y="28" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F172A">
                    {pct}%
                  </text>
                </svg>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)", lineHeight: 1.25 }}>{p.name}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                    {act.toLocaleString("id-ID")} / {tgt.toLocaleString("id-ID")} unit
                  </div>
                </div>
              </div>
            );
          })}
        </div>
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
        <h3 style={{ fontSize: 15, margin: "18px 0 6px" }}>Kebutuhan Bahan Siklus Ini</h3>
        {(() => {
          const allNeedRows = materials.map((m) => ({
            m,
            need: products.reduce((s, p) => s + (p.bom[m.id] || 0) * (todayItems.find((t) => t.pid === p.id)?.qty || 0), 0),
          }));
          const q = matSearch.trim().toLowerCase();
          const filteredMat = allNeedRows.filter(({ m, need }) => {
            const matchQ = !q || `${m.name} ${m.unit} ${m.category || ""}`.toLowerCase().includes(q);
            const matchF =
              matFilter === "all" ||
              (matFilter === "kurang" && need > m.stock) ||
              (matFilter === "cukup" && need <= m.stock) ||
              (matFilter === "needed" && need > 0);
            return matchQ && matchF;
          });
          const totalMatPages = Math.max(1, Math.ceil(filteredMat.length / matPageSize));
          const safeMatPage = Math.min(matPage, totalMatPages);
          const pagedMat = filteredMat.slice((safeMatPage - 1) * matPageSize, safeMatPage * matPageSize);
          return (
            <>
              <TableToolbar
                search={matSearch}
                onSearch={(v) => { setMatSearch(v); setMatPage(1); }}
                placeholder="Cari nama bahan atau satuan..."
                filter={matFilter}
                onFilter={(v) => { setMatFilter(v); setMatPage(1); }}
                filterLabel="Status"
                filters={[
                  { value: "all", label: "Semua" },
                  { value: "needed", label: "Dibutuhkan (> 0)" },
                  { value: "kurang", label: "Stok Kurang" },
                  { value: "cukup", label: "Stok Cukup" },
                ]}
                total={allNeedRows.length}
                shown={filteredMat.length}
              />
              <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
                <thead><tr><th>Bahan</th><th>Dibutuhkan</th><th>Stok Gudang</th></tr></thead>
                <tbody>
                  {pagedMat.length === 0 && (
                    <tr><td colSpan={3} className="empty-cell">Tidak ada bahan yang cocok dengan pencarian / filter.</td></tr>
                  )}
                  {pagedMat.map(({ m, need }) => (
                    <tr key={m.id}>
                      <td>{m.name}</td>
                      <td>{fmtQty(need)} {m.unit}</td>
                      <td style={need > m.stock ? { color: "var(--red)", fontWeight: 700 } : null}>{fmtQty(m.stock)} {m.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table></PaginatedTable>
              <TablePagination
                page={safeMatPage}
                totalPages={totalMatPages}
                total={filteredMat.length}
                pageSize={matPageSize}
                onPageChange={setMatPage}
                onPageSizeChange={(s) => { setMatPageSize(s); setMatPage(1); }}
              />
            </>
          );
        })()}
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Riwayat Realisasi Produksi</h3><p>{realisasi.length} laporan tercatat sejak rencana disetujui.</p></div></div>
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
