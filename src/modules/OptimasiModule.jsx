import React, { useState, useMemo, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import StepModal from "../components/StepModal.jsx";
import { rp } from "../lib/format.js";
import { solveMILP } from "../lib/optimasi-lp.js";

export default function OptimasiModule({ res, products, materials = [], params = {}, setParam, notify, go, inputSignal = 0 }) {
  const [inputOpen, setInputOpen] = useState(false);
  const [draft, setDraft] = useState(() => ({ ...params }));
  const [updatedBanner, setUpdatedBanner] = useState(false);
  const lastSignal = useRef(0);

  const rows = products.map((product, index) => [
    product.name,
    `X${index + 1}`,
    (res.x || [])[index] || 0,
    rp(product.margin),
    index === 0 ? "Pesanan minimum (Dmin)" : "Margin dan kapasitas tersedia",
  ]);
  const total = (res.x || []).reduce((sum, quantity) => sum + quantity, 0);

  const openPopup = () => {
    setDraft({ ...params });
    setInputOpen(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      openPopup();
    }
  }, [inputSignal]);

  const preview = useMemo(() => {
    if (!inputOpen) return res;
    return solveMILP({ ...params, ...draft }, materials, products);
  }, [inputOpen, draft, params, materials, products, res]);

  const applyPopup = () => {
    if (setParam) {
      ["modal", "ovenJam", "mixerJam", "sdmJam", "orderMin"].forEach((k) => {
        setParam(k, Number(draft[k]) || 0);
      });
    }
    setInputOpen(false);
    setUpdatedBanner(true);
    if (notify) notify("Input simulasi target harian diterapkan. Hasil optimasi di layar diperbarui.");
  };

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />Hasil simulasi MILP diperbarui: <b>{res.status}</b> • Laba maks <b>{rp(res.profit)}</b> ({total.toLocaleString("id-ID")} unit).</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(false)}>Tutup</button>
        </div>
      )}

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Parameter Simulasi Target Harian</h3>
            <p>Gunakan tombol <b>Input Simulasi</b> di pojok kanan atas untuk mengubah modal, kapasitas, atau pesanan khusus.</p>
          </div>
          <span className={"chip-status " + (res.status === "Optimal" ? "ok" : "err")}><span className="dot"></span>{res.status}</span>
        </div>
        <div className="popup-summary-grid">
          <div className="popup-summary-item"><span>Modal Harian</span><strong>{rp(params.modal || 0)}</strong></div>
          <div className="popup-summary-item"><span>Kapasitas Oven</span><strong>{params.ovenJam || 0} jam</strong></div>
          <div className="popup-summary-item"><span>Kapasitas Mixer</span><strong>{params.mixerJam || 0} jam</strong></div>
          <div className="popup-summary-item"><span>Kapasitas SDM</span><strong>{params.sdmJam || 0} jam</strong></div>
          <div className="popup-summary-item"><span>Pesanan Khusus Min.</span><strong>{params.orderMin || 0} unit</strong></div>
        </div>
      </div>

      <div className="module-grid four">
        <div className="card metric-card">
          <div className="metric-label">Status solver</div>
          <div className="metric-value" style={{ color: res.status === "Optimal" ? "var(--green-text)" : "var(--red)" }}>{res.status}</div>
          <div className="metric-note">
            {res.status === "Optimal" ? "Semua kendala (modal, alat, SDM, stok, Dmin/Dmax) terpenuhi" : res.reason || "Infeasible"}
          </div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Laba maksimum</div>
          <div className="metric-value">{rp(res.profit)}</div>
          <div className="metric-note">Dari {rp(res.revenue)} pendapatan</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Total produksi</div>
          <div className="metric-value">{total.toLocaleString("id-ID")} <small>unit</small></div>
          <div className="metric-note">Bottleneck: {res.bottleneck} ({res.bottleneckPct}%)</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Pesanan khusus</div>
          <div className="metric-value">{(res.x || [])[0] || 0} <small>unit</small></div>
          <div className="metric-note">{products[0] ? `${products[0].name} sebagai Dmin` : "Tidak ada produk terdaftar"}</div>
        </div>
      </div>

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title">
            <div><h3>Rekomendasi keputusan produksi</h3><p>Kuantitas optimal hasil MILP sadar-stok gudang.</p></div>
            <span className={"chip-status " + (res.status === "Optimal" ? "ok" : "err")}>
              <span className="dot"></span>{res.status === "Optimal" ? "Layak" : "Cek batasan"}
            </span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead><tr><th>Produk</th><th>Variabel</th><th>Jumlah</th><th>Margin/unit</th><th>Alasan</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r[0]}><td><b>{r[0]}</b></td><td>{r[1]}</td><td><b>{r[2]} unit</b></td><td>{r[3]}</td><td>{r[4]}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="formula">
            <b>Model PDF:</b> Max Z = Σ Mi·Xi &nbsp;•&nbsp; Σ HPPi·Xi ≤ modal &nbsp;•&nbsp; Σ tik·Xi ≤ Kk &nbsp;•&nbsp; Σ aij·Xi ≤ stok<sub>j</sub> &nbsp;•&nbsp; Dmin ≤ Xi ≤ Dmax
          </div>
        </div>
        <div className="card">
          <div className="module-card-title">
            <div><h3>Langkah berikutnya</h3><p>Jalankan keputusan secara berurutan.</p></div>
          </div>
          <div className="module-list">
            {["Validasi stok bahan baku", "Tetapkan jadwal produksi", "Konfirmasi pesanan pelanggan"].map((x, i) => (
              <div className="module-list-row" key={x}>
                <div className="row-icon">{i + 1}</div>
                <div className="row-main">
                  <strong>{x}</strong>
                  <span>
                    {i === 0 ? "Stok live menentukan batas solver" : i === 1 ? "Alokasikan oven, mixer, dan SDM" : "Kirim waktu selesai ke pelanggan"}
                  </span>
                </div>
                <button className="pill" onClick={() => go(i === 0 ? "Bahan Baku" : i === 1 ? "Penjadwalan" : "Pesanan")}>Buka</button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {inputOpen && (
        <StepModal
          title="Input Simulasi Target Harian"
          desc="Masukkan modal dan kapasitas untuk menjalankan optimasi MILP."
          icon="target"
          submitLabel="Terapkan & Tampilkan Hasil"
          onSubmit={applyPopup}
          onClose={() => setInputOpen(false)}
          steps={[
            {
              title: "Modal & Pesanan",
              subtitle: "Tentukan batas modal harian bahan baku dan pesanan minimum Roti Manis.",
              valid: Number(draft.modal) >= 0 && Number(draft.orderMin) >= 0,
              invalidMsg: "Modal dan pesanan minimum tidak boleh negatif.",
              content: (
                <>
                  <div>
                    <label>Modal Bahan Baku Harian (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      step="50000"
                      value={draft.modal ?? 0}
                      onChange={(e) => setDraft((d) => ({ ...d, modal: Number(e.target.value) }))}
                      autoFocus
                    />
                  </div>
                  <div>
                    <label>Pesanan Khusus Roti Manis Minimum (unit)</label>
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
              title: "Kapasitas Alat & SDM",
              subtitle: "Atur jam operasional oven, mixer, dan tenaga kerja per hari.",
              valid: Number(draft.ovenJam) > 0 && Number(draft.mixerJam) > 0 && Number(draft.sdmJam) > 0,
              invalidMsg: "Kapasitas oven, mixer, dan SDM harus lebih dari nol.",
              content: (
                <div className="plan-row3">
                  <div><label>Oven (jam/hari)</label><input type="number" min="1" step="0.5" value={draft.ovenJam ?? 8} onChange={(e) => setDraft((d) => ({ ...d, ovenJam: Number(e.target.value) }))} /></div>
                  <div><label>Mixer (jam/hari)</label><input type="number" min="1" step="0.5" value={draft.mixerJam ?? 4} onChange={(e) => setDraft((d) => ({ ...d, mixerJam: Number(e.target.value) }))} /></div>
                  <div><label>SDM (jam/hari)</label><input type="number" min="1" step="1" value={draft.sdmJam ?? 16} onChange={(e) => setDraft((d) => ({ ...d, sdmJam: Number(e.target.value) }))} /></div>
                </div>
              ),
            },
            {
              title: "Pratinjau Hasil MILP",
              subtitle: "Hasil perhitungan optimasi sebelum diterapkan ke layar utama.",
              valid: true,
              content: (
                <div className="step-preview-box">
                  <div className="confirm-details">
                    <div className="confirm-detail-row"><span>Status Solver</span><b style={{ color: preview.status === "Optimal" ? "var(--green-text)" : "var(--red)" }}>{preview.status}</b></div>
                    <div className="confirm-detail-row"><span>Laba Maksimum</span><b>{rp(preview.profit)}</b></div>
                    <div className="confirm-detail-row"><span>Pendapatan</span><b>{rp(preview.revenue)}</b></div>
                    <div className="confirm-detail-row"><span>Total Unit Produksi</span><b>{(preview.x || []).reduce((a, b) => a + b, 0)} unit</b></div>
                    {products.map((p, idx) => (
                      <div className="confirm-detail-row" key={p.id}>
                        <span>Target {p.name}</span>
                        <b>{(preview.x || [])[idx] || 0} unit</b>
                      </div>
                    ))}
                  </div>
                  {preview.status !== "Optimal" && <div className="infeasible" style={{ marginTop: 0 }}>{preview.reason}</div>}
                </div>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
