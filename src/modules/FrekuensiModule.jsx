import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import StepModal from "../components/StepModal.jsx";
import { rp } from "../lib/format.js";
import { compareFrequency, groupOf } from "../lib/stokjadi.js";
import { loadLocal, saveLocal } from "../lib/optimasi-lp.js";
import { PaginatedTable } from "../components/TablePagination.jsx";

export default function FrekuensiModule({ stokJadi, products, params, setParam, notify, inputSignal = 0, ovrProp, onChangeOvr }) {
  const [localOvr, setLocalOvr] = useState(() => loadLocal("tefa-frekuensi-ovr", {}));
  const ovr = ovrProp !== undefined ? ovrProp : localOvr;
  const setOvr = (updater) => {
    const next = typeof updater === "function" ? updater(ovr) : updater;
    if (onChangeOvr) onChangeOvr(next);
    else setLocalOvr(next);
  };
  const [modalOpen, setModalOpen] = useState(false);
  const [initialStep, setInitialStep] = useState(0);
  const [draftSetup, setDraftSetup] = useState(Number(params.biayaSetup) || 0);
  const [draftOvr, setDraftOvr] = useState({});
  const [updatedBanner, setUpdatedBanner] = useState(false);
  const lastSignal = useRef(0);

  useEffect(() => {
    saveLocal("tefa-frekuensi-ovr", ovr);
  }, [ovr]);

  const groupCount = (g) => products.filter((p) => groupOf(p) === g).length || 1;

  const dailyDemandOf = (p, overrideMap = ovr) => {
    const c = stokJadi[p.id];
    const auto = c && c.avg.value != null ? Math.round(c.avg.value) : 0;
    return overrideMap[p.id] != null ? overrideMap[p.id] : auto;
  };

  const openPopup = (stepIdx = 0) => {
    setDraftSetup(Number(params.biayaSetup) || 0);
    const nextOvr = {};
    products.forEach((p) => {
      nextOvr[p.id] = dailyDemandOf(p);
    });
    setDraftOvr(nextOvr);
    setInitialStep(stepIdx);
    setModalOpen(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      openPopup(0);
    }
  }, [inputSignal]);

  const applyPopup = () => {
    setParam("biayaSetup", Math.max(0, Number(draftSetup) || 0));
    const cleaned = {};
    products.forEach((p) => {
      cleaned[p.id] = Math.max(0, Number(draftOvr[p.id]) || 0);
    });
    setOvr(cleaned);
    setModalOpen(false);
    setUpdatedBanner(true);
    if (notify) notify("Simulasi frekuensi 1x vs 2x seminggu diperbarui di layar.");
  };

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />Perbandingan jadwal 1x vs 2x seminggu di layar telah dihitung ulang sesuai input Anda.</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(false)}>Tutup</button>
        </div>
      )}

      <div className="guide">
        <b>Pertanyaan yang dijawab:</b> kalau satu kali produksi (misalnya 400 pcs) tidak langsung habis, lebih baik produksi <b>sekali</b> atau <b>dua kali</b> seminggu?
        Sistem membandingkan berdasarkan <b>rata-rata penjualan per hari</b> dan <b>masa simpan</b> roti. Gunakan tombol input popup di bawah untuk mengubah biaya tetap atau perkiraan penjualan.
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="module-card-title">
          <div>
            <h3>Parameter Simulasi Frekuensi Aktif</h3>
            <p>Gunakan tombol <b>Input Simulasi Frekuensi</b> di pojok kanan atas untuk mengubah biaya tetap atau perkiraan penjualan.</p>
          </div>
          {Object.keys(ovr).length > 0 && (
            <button type="button" className="pill" onClick={() => { setOvr({}); if (notify) notify("Perkiraan penjualan dikembalikan ke rata-rata otomatis."); }}>
              Reset Otomatis
            </button>
          )}
        </div>
        <div className="popup-summary-grid">
          <div className="popup-summary-item">
            <span>Biaya Tetap / Produksi</span>
            <strong>{rp(params.biayaSetup || 0)}</strong>
          </div>
          {products.map((p) => (
            <div className="popup-summary-item" key={p.id}>
              <span>{p.name}</span>
              <strong>{dailyDemandOf(p)} pcs/hari</strong>
            </div>
          ))}
        </div>
      </div>

      {products.map((p) => {
        const c = stokJadi[p.id];
        const D = dailyDemandOf(p);
        const r = compareFrequency({ D, product: p, planQty: c.planQty, setupShare: (params.biayaSetup || 0) / groupCount(c.group) });
        const days = c.group === "roti" ? ["Senin & Kamis", "Senin"] : ["Selasa & Jumat", "Selasa"];
        const msg = D <= 0 ? "Isi perkiraan penjualan per hari lewat popup agar perbandingan muncul."
          : r.best.key === "satu" ? `Cukup produksi 1x seminggu (${days[1]}). Roti tahan ${r.shelf} hari, jadi satu kali produksi cukup untuk seminggu dan Anda menghemat biaya produksi.`
          : r.best.key === "dua" ? `Produksi 2x seminggu (${days[0]}) dengan jumlah mengikuti penjualan. Roti hanya tahan ${r.shelf} hari, jadi produksi 1x membuat penjualan hari-hari terakhir hilang.`
          : "Rencana sistem saat ini sudah yang paling menguntungkan.";
        const rencana = r.rows[0];
        return (
          <div className="card" key={p.id} style={{ marginBottom: 16 }}>
            <div className="module-card-title">
              <div>
                <h3>{p.name}</h3>
                <p>Tahan {r.shelf} hari • perkiraan terjual {D} pcs/hari (rata-rata sistem: {c.avg.value != null ? Math.round(c.avg.value) : "-"} pcs/hari)</p>
              </div>
            </div>
            <div className="guide" style={{ background: "#FFF8E6", borderColor: "#F5DFA3", color: "#7A4F01" }}><b>Saran:</b> {msg}</div>
            <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
              <thead><tr><th>Pilihan</th><th>Diproduksi/minggu</th><th>Terjual</th><th>Terbuang</th><th>Tak terlayani</th><th>Laba/minggu</th></tr></thead>
              <tbody>{r.rows.map((x) => (<tr key={x.key} style={x.key === r.best.key ? { background: "var(--green-soft)" } : null}>
                <td><b>{x.label}</b>{x.key === r.best.key && <small style={{ display: "block", color: "var(--green-text)" }}>paling menguntungkan</small>}</td>
                <td>{x.produced} pcs</td><td>{x.sold} pcs</td><td style={x.waste > 0 ? { color: "var(--red)", fontWeight: 700 } : null}>{x.waste} pcs</td><td>{x.unmet} pcs</td><td><b>{rp(x.laba)}</b></td></tr>))}</tbody>
            </table></PaginatedTable>
            {rencana.waste > 0 && <div className="formula">Dengan jumlah tetap seperti rencana, sekitar <b>{rencana.waste} pcs/minggu</b> terbuang (≈ {rp(rencana.waste * p.hpp)}). Gunakan saran produksi di menu Stok Barang Jadi.</div>}
          </div>
        );
      })}

      {modalOpen && (
        <StepModal
          title="Input Simulasi Frekuensi 1x vs 2x"
          desc="Atur biaya tetap produksi dan perkiraan penjualan harian tiap produk."
          icon="refresh"
          initialStep={initialStep}
          submitLabel="Terapkan & Tampilkan Hasil"
          onSubmit={applyPopup}
          onClose={() => setModalOpen(false)}
          steps={[
            {
              title: "Biaya Tetap",
              subtitle: "Masukkan biaya tetap (gas, listrik, tenaga) yang keluar setiap kali hari produksi dijalankan.",
              valid: Number(draftSetup) >= 0,
              invalidMsg: "Biaya tetap tidak boleh negatif.",
              content: (
                <>
                  <div>
                    <label>Biaya Tetap per Hari Produksi (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      step="10000"
                      value={draftSetup}
                      onChange={(e) => setDraftSetup(Number(e.target.value))}
                      autoFocus
                    />
                  </div>
                  <div className="formula" style={{ marginTop: 0 }}>
                    Semakin besar biaya tetap, produksi 1x seminggu menjadi lebih hemat untuk produk bermasa simpan panjang.
                  </div>
                </>
              ),
            },
            {
              title: "Perkiraan Terjual",
              subtitle: "Masukkan perkiraan penjualan rata-rata per hari (pcs/hari) untuk setiap produk.",
              valid: products.every((p) => Number(draftOvr[p.id] ?? 0) >= 0),
              invalidMsg: "Perkiraan penjualan tidak boleh bernilai negatif.",
              content: (
                <div className="inline-entry-grid" style={{ marginBottom: 0 }}>
                  {products.map((p) => (
                    <div key={p.id}>
                      <label>{p.name} (pcs/hari)</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={draftOvr[p.id] ?? 0}
                        onChange={(e) => setDraftOvr((prev) => ({ ...prev, [p.id]: Number(e.target.value) }))}
                      />
                    </div>
                  ))}
                </div>
              ),
            },
            {
              title: "Pratinjau Saran",
              subtitle: "Ringkasan jadwal paling menguntungkan sebelum ditampilkan di layar.",
              valid: true,
              content: (
                <div className="step-preview-box">
                  <div className="confirm-details">
                    {products.map((p) => {
                      const c = stokJadi[p.id];
                      const D = Number(draftOvr[p.id] ?? 0);
                      const sim = compareFrequency({ D, product: p, planQty: c.planQty, setupShare: (Number(draftSetup) || 0) / groupCount(c.group) });
                      return (
                        <div className="confirm-detail-row" key={p.id}>
                          <span>{p.name} ({D} pcs/hari)</span>
                          <b>{D <= 0 ? "Belum diisi" : `${sim.best.label} (${rp(sim.best.laba)}/mgg)`}</b>
                        </div>
                      );
                    })}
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
