import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import { rp } from "../lib/format.js";

export default function PengaturanModule({ params = {}, setParam, notifPrefs = {}, setNotifPrefs, notify }) {
  const [draft, setDraft] = useState({
    modal: params.modal ?? 750000,
    ovenJam: params.ovenJam ?? 8,
    mixerJam: params.mixerJam ?? 4,
    sdmJam: params.sdmJam ?? 16,
  });
  const [confirmSave, setConfirmSave] = useState(false);

  const upd = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  const saveParams = () => {
    setConfirmSave(false);
    if (!setParam) return;
    setParam("modal", Math.max(0, Number(draft.modal) || 0));
    setParam("ovenJam", Math.max(1, Number(draft.ovenJam) || 1));
    setParam("mixerJam", Math.max(1, Number(draft.mixerJam) || 1));
    setParam("sdmJam", Math.max(1, Number(draft.sdmJam) || 1));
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

  return (
    <div className="module-grid two">
      <form className="card" onSubmit={(e) => { e.preventDefault(); setConfirmSave(true); }}>
        <div className="module-card-title">
          <div>
            <h3>Parameter Operasional Harian</h3>
            <p>Nilai ini dipakai sebagai batasan simulasi produksi harian.</p>
          </div>
          <button type="submit" className="primary-btn"><Icon name="check" size={14} /> Simpan</button>
        </div>
        <div className="gudang-form">
          <div><label>Modal bahan baku harian (Rp)</label><input type="number" min="0" step="50000" value={draft.modal} onChange={upd("modal")} /></div>
          <div className="plan-row3">
            <div><label>Oven (jam/hari)</label><input type="number" min="1" step="0.5" value={draft.ovenJam} onChange={upd("ovenJam")} /></div>
            <div><label>Mixer (jam/hari)</label><input type="number" min="1" step="0.5" value={draft.mixerJam} onChange={upd("mixerJam")} /></div>
            <div><label>SDM (jam/hari)</label><input type="number" min="1" step="1" value={draft.sdmJam} onChange={upd("sdmJam")} /></div>
          </div>
        </div>
      </form>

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
      {confirmSave && (
        <ConfirmModal
          title="Simpan Pengaturan Parameter?"
          message="Perubahan ini akan langsung memperbarui perhitungan simulasi produksi harian."
          details={[
            ["Modal harian", rp(Number(draft.modal) || 0)],
            ["Kapasitas oven", `${draft.ovenJam} jam/hari`],
            ["Kapasitas mixer", `${draft.mixerJam} jam/hari`],
            ["Tenaga kerja (SDM)", `${draft.sdmJam} jam/hari`],
          ]}
          confirmLabel="Ya, Simpan Pengaturan"
          onConfirm={saveParams}
          onCancel={() => setConfirmSave(false)}
        />
      )}
    </div>
  );
}
