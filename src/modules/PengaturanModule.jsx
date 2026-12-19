import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import StepModal from "../components/StepModal.jsx";
import { rp } from "../lib/format.js";

export default function PengaturanModule({ params = {}, setParam, notifPrefs = {}, setNotifPrefs, notify, inputSignal = 0 }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState({
    modal: params.modal ?? 750000,
    ovenJam: params.ovenJam ?? 8,
    mixerJam: params.mixerJam ?? 4,
    sdmJam: params.sdmJam ?? 16,
  });
  const [updatedBanner, setUpdatedBanner] = useState(false);
  const lastSignal = useRef(0);

  const upd = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  const openPopup = () => {
    setDraft({
      modal: params.modal ?? 750000,
      ovenJam: params.ovenJam ?? 8,
      mixerJam: params.mixerJam ?? 4,
      sdmJam: params.sdmJam ?? 16,
    });
    setModalOpen(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      openPopup();
    }
  }, [inputSignal]);

  const saveParams = () => {
    setModalOpen(false);
    if (!setParam) return;
    setParam("modal", Math.max(0, Number(draft.modal) || 0));
    setParam("ovenJam", Math.max(1, Number(draft.ovenJam) || 1));
    setParam("mixerJam", Math.max(1, Number(draft.mixerJam) || 1));
    setParam("sdmJam", Math.max(1, Number(draft.sdmJam) || 1));
    setUpdatedBanner(true);
    if (notify) notify("Parameter operasional berhasil disimpan dan diterapkan.");
  };

  const togglePref = (key) => {
    if (!setNotifPrefs) return;
    setNotifPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
    if (notify) notify("Preferensi notifikasi diperbarui.");
  };

  const prefList = [
    { key: "deadline", title: "Deadline pesanan mendekat", desc: "Tampilkan pengingat pesanan aktif di panel notifikasi" },
    { key: "lowStock", title: "Stok bahan di bawah minimum", desc: "Beri tanda peringatan ketika stok bahan baku menipis" },
    { key: "solver", title: "Hasil simulasi produksi", desc: "Tampilkan status simulasi harian di ringkasan notifikasi" },
  ];

  const step1Valid = draft.modal !== "" && Number(draft.modal) >= 0;
  const step2Valid = Number(draft.ovenJam) >= 1 && Number(draft.mixerJam) >= 1 && Number(draft.sdmJam) >= 1;

  return (
    <>
      {updatedBanner && (
        <div className="result-flash" style={{ marginBottom: 16 }}>
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />Parameter operasional harian telah diperbarui dan langsung berlaku di simulasi.</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(false)}>Tutup</button>
        </div>
      )}

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title">
            <div>
              <h3>Parameter Operasional Harian</h3>
              <p>Nilai ini dipakai sebagai batasan simulasi produksi harian. Gunakan tombol <b>Ubah Parameter</b> di pojok kanan atas untuk mengubah.</p>
            </div>
          </div>
          <div className="popup-summary-grid">
            <div className="popup-summary-item"><span>Modal Bahan Baku Harian</span><strong>{rp(params.modal ?? 750000)}</strong></div>
            <div className="popup-summary-item"><span>Kapasitas Oven</span><strong>{params.ovenJam ?? 8} jam/hari</strong></div>
            <div className="popup-summary-item"><span>Kapasitas Mixer</span><strong>{params.mixerJam ?? 4} jam/hari</strong></div>
            <div className="popup-summary-item"><span>Tenaga Kerja (SDM)</span><strong>{params.sdmJam ?? 16} jam/hari</strong></div>
          </div>
        </div>

        <div className="card">
          <div className="module-card-title">
            <div><h3>Preferensi Notifikasi</h3><p>Atur pengingat apa saja yang ingin ditampilkan.</p></div>
          </div>
          {prefList.map((item) => {
            const on = notifPrefs[item.key] !== false;
            return (
              <div className="setting-row" key={item.key}>
                <div><strong>{item.title}</strong><span>{item.desc}</span></div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  aria-label={item.title}
                  className={"toggle" + (on ? " on" : "")}
                  onClick={() => togglePref(item.key)}
                >
                  <i />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {modalOpen && (
        <StepModal
          title="Ubah Parameter Operasional Harian"
          desc="Atur modal harian dan kapasitas kerja dalam 3 langkah."
          icon="gear"
          submitLabel="Simpan & Terapkan"
          onSubmit={saveParams}
          onClose={() => setModalOpen(false)}
          steps={[
            {
              title: "Modal Harian",
              subtitle: "Tentukan batas modal belanja bahan baku harian.",
              valid: step1Valid,
              invalidMsg: "Modal harian minimal Rp 0.",
              content: (
                <div>
                  <label>Modal Bahan Baku Harian (Rp)</label>
                  <input type="number" min="0" step="50000" value={draft.modal} onChange={upd("modal")} autoFocus />
                </div>
              ),
            },
            {
              title: "Kapasitas Alat & SDM",
              subtitle: "Atur jam operasional maksimal oven, mixer, dan SDM per hari.",
              valid: step2Valid,
              invalidMsg: "Semua kapasitas minimal 1 jam/hari.",
              content: (
                <div className="plan-row3">
                  <div><label>Oven (jam/hari)</label><input type="number" min="1" step="0.5" value={draft.ovenJam} onChange={upd("ovenJam")} /></div>
                  <div><label>Mixer (jam/hari)</label><input type="number" min="1" step="0.5" value={draft.mixerJam} onChange={upd("mixerJam")} /></div>
                  <div><label>SDM (jam/hari)</label><input type="number" min="1" step="1" value={draft.sdmJam} onChange={upd("sdmJam")} /></div>
                </div>
              ),
            },
            {
              title: "Pratinjau & Simpan",
              subtitle: "Periksa parameter sebelum disimpan dan diterapkan ke simulasi.",
              valid: step1Valid && step2Valid,
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Modal Harian</span><b>{rp(Number(draft.modal) || 0)}</b></div>
                  <div className="confirm-detail-row"><span>Kapasitas Oven</span><b>{draft.ovenJam} jam/hari</b></div>
                  <div className="confirm-detail-row"><span>Kapasitas Mixer</span><b>{draft.mixerJam} jam/hari</b></div>
                  <div className="confirm-detail-row"><span>Tenaga Kerja (SDM)</span><b>{draft.sdmJam} jam/hari</b></div>
                </div>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
