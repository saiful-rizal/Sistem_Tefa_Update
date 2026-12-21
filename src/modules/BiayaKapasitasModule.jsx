import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import { RingProgress } from "../components/RingProgress.jsx";
import StepModal from "../components/StepModal.jsx";
import { rp } from "../lib/format.js";
import { CAPACITY_RULES } from "../lib/roles.js";
import { COST_SPLIT, capacityOf, productionDaysOfMonth, dayName, ymd } from "../lib/pos.js";
import { PaginatedTable } from "../components/TablePagination.jsx";

const MODES = [
  { id: "rutin", title: "Rutin 10–15 kg", desc: "Produksi terjadwal Senin & Kamis dengan adonan 10 sampai 15 kg per hari." },
  { id: "penuh", title: "Penuh 25 kg", desc: "Memakai kapasitas maksimum 25 kg adonan per hari produksi." },
];

export default function BiayaKapasitasModule({ params, setParam, products, notify, inputSignal = 0 }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [updatedBanner, setUpdatedBanner] = useState(false);
  const lastSignal = useRef(0);

  const [draftMode, setDraftMode] = useState(params.kapasitasMode || "rutin");
  const [draftKg, setDraftKg] = useState(Number(params.kgBatch) || CAPACITY_RULES.routineKgMin);
  const [draftCustomSelected, setDraftCustomSelected] = useState(false);
  const [draftCustomVal, setDraftCustomVal] = useState("");
  const [draftModal, setDraftModal] = useState(Number(params.modalBulanan) || 0);

  const cap = capacityOf(params);
  const modal = Math.max(0, Number(params.modalBulanan) || 0);
  const days = productionDaysOfMonth();
  const kgHari = cap.mode === "penuh" ? CAPACITY_RULES.fullKg : Math.min(cap.max, Math.max(cap.min, Number(params.kgBatch) || cap.min));
  const routineOptions = Array.from(
    { length: CAPACITY_RULES.routineKgMax - CAPACITY_RULES.routineKgMin + 1 },
    (_, index) => CAPACITY_RULES.routineKgMin + index,
  );
  const kgBulan = kgHari * days.length;
  const modalHari = days.length ? modal / days.length : 0;
  const perKg = kgBulan ? modal / kgBulan : 0;
  const split = COST_SPLIT.map((c) => ({ ...c, rp: (modal * c.pct) / 100 }));
  const monthName = new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" });
  const todayStr = ymd();

  const rutinKg = (Number(params.kgBatch) || CAPACITY_RULES.routineKgMin) * days.length;
  const penuhKg = CAPACITY_RULES.fullKg * days.length;

  const openPopup = (startStep = 0) => {
    const curMode = capacityOf(params).mode;
    const curKg = Number(params.kgBatch) || CAPACITY_RULES.routineKgMin;
    const isCustom = Number.isFinite(curKg) && curKg > 0 && !routineOptions.includes(curKg);
    setDraftMode(curMode);
    setDraftKg(curKg);
    setDraftCustomSelected(isCustom);
    setDraftCustomVal(String(curKg));
    setDraftModal(Math.max(0, Number(params.modalBulanan) || 0));
    setModalOpen(startStep === 1 ? "step1" : "step0");
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      openPopup(0);
    }
  }, [inputSignal]);

  const effectiveDraftKg = draftMode === "penuh"
    ? CAPACITY_RULES.fullKg
    : draftCustomSelected
      ? Number(draftCustomVal)
      : Number(draftKg);

  const step1Valid = draftMode === "penuh" || (
    Number.isFinite(effectiveDraftKg) &&
    effectiveDraftKg >= CAPACITY_RULES.routineKgMin &&
    effectiveDraftKg <= CAPACITY_RULES.routineKgMax
  );
  const step2Valid = Number.isFinite(Number(draftModal)) && Number(draftModal) >= 0;

  const previewKgBulan = (step1Valid ? effectiveDraftKg : 0) * days.length;
  const previewModal = Math.max(0, Number(draftModal) || 0);
  const previewPerKg = previewKgBulan ? previewModal / previewKgBulan : 0;

  const applyPopup = () => {
    setParam("kapasitasMode", draftMode);
    if (draftMode === "rutin" && step1Valid) {
      setParam("kgBatch", effectiveDraftKg);
    }
    setParam("modalBulanan", previewModal);
    setModalOpen(false);
    setUpdatedBanner(true);
    if (notify) notify("Kapasitas dan alokasi biaya bulanan berhasil diperbarui.");
  };

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />Kapasitas <b>{cap.label}</b> & modal <b>{rp(modal)}</b> diterapkan ke perhitungan di layar.</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(false)}>Tutup</button>
        </div>
      )}

      <section className="card">
        <div className="module-card-title">
          <div>
            <h3>1. Pengaturan Kapasitas & Modal Aktif</h3>
            <p>Batas kapasitas dipakai di halaman Proses Produksi. Gunakan tombol <b>Input Kapasitas &amp; Modal</b> di pojok kanan atas untuk mengubah.</p>
          </div>
          <span className="chip-status ok"><span className="dot"></span>Aktif: {cap.label}</span>
        </div>
        <div className="popup-summary-grid">
          <div className="popup-summary-item"><span>Mode Kapasitas</span><strong>{cap.mode === "penuh" ? "Penuh 25 kg" : "Rutin 10–15 kg"}</strong></div>
          <div className="popup-summary-item"><span>Target Adonan / Hari</span><strong>{kgHari} kg</strong></div>
          <div className="popup-summary-item"><span>Modal Bulan {monthName}</span><strong>{rp(modal)}</strong></div>
          <div className="popup-summary-item"><span>Anggaran / Hari Produksi</span><strong>{rp(modalHari)}</strong></div>
        </div>
      </section>

      <section className="card">
        <div className="module-card-title">
          <div><h3>2. Pembagian biaya 60/20/10/10</h3><p>Setiap rupiah modal dibagi 60% bahan utama, 20% penunjang, 10% isian, dan 10% overhead.</p></div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
          {split.map((c) => (
            <div
              key={c.key}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                border: "1px solid var(--line)",
                borderRadius: 12,
                background: "#FAFCFB",
              }}
            >
              <RingProgress pct={c.pct} label={c.label} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)", lineHeight: 1.25 }}>{c.label}</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: "var(--green-dark)", marginTop: 2 }}>{rp(c.rp)}</div>
                <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>{c.note}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="module-grid three">
        <div className="card metric-card"><div className="metric-label">Hari produksi bulan ini</div><div className="metric-value">{days.length} hari</div><div className="metric-note">Setiap {CAPACITY_RULES.routineDays.join(" & ")}</div></div>
        <div className="card metric-card"><div className="metric-label">Total adonan bulan ini</div><div className="metric-value">{kgBulan} kg</div><div className="metric-note">{kgHari} kg × {days.length} hari</div></div>
        <div className="card metric-card"><div className="metric-label">Biaya per kg adonan</div><div className="metric-value">{rp(perKg)}</div><div className="metric-note">Modal ÷ total kg</div></div>
      </div>

      <section className="card">
        <div className="module-card-title"><div><h3>Jadwal & anggaran per hari produksi</h3><p>Anggaran modal harian dibagi sesuai persentase biaya. Hari ini ditandai.</p></div></div>
        <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Tanggal</th><th>Hari</th><th>Kapasitas</th>{split.map((c) => <th key={c.key}>{c.label} ({c.pct}%)</th>)}<th>Total</th></tr></thead>
          <tbody>
            {days.length === 0 && <tr><td colSpan={8} className="empty-cell">Tidak ada hari produksi bulan ini.</td></tr>}
            {days.map((d) => {
              const iso = ymd(d);
              return (
                <tr key={iso} className={iso === todayStr ? "row-today" : ""}>
                  <td>{iso}</td><td>{dayName(d)}{iso === todayStr && <span className="chip-status ok" style={{ marginLeft: 8 }}>Hari ini</span>}</td><td>{kgHari} kg</td>
                  {split.map((c) => <td key={c.key}>{rp((modalHari * c.pct) / 100)}</td>)}
                  <td><b>{rp(modalHari)}</b></td>
                </tr>
              );
            })}
          </tbody>
        </table></PaginatedTable>
      </section>

      <section className="card">
        <div className="module-card-title"><div><h3>Biaya resep per produk</h3><p>HPP tiap produk dibagi dengan persentase yang sama. Ubah HPP di menu Produk & Resep.</p></div></div>
        <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Produk</th><th>Harga jual</th><th>HPP</th>{split.map((c) => <th key={c.key}>{c.label}</th>)}<th>Margin</th></tr></thead>
          <tbody>{products.map((p) => (
            <tr key={p.id}><td><b>{p.name.replace("Roti Kering ", "Kue Kering ")}</b></td><td>{rp(p.price)}</td><td>{rp(p.hpp)}</td>
              {split.map((c) => <td key={c.key}>{rp((p.hpp * c.pct) / 100)}</td>)}
              <td><b>{p.price > 0 ? Math.round(((p.price - p.hpp) / p.price) * 100) : 0}%</b></td></tr>
          ))}</tbody>
        </table></PaginatedTable>
      </section>

      <section className="card">
        <div className="module-card-title"><div><h3>Perbandingan dua mode kapasitas</h3><p>Pada modal {rp(modal)} yang sama.</p></div></div>
        <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Mode</th><th>Kg per hari</th><th>Kg per bulan</th><th>Biaya per kg</th></tr></thead>
          <tbody>
            <tr className={cap.mode === "rutin" ? "row-today" : ""}><td><b>Rutin</b></td><td>{Number(params.kgBatch) || CAPACITY_RULES.routineKgMin} kg</td><td>{rutinKg} kg</td><td>{rutinKg ? rp(modal / rutinKg) : "-"}</td></tr>
            <tr className={cap.mode === "penuh" ? "row-today" : ""}><td><b>Penuh</b></td><td>{CAPACITY_RULES.fullKg} kg</td><td>{penuhKg} kg</td><td>{penuhKg ? rp(modal / penuhKg) : "-"}</td></tr>
          </tbody>
        </table></PaginatedTable>
      </section>

      {modalOpen && (
        <StepModal
          title="Input Kapasitas & Modal Bulanan"
          desc="Atur mode kapasitas produksi, target adonan, dan modal bulanan dalam 3 langkah."
          icon="coins"
          initialStep={modalOpen === "step1" ? 1 : 0}
          submitLabel="Terapkan & Tampilkan Hasil"
          onSubmit={applyPopup}
          onClose={() => setModalOpen(false)}
          steps={[
            {
              title: "Pilih Kapasitas",
              subtitle: "Tentukan mode kapasitas harian dan target berat adonan per hari produksi.",
              valid: step1Valid,
              invalidMsg: `Masukkan target adonan antara ${CAPACITY_RULES.routineKgMin} dan ${CAPACITY_RULES.routineKgMax} kg.`,
              content: (
                <>
                  <div className="mode-grid">
                    {MODES.map((m) => (
                      <button
                        type="button"
                        key={m.id}
                        className={"mode-card" + (draftMode === m.id ? " on" : "")}
                        onClick={() => setDraftMode(m.id)}
                        aria-pressed={draftMode === m.id}
                      >
                        <b>{m.title}</b>
                        <span>{m.desc}</span>
                      </button>
                    ))}
                  </div>
                  {draftMode === "rutin" && (
                    <div>
                      <label htmlFor="popup-kg-batch">Target Adonan per Hari Produksi</label>
                      <select
                        id="popup-kg-batch"
                        value={draftCustomSelected ? "custom" : String(draftKg)}
                        onChange={(e) => {
                          if (e.target.value === "custom") {
                            setDraftCustomSelected(true);
                            setDraftCustomVal(String(draftKg));
                          } else {
                            setDraftCustomSelected(false);
                            setDraftKg(Number(e.target.value));
                          }
                        }}
                      >
                        {routineOptions.map((kg) => <option key={kg} value={kg}>{kg} kg</option>)}
                        <option value="custom">Kustom ({CAPACITY_RULES.routineKgMin}–{CAPACITY_RULES.routineKgMax} kg)...</option>
                      </select>
                      {draftCustomSelected && (
                        <div style={{ marginTop: 10 }}>
                          <label htmlFor="popup-kg-custom">Jumlah Kustom ({CAPACITY_RULES.routineKgMin}–{CAPACITY_RULES.routineKgMax} kg)</label>
                          <input
                            id="popup-kg-custom"
                            type="number"
                            min={CAPACITY_RULES.routineKgMin}
                            max={CAPACITY_RULES.routineKgMax}
                            step="0.5"
                            value={draftCustomVal}
                            onChange={(e) => setDraftCustomVal(e.target.value)}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </>
              ),
            },
            {
              title: "Modal Bulanan",
              subtitle: `Masukkan total modal produksi untuk bulan ${monthName}.`,
              valid: step2Valid,
              invalidMsg: "Modal bulanan minimal Rp 0.",
              content: (
                <>
                  <div>
                    <label>Modal Bulan {monthName} (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      step="500000"
                      inputMode="numeric"
                      value={draftModal}
                      onChange={(e) => setDraftModal(Number(e.target.value))}
                      autoFocus
                    />
                  </div>
                  <div className="formula" style={{ marginTop: 0 }}>
                    Dengan {days.length} hari produksi bulan ini, anggaran rata-rata per hari adalah{" "}
                    <b>{rp(days.length ? previewModal / days.length : 0)}</b>.
                  </div>
                </>
              ),
            },
            {
              title: "Pratinjau Alokasi",
              subtitle: "Ringkasan pembagian biaya 60/20/10/10 yang akan ditampilkan di layar.",
              valid: step1Valid && step2Valid,
              content: (
                <div className="step-preview-box">
                  <div className="confirm-details">
                    <div className="confirm-detail-row"><span>Mode Kapasitas</span><b>{draftMode === "penuh" ? "Penuh 25 kg" : `Rutin (${effectiveDraftKg} kg/hari)`}</b></div>
                    <div className="confirm-detail-row"><span>Total Adonan Bulanan</span><b>{previewKgBulan} kg ({days.length} hari)</b></div>
                    <div className="confirm-detail-row"><span>Biaya per Kg Adonan</span><b>{rp(previewPerKg)}</b></div>
                    {COST_SPLIT.map((c) => (
                      <div className="confirm-detail-row" key={c.key}>
                        <span>{c.label} ({c.pct}%)</span>
                        <b>{rp((previewModal * c.pct) / 100)}</b>
                      </div>
                    ))}
                  </div>
                </div>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
