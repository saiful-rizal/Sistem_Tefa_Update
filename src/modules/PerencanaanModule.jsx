import React, { useMemo, useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import StepModal from "../components/StepModal.jsx";
import { rp, fmtQty } from "../lib/format.js";
import { planMonthly, scenarios, WEEKS } from "../lib/optimasi-lp.js";

export default function PerencanaanModule({ demandCaps = {}, plan, params, setParam, products, materials, approved, onApprove, onRevoke, go, notify, inputSignal = 0 }) {
  const [confirmAction, setConfirmAction] = useState(null);
  const [inputOpen, setInputOpen] = useState(false);
  const [draft, setDraft] = useState(() => ({ ...params }));
  const [updatedBanner, setUpdatedBanner] = useState(false);
  const lastSignal = useRef(0);

  const sc = useMemo(() => scenarios(params, products, materials), [params, products, materials]);
  const m = plan.monthly;
  const isApproved = approved && approved.status === "approved";
  const stale = isApproved && approved.snapshot && (approved.snapshot.modal !== plan.modal || approved.snapshot.monthly.profit !== plan.monthly.profit);
  const pct = (v) => Math.round(v * 100) + "%";
  const hasRealDemand = Object.values(demandCaps).some((c) => c && c.real);

  const openInput = () => {
    setDraft({ ...params });
    setInputOpen(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      openInput();
    }
  }, [inputSignal]);

  const previewPlan = useMemo(() => {
    if (!inputOpen) return plan;
    const planProducts = draft.useDemand
      ? products.map((product) => (demandCaps[product.id] ? { ...product, dmax: demandCaps[product.id].cap } : product))
      : products;
    return planMonthly({ ...params, ...draft }, planProducts, materials);
  }, [inputOpen, draft, params, products, materials, demandCaps, plan]);

  const applyInput = () => {
    ["modalBulanan", "ovenJam", "mixerJam", "sdmJam", "orderMin", "useDemand"].forEach((k) => {
      setParam(k, k === "useDemand" ? !!draft[k] : Number(draft[k]) || 0);
    });
    setInputOpen(false);
    setUpdatedBanner(true);
    if (notify) notify("Input modal & kapasitas diterapkan. Rencana bulanan di layar diperbarui.");
  };

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />Hasil perencanaan bulanan di layar telah dihitung ulang sesuai input terbaru (Laba {rp(m.profit)}).</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(false)}>Tutup</button>
        </div>
      )}

      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Modal bulanan</div><div className="metric-value">{rp(plan.modal)}</div><div className="metric-note">{WEEKS} minggu • 16 siklus produksi</div></div>
        <div className="card metric-card"><div className="metric-label">Prediksi omzet penjualan</div><div className="metric-value">{rp(m.revenue)}</div><div className="metric-note">{m.units.toLocaleString("id-ID")} unit terjual</div></div>
        <div className="card metric-card"><div className="metric-label">Laba maksimal</div><div className="metric-value" style={{ color: "var(--green-text)" }}>{rp(m.profit)}</div><div className="metric-note">Margin {pct(plan.margin || 0)} • ROI {pct(plan.roi || 0)}</div></div>
        <div className="card metric-card"><div className="metric-label">Belanja bahan baku</div><div className="metric-value">{rp(plan.belanja || 0)}</div><div className="metric-note">Sudah dikurangi stok & ditambah stok pengaman</div></div>
      </div>

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title">
            <div><h3>1. Ringkasan modal & kapasitas</h3><p>Gunakan tombol <b>Input Modal &amp; Kapasitas</b> di pojok kanan atas untuk mengubah angka.</p></div>
            <span className={"chip-status " + (plan.status === "Optimal" ? "ok" : "err")}><span className="dot"></span>Solver {plan.status}</span>
          </div>
          <div className="popup-summary-grid">
            <div className="popup-summary-item"><span>Modal Bulanan</span><strong>{rp(params.modalBulanan)}</strong></div>
            <div className="popup-summary-item"><span>Kapasitas Oven</span><strong>{params.ovenJam} jam/hari</strong></div>
            <div className="popup-summary-item"><span>Kapasitas Mixer</span><strong>{params.mixerJam} jam/hari</strong></div>
            <div className="popup-summary-item"><span>Kapasitas SDM</span><strong>{params.sdmJam} jam/hari</strong></div>
            <div className="popup-summary-item"><span>Pesanan Khusus Roti Manis</span><strong>{params.orderMin || 0} unit/siklus</strong></div>
            <div className="popup-summary-item"><span>Batas Penjualan Nyata</span><strong>{params.useDemand ? "Aktif" : "Tidak aktif"}</strong></div>
          </div>
          <div className="formula" style={{ marginTop: 12 }}>
            {hasRealDemand ? Object.values(demandCaps).filter(Boolean).map((c) => `${c.name} ≤ ${c.cap} pcs/siklus`).join(" • ") : "Pembatasan penjualan nyata aktif setelah ada catatan penjualan di menu Stok Barang Jadi."}
          </div>
          {plan.status !== "Optimal" && <div className="infeasible">{plan.reason}</div>}
          {plan.belanjaMelebihiModal && <div className="infeasible" style={{ background: "var(--amber-soft)", color: "var(--amber)" }}>Perkiraan belanja bahan baku melebihi modal bulanan. Tambah modal atau kurangi stok pengaman.</div>}
        </div>

        <div className="card">
          <div className="module-card-title"><div><h3>Status rencana</h3><p>Admin Produksi hanya bekerja dari rencana yang disetujui.</p></div>
            <span className={"chip-status " + (isApproved ? "ok" : "warn")}><span className="dot"></span>{isApproved ? "Disetujui" : "Draft"}</span></div>
          {isApproved ? (
            <div className="formula" style={{ marginTop: 0 }}>
              Disetujui oleh <b>{approved.approvedBy}</b> pada {new Date(approved.approvedAt).toLocaleString("id-ID")}.<br />
              Modal terkunci {rp(approved.snapshot.modal)} • Laba {rp(approved.snapshot.monthly.profit)}.
              {stale && <><br /><b style={{ color: "var(--amber)" }}>Input sudah berubah dari versi yang disetujui.</b> Terbitkan ulang agar Admin Produksi memakai angka terbaru.</>}
            </div>
          ) : (
            <div className="formula" style={{ marginTop: 0 }}>Rencana masih draft. Admin Produksi belum melihat perintah kerja bulan ini.</div>
          )}
          <div className="module-actions" style={{ marginTop: 14, flexWrap: "wrap" }}>
            <button type="button" className="primary-btn" disabled={plan.status !== "Optimal"} onClick={() => setConfirmAction("approve")}><Icon name="check" size={14} /> {isApproved ? "Terbitkan ulang" : "Setujui & terbitkan"}</button>
            {isApproved && <button type="button" className="pill" onClick={() => setConfirmAction("revoke")}>Tarik rencana</button>}
            <button type="button" className="pill" onClick={() => go("Pengajuan Bahan")}>Lihat pengajuan bahan</button>
          </div>
        </div>
      </div>

      {inputOpen && (
        <StepModal
          title="Input Modal & Kapasitas Bulanan"
          desc="Lengkapi 3 langkah berikut untuk menghitung ulang rencana produksi & belanja bulanan."
          icon="wallet"
          submitLabel="Terapkan & Tampilkan Hasil"
          onSubmit={applyInput}
          onClose={() => setInputOpen(false)}
          steps={[
            {
              title: "Modal & Pesanan",
              subtitle: "Atur anggaran modal bulanan dan minimum pesanan khusus Roti Manis per siklus.",
              valid: Number(draft.modalBulanan) >= 0 && Number(draft.orderMin) >= 0,
              invalidMsg: "Modal bulanan dan pesanan minimum tidak boleh bernilai negatif.",
              content: (
                <>
                  <div>
                    <label>Modal Bulanan (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      step="500000"
                      value={draft.modalBulanan ?? 0}
                      onChange={(e) => setDraft((d) => ({ ...d, modalBulanan: Number(e.target.value) }))}
                      autoFocus
                    />
                    <input
                      type="range"
                      min="3000000"
                      max="60000000"
                      step="500000"
                      value={Math.min(60000000, Math.max(3000000, Number(draft.modalBulanan) || 0))}
                      onChange={(e) => setDraft((d) => ({ ...d, modalBulanan: Number(e.target.value) }))}
                      style={{ marginTop: 6 }}
                    />
                  </div>
                  <div>
                    <label>Pesanan Khusus Roti Manis Minimum per Siklus (unit)</label>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      value={draft.orderMin ?? 0}
                      onChange={(e) => setDraft((d) => ({ ...d, orderMin: Number(e.target.value) }))}
                    />
                  </div>
                </>
              ),
            },
            {
              title: "Kapasitas & Aturan",
              subtitle: "Tentukan jam kerja oven, mixer, SDM per hari serta opsi pembatasan sesuai penjualan nyata.",
              valid: Number(draft.ovenJam) > 0 && Number(draft.mixerJam) > 0 && Number(draft.sdmJam) > 0,
              invalidMsg: "Kapasitas oven, mixer, dan SDM harus lebih dari nol.",
              content: (
                <>
                  <div className="plan-row3">
                    <div><label>Oven (jam/hari)</label><input type="number" min="1" step="0.5" value={draft.ovenJam ?? 8} onChange={(e) => setDraft((d) => ({ ...d, ovenJam: Number(e.target.value) }))} /></div>
                    <div><label>Mixer (jam/hari)</label><input type="number" min="1" step="0.5" value={draft.mixerJam ?? 4} onChange={(e) => setDraft((d) => ({ ...d, mixerJam: Number(e.target.value) }))} /></div>
                    <div><label>SDM (jam kerja/hari)</label><input type="number" min="1" step="1" value={draft.sdmJam ?? 16} onChange={(e) => setDraft((d) => ({ ...d, sdmJam: Number(e.target.value) }))} /></div>
                  </div>
                  <label className="chk" style={{ marginTop: 4 }}>
                    <input
                      type="checkbox"
                      checked={!!draft.useDemand}
                      disabled={!hasRealDemand}
                      onChange={(e) => setDraft((d) => ({ ...d, useDemand: e.target.checked }))}
                    />
                    Batasi produksi sesuai penjualan nyata
                  </label>
                  <div className="formula" style={{ marginTop: 0 }}>
                    {hasRealDemand
                      ? Object.values(demandCaps).filter(Boolean).map((c) => `${c.name} ≤ ${c.cap} pcs/siklus`).join(" • ")
                      : "Aktif setelah ada catatan penjualan di menu Stok Barang Jadi."}
                  </div>
                </>
              ),
            },
            {
              title: "Pratinjau Hasil",
              subtitle: "Ringkasan proyeksi hasil bulanan yang akan ditampilkan di layar.",
              valid: true,
              content: (
                <div className="step-preview-box">
                  <div className="confirm-details">
                    <div className="confirm-detail-row"><span>Status Solver</span><b style={{ color: previewPlan.status === "Optimal" ? "var(--green-text)" : "var(--red)" }}>{previewPlan.status}</b></div>
                    <div className="confirm-detail-row"><span>Modal Bulanan</span><b>{rp(previewPlan.modal)}</b></div>
                    <div className="confirm-detail-row"><span>Prediksi Omzet</span><b>{rp(previewPlan.monthly.revenue)}</b></div>
                    <div className="confirm-detail-row"><span>Laba Maksimal</span><b style={{ color: "var(--green-text)" }}>{rp(previewPlan.monthly.profit)}</b></div>
                    <div className="confirm-detail-row"><span>Belanja Bahan Baku</span><b>{rp(previewPlan.belanja || 0)}</b></div>
                    <div className="confirm-detail-row"><span>Alokasi Modal</span><b>Roti {previewPlan.split ? previewPlan.split.rotiPct : 0}% • Kering {previewPlan.split ? 100 - previewPlan.split.rotiPct : 0}%</b></div>
                  </div>
                  {previewPlan.status !== "Optimal" && (
                    <div className="infeasible" style={{ marginTop: 0 }}>{previewPlan.reason}</div>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {confirmAction === "approve" && (
        <ConfirmModal
          title={isApproved ? "Terbitkan Ulang Rencana Bulanan?" : "Setujui & Terbitkan Rencana Bulanan?"}
          message="Rencana ini akan menjadi perintah kerja resmi bagi Admin Produksi."
          details={[
            ["Modal bulanan", rp(plan.modal)],
            ["Proyeksi omzet", rp(m.revenue)],
            ["Estimasi laba", rp(m.profit)],
          ]}
          confirmLabel="Ya, Terbitkan"
          onConfirm={() => { setConfirmAction(null); onApprove(); }}
          onCancel={() => setConfirmAction(null)}
        />
      )}
      {confirmAction === "revoke" && (
        <ConfirmModal
          title="Tarik Kembali Rencana ke Draft?"
          message="Admin Produksi tidak lagi melihat perintah kerja bulan ini sampai rencana diterbitkan ulang."
          tone="warn"
          confirmLabel="Ya, Tarik ke Draft"
          onConfirm={() => { setConfirmAction(null); onRevoke(); }}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {plan.status === "Optimal" && (
        <>
          <div className="module-grid two">
            <div className="card">
              <div className="module-card-title"><div><h3>2. Alokasi modal otomatis</h3><p>Solver mencari pembagian modal terbaik antara siklus roti dan siklus kering.</p></div></div>
              <div className="split-bar"><div style={{ width: plan.split.rotiPct + "%" }}>Roti {plan.split.rotiPct}%</div><div style={{ width: 100 - plan.split.rotiPct + "%" }} className="k">Kering {100 - plan.split.rotiPct}%</div></div>
              <div className="data-table-wrap"><table className="data-table" style={{ minWidth: 0 }}>
                <thead><tr><th>Kelompok</th><th>Hari</th><th>Modal/bulan</th><th>Modal/siklus</th></tr></thead>
                <tbody>
                  <tr><td><b>Roti Manis + Tawar</b></td><td>Senin & Kamis</td><td>{rp(plan.split.roti)}</td><td>{rp(plan.split.perCycleRoti)}</td></tr>
                  <tr><td><b>Roti Kering</b></td><td>Selasa & Jumat</td><td>{rp(plan.split.kering)}</td><td>{rp(plan.split.perCycleKering)}</td></tr>
                </tbody></table></div>
              <div className="formula"><b>Faktor pembatas:</b> {plan.bottleneck.name} ({plan.bottleneck.pct}%). Sisa modal tidak terpakai {rp(plan.sisaModal)}.</div>
            </div>
            <div className="card">
              <div className="module-card-title"><div><h3>Proyeksi keuangan bulanan</h3><p>Dampak langsung ke penjualan dan laba.</p></div></div>
              {[["Omzet penjualan", rp(m.revenue)], ["Biaya produksi (HPP)", rp(m.hpp)], ["Bahan baku (resep)", rp(plan.bahanTerpakai)], ["Tenaga, energi & lain-lain", rp(plan.overhead)], ["Laba bersih", rp(m.profit)], ["Sisa kas modal", rp(plan.sisaModal)]].map((x) => (
                <div className="setting-row" key={x[0]}><div><strong>{x[0]}</strong></div><b>{x[1]}</b></div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="module-card-title"><div><h3>3. Rencana produksi & penjualan</h3><p>Hasil optimasi MILP: jumlah per siklus dikalikan 8 siklus.</p></div></div>
            <div className="data-table-wrap"><table className="data-table">
              <thead><tr><th>Produk</th><th>Hari produksi</th><th>Per siklus</th><th>Per bulan</th><th>Omzet</th><th>HPP</th><th>Laba</th></tr></thead>
              <tbody>{plan.perProduct.map((p) => (<tr key={p.id}><td><b>{p.name}</b></td><td>{p.days}</td><td>{p.perCycle} unit</td><td><b>{p.monthly.toLocaleString("id-ID")} unit</b></td><td>{rp(p.revenue)}</td><td>{rp(p.hpp)}</td><td><b>{rp(p.profit)}</b></td></tr>))}</tbody>
            </table></div>
          </div>

          <div className="card">
            <div className="module-card-title"><div><h3>4. Daftar belanja bahan baku</h3><p>Kebutuhan resep sebulan dikurangi stok gudang, ditambah stok pengaman. Bahan cepat rusak dibeli mingguan.</p></div>
              <button className="pill" onClick={() => window.print()}><Icon name="download" size={14} /> Cetak</button></div>
            <div className="data-table-wrap"><table className="data-table">
              <thead><tr><th>Bahan</th><th>Kebutuhan bulan</th><th>Stok kini</th><th>Stok pengaman</th><th>Perlu dibeli</th><th>Harga</th><th>Biaya</th><th>Jadwal beli</th></tr></thead>
              <tbody>
                {plan.shopping.map((s) => (<tr key={s.id}><td><b>{s.name}</b></td><td>{fmtQty(s.need)} {s.unit}</td><td>{fmtQty(s.stock)} {s.unit}</td><td>{fmtQty(s.safety)} {s.unit}</td><td><b>{fmtQty(s.buy)} {s.unit}</b></td><td>{rp(s.price)}/{s.unit}</td><td>{rp(s.cost)}</td><td>{s.freq}{s.perWeek ? <small style={{ display: "block", color: "var(--muted)" }}>{fmtQty(s.perWeek)} {s.unit} per minggu</small> : null}</td></tr>))}
                <tr><td colSpan={6}><b>Total belanja</b></td><td colSpan={2}><b>{rp(plan.belanja)}</b></td></tr>
              </tbody>
            </table></div>
          </div>

          <div className="module-grid two">
            <div className="card">
              <div className="module-card-title"><div><h3>5. Kalender produksi {WEEKS} minggu</h3><p>Senin & Kamis roti; Selasa & Jumat kue kering.</p></div></div>
              <div className="data-table-wrap"><table className="data-table" style={{ minWidth: 0 }}>
                <thead><tr><th>Minggu</th><th>Hari</th><th>Perintah produksi</th><th>Omzet</th></tr></thead>
                <tbody>{plan.days.map((d, i) => (<tr key={i}><td>{d.week}</td><td>{d.day}</td><td>{d.items.map((it) => `${it.qty} ${it.name}`).join(" • ")}</td><td>{rp(d.revenue)}</td></tr>))}</tbody>
              </table></div>
            </div>
            <div className="card">
              <div className="module-card-title"><div><h3>6. Prediksi: jika modal berubah</h3><p>Bandingkan skenario modal terhadap penjualan dan laba.</p></div></div>
              <div className="data-table-wrap"><table className="data-table" style={{ minWidth: 0 }}>
                <thead><tr><th>Modal</th><th>Unit</th><th>Omzet</th><th>Laba</th><th>ROI</th></tr></thead>
                <tbody>{sc.map((s) => (<tr key={s.factor} style={s.factor === 1 ? { background: "var(--green-soft)" } : null}><td><b>{rp(s.modal)}</b>{s.factor === 1 && <small style={{ display: "block" }}>saat ini</small>}</td><td>{s.status === "Optimal" ? s.units.toLocaleString("id-ID") : "Kosong"}</td><td>{s.status === "Optimal" ? rp(s.revenue) : "Kosong"}</td><td><b>{s.status === "Optimal" ? rp(s.profit) : "tidak layak"}</b></td><td>{s.status === "Optimal" ? pct(s.roi) : "Kosong"}</td></tr>))}</tbody>
              </table></div>
              <div className="formula">Jika laba berhenti naik meski modal ditambah, pembatasnya adalah kapasitas atau permintaan (Dmax), bukan modal.</div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
