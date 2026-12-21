import React, { useState, useEffect, useMemo, useRef } from "react";
import Icon from "../components/Icon.jsx";
import StepModal from "../components/StepModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { rp, fmtQty } from "../lib/format.js";
import { loadLocal, saveLocal, predictCoverage } from "../lib/optimasi-lp.js";

const DEFAULT_CFG = {
  focusProductId: "ALL",
  trendPct: 0,
  horizonDays: 7,
  safetyPct: 10,
  customDailyTotal: "",
};

const DAY_WEIGHTS = [
  { day: "Senin", note: "Hari aktif kampus", factor: 1.0 },
  { day: "Selasa", note: "Hari aktif kampus", factor: 0.95 },
  { day: "Rabu", note: "Hari aktif kampus", factor: 1.02 },
  { day: "Kamis", note: "Hari aktif kampus", factor: 1.08 },
  { day: "Jumat", note: "Menjelang akhir pekan", factor: 1.15 },
  { day: "Sabtu", note: "Akhir pekan", factor: 0.85 },
  { day: "Minggu", note: "Akhir pekan", factor: 0.78 },
];

export default function PeramalanModule({ res, products, materials, coverage, canFinance = true, canOptimasi = false, go, notify, inputSignal = 0, cfgProp, onChangeCfg }) {
  const [localCfg, setLocalCfg] = useState(() => ({ ...DEFAULT_CFG, ...loadLocal("tefa-peramalan-cfg", {}) }));
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const cfg = cfgProp !== undefined ? { ...DEFAULT_CFG, ...cfgProp } : localCfg;
  const setCfg = (updater) => {
    const next = typeof updater === "function" ? updater(cfg) : updater;
    if (onChangeCfg) onChangeCfg(next);
    else setLocalCfg(next);
  };
  const [inputOpen, setInputOpen] = useState(false);
  const [draft, setDraft] = useState(cfg);
  const [updatedBanner, setUpdatedBanner] = useState(false);
  const [matSearch, setMatSearch] = useState("");
  const [matFilter, setMatFilter] = useState("all");
  const lastSignal = useRef(0);

  useEffect(() => {
    saveLocal("tefa-peramalan-cfg", cfg);
  }, [cfg]);

  const computeForecast = (c) => {
    const basePerProduct = products.map((p, idx) => ({
      product: p,
      base: Math.max(0, Number((res.x || [])[idx]) || 0),
    }));
    const baseTotal = basePerProduct.reduce((s, x) => s + x.base, 0) || 120;
    const trendMult = 1 + (Number(c.trendPct) || 0) / 100;
    const customNum = c.customDailyTotal !== "" && Number(c.customDailyTotal) > 0 ? Number(c.customDailyTotal) : null;

    const targetProducts = basePerProduct.map(({ product, base }) => {
      if (c.focusProductId !== "ALL" && product.id !== c.focusProductId) {
        return { product, daily: 0 };
      }
      if (customNum != null) {
        if (c.focusProductId === product.id) return { product, daily: Math.round(customNum * trendMult) };
        const share = baseTotal > 0 ? base / baseTotal : 1 / Math.max(1, products.length);
        return { product, daily: Math.round(customNum * share * trendMult) };
      }
      return { product, daily: Math.round(base * trendMult) };
    });

    const dailyTotal = targetProducts.reduce((s, x) => s + x.daily, 0);
    const horizon = Math.max(1, Number(c.horizonDays) || 7);
    const safetyMult = 1 + Math.max(0, Number(c.safetyPct) || 0) / 100;

    const weeklyRows = DAY_WEIGHTS.map((d) => ({
      ...d,
      units: Math.round(dailyTotal * d.factor),
    }));
    const maxUnits = Math.max(1, ...weeklyRows.map((w) => w.units));

    const dailyUsage = {};
    const remainAfterHorizon = {};
    materials.forEach((m) => {
      const needPerDay = targetProducts.reduce((s, { product, daily }) => s + daily * ((product.bom || {})[m.id] || 0), 0);
      dailyUsage[m.id] = needPerDay;
      const totalNeedWithSafety = needPerDay * horizon * safetyMult;
      remainAfterHorizon[m.id] = (m.stock || 0) - needPerDay;
      m._horizonNeed = totalNeedWithSafety;
    });

    const forecastCov = predictCoverage(materials, dailyUsage, Object.fromEntries(materials.map((m) => [m.id, m.stock])));
    const materialRows = materials.map((m) => {
      const needDay = dailyUsage[m.id] || 0;
      const horizonNeed = needDay * horizon * safetyMult;
      const suggestBuy = Math.max(0, horizonNeed - (m.stock || 0));
      const cInfo = forecastCov[m.id] || coverage[m.id] || { daysLabel: "Belum terpakai", status: "Aman" };
      return {
        m,
        needDay,
        horizonNeed,
        suggestBuy,
        daysLabel: cInfo.daysLabel,
        status: suggestBuy > 0.05 ? (m.stock <= 0 ? "Habis" : "Kritis") : cInfo.status,
      };
    });

    const estProfit = targetProducts.reduce((s, x) => s + x.daily * (x.product.margin || 0), 0) * horizon;
    const totalHorizonUnits = dailyTotal * horizon;

    return { targetProducts, dailyTotal, horizon, safetyMult, weeklyRows, maxUnits, materialRows, estProfit, totalHorizonUnits };
  };

  const fc = useMemo(() => computeForecast(cfg), [cfg, res, products, materials, coverage]);
  const previewFc = useMemo(() => (inputOpen ? computeForecast(draft) : fc), [inputOpen, draft, res, products, materials, coverage, fc]);

  const crit = fc.materialRows.filter((r) => r.status === "Kritis" || r.status === "Habis" || r.suggestBuy > 0.05);
  const filteredMatRows = fc.materialRows.filter(({ m, suggestBuy }) => {
    const q = matSearch.trim().toLowerCase();
    const matchQ = !q || `${m.name} ${m.id} ${m.unit || ""}`.toLowerCase().includes(q);
    const matchF =
      matFilter === "all" ||
      (matFilter === "kurang" && suggestBuy > 0.05) ||
      (matFilter === "cukup" && suggestBuy <= 0.05);
    return matchQ && matchF;
  });
  const matPg = usePagination(filteredMatRows, 100);
  const productTargets = fc.targetProducts.filter((t) => t.daily > 0).map((t) => `${t.product.name} ${t.daily.toLocaleString("id-ID")} unit/hr`).join(" • ") || "0 unit";
  const focusLabel = cfg.focusProductId === "ALL" ? "Semua Produk" : (products.find((p) => p.id === cfg.focusProductId) || {}).name || cfg.focusProductId;

  const openPopup = () => {
    setDraft({ ...cfg });
    setInputOpen(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      openPopup();
    }
  }, [inputSignal]);

  const applyPopup = () => {
    const next = {
      focusProductId: draft.focusProductId || "ALL",
      trendPct: Number(draft.trendPct) || 0,
      horizonDays: Math.max(1, Number(draft.horizonDays) || 7),
      safetyPct: Math.max(0, Number(draft.safetyPct) || 0),
      customDailyTotal: draft.customDailyTotal === "" ? "" : Math.max(0, Number(draft.customDailyTotal) || 0),
    };
    setCfg(next);
    setInputOpen(false);
    setUpdatedBanner(true);
    if (notify) notify("Prediksi permintaan & kebutuhan bahan diperbarui di layar.");
  };

  const resetCfg = () => {
    setCfg(DEFAULT_CFG);
    setUpdatedBanner(false);
    if (notify) notify("Prediksi dikembalikan ke pengaturan dasar sistem.");
  };

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />Prediksi {fc.horizon} hari ditampilkan: total <b>{fc.totalHorizonUnits.toLocaleString("id-ID")} unit</b> ({crit.length} bahan perlu disiapkan).</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(false)}>Tutup</button>
        </div>
      )}

      <div className="card">
        <div className="module-card-title" style={{ marginBottom: 12 }}>
          <div><h3>Perkiraan Permintaan 7 Hari</h3><p>Estimasi kebutuhan harian ({fc.dailyTotal.toLocaleString("id-ID")} unit/hari rata-rata) berdasarkan input prediksi Anda.</p></div>
          <span className="chip-status ok"><span className="dot"></span>{cfg.trendPct > 0 ? `Naik ${cfg.trendPct}%` : cfg.trendPct < 0 ? `Turun ${Math.abs(cfg.trendPct)}%` : "Normal"} Tren</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
          {fc.weeklyRows.map((d) => {
            const pct = fc.maxUnits > 0 ? Math.min(100, Math.round((d.units / fc.maxUnits) * 100)) : 0;
            const r = 20;
            const circ = 2 * Math.PI * r;
            const dash = (pct / 100) * circ;
            return (
              <div
                key={d.day}
                title={`${d.day}: ${d.units.toLocaleString("id-ID")} unit • ${d.note}`}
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
                <svg width="48" height="48" viewBox="0 0 48 48" style={{ flexShrink: 0 }} role="img" aria-label={`${d.day} ${d.units} unit`}>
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
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)", lineHeight: 1.25 }}>{d.day}</div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                    {d.units.toLocaleString("id-ID")} unit
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Parameter Prediksi Permintaan</h3>
            <p>Gunakan tombol <b>Input Prediksi</b> di pojok kanan atas untuk memasukkan skenario permintaan dan periode hari.</p>
          </div>
          {(cfg.trendPct !== 0 || cfg.horizonDays !== 7 || cfg.focusProductId !== "ALL" || cfg.customDailyTotal !== "" || cfg.safetyPct !== 10) && (
            <button type="button" className="pill" onClick={resetCfg}>Reset Default</button>
          )}
        </div>
        <div className="popup-summary-grid">
          <div className="popup-summary-item"><span>Fokus Produk</span><strong>{focusLabel}</strong></div>
          <div className="popup-summary-item"><span>Penyesuaian Tren</span><strong>{cfg.trendPct > 0 ? `Naik ${cfg.trendPct}%` : cfg.trendPct < 0 ? `Turun ${Math.abs(cfg.trendPct)}%` : "Normal (0%)"}</strong></div>
          <div className="popup-summary-item"><span>Periode Prediksi</span><strong>{fc.horizon} hari</strong></div>
          <div className="popup-summary-item"><span>Stok Pengaman</span><strong>{cfg.safetyPct}%</strong></div>
          <div className="popup-summary-item"><span>Estimasi Total ({fc.horizon} hr)</span><strong>{fc.totalHorizonUnits.toLocaleString("id-ID")} unit</strong></div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div><h3>Kesiapan Stok Bahan ({fc.horizon} Hari)</h3><p>Kebutuhan bahan untuk {fc.totalHorizonUnits.toLocaleString("id-ID")} unit ditambah cadangan {cfg.safetyPct}%.</p></div>
        </div>
        {crit.length === 0 ? (
          <div className="help-card">
            <div className="row-icon">OK</div>
            <div><b>Stok Mendukung Prediksi</b><p>Semua bahan mencukupi untuk kebutuhan {fc.horizon} hari ({fc.totalHorizonUnits.toLocaleString("id-ID")} unit).</p></div>
          </div>
        ) : (
          <div className="help-card">
            <div className="row-icon">INFO</div>
            <div><b>{crit.length} Bahan Perlu Disiapkan</b><p>{crit.map((x) => x.m.name).join(", ")} kurang untuk memenuhi prediksi {fc.horizon} hari.</p></div>
          </div>
        )}
        <div style={{ height: 10 }} />
        <TableToolbar
          search={matSearch}
          onSearch={(v) => { setMatSearch(v); matPg.resetPage(); }}
          placeholder="Cari nama bahan atau satuan..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); matPg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); matPg.resetPage(); }}
          filter={matFilter}
          onFilter={(v) => { setMatFilter(v); matPg.resetPage(); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "kurang", label: "Perlu Beli" },
            { value: "cukup", label: "Cukup" },
          ]}
          total={fc.materialRows.length}
          shown={filteredMatRows.length}
        />
        <PaginatedTable>
          <table className="data-table">
            <thead>
              <tr>
                <th>Bahan</th>
                <th>Pakai / Hari</th>
                <th>Butuh ({fc.horizon} hr)</th>
                <th>Sisa Stok</th>
                <th>Tahan</th>
                <th>Rekomendasi</th>
              </tr>
            </thead>
            <tbody>
              {matPg.paged.length === 0 && (
                <tr><td colSpan={6} className="empty-cell">Tidak ada bahan yang cocok dengan pencarian / filter.</td></tr>
              )}
              {matPg.paged.map(({ m, needDay, horizonNeed, suggestBuy, daysLabel }) => (
                <tr key={m.id}>
                  <td><b>{m.name}</b><small style={{ display: "block", color: "var(--muted)" }}>{m.id}</small></td>
                  <td>{fmtQty(needDay)} {m.unit}</td>
                  <td>{fmtQty(horizonNeed)} {m.unit}</td>
                  <td>{fmtQty(m.stock)} {m.unit}</td>
                  <td>{daysLabel} {daysLabel !== "Belum terpakai" ? "hari" : ""}</td>
                  <td>
                    {suggestBuy > 0.05 ? (
                      <span className="chip-status warn"><span className="dot"></span>Beli {fmtQty(Math.ceil(suggestBuy * 10) / 10)} {m.unit}</span>
                    ) : (
                      <span className="chip-status ok"><span className="dot"></span>Cukup</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </PaginatedTable>
        <TablePagination
          page={matPg.page}
          totalPages={matPg.totalPages}
          total={matPg.total}
          pageSize={matPg.pageSize}
          onPageChange={matPg.setPage}
          onPageSizeChange={matPg.setPageSize}
        />
      </div>

      <div className="card">
        <div className="module-card-title">
          <div><h3>Rekomendasi Produksi Sesuai Prediksi</h3><p>Angka terhubung langsung dengan stok gudang yang tersedia sekarang.</p></div>
          {canOptimasi && go && (
            <button type="button" className="primary-btn" onClick={() => go("Optimasi")}>
              Buka Simulasi Target <Icon name="arrowR" size={14} />
            </button>
          )}
        </div>
        <div className="formula">
          <b>Target harian prediksi:</b> {productTargets}{canFinance ? ` • Estimasi laba ${fc.horizon} hari: ${rp(fc.estProfit)}` : ""}
        </div>
      </div>

      {inputOpen && (
        <StepModal
          title="Input Prediksi Permintaan & Bahan"
          desc="Isi skenario prediksi dalam 3 langkah untuk melihat perkiraan permintaan dan kebutuhan bahan di layar."
          icon="trend"
          submitLabel="Hitung & Tampilkan Prediksi"
          onSubmit={applyPopup}
          onClose={() => setInputOpen(false)}
          steps={[
            {
              title: "Fokus & Tren",
              subtitle: "Pilih produk yang ingin diprediksi serta persentase kenaikan/penurunan permintaan.",
              valid: draft.customDailyTotal === "" || Number(draft.customDailyTotal) >= 0,
              invalidMsg: "Target harian kustom tidak boleh negatif.",
              content: (
                <>
                  <div>
                    <label>Fokus Produk</label>
                    <select value={draft.focusProductId} onChange={(e) => setDraft((d) => ({ ...d, focusProductId: e.target.value }))}>
                      <option value="ALL">Semua Produk (sesuai proporsi rencana)</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="g-row2">
                    <div>
                      <label>Penyesuaian Tren Permintaan ({draft.trendPct > 0 ? `Naik ${draft.trendPct}%` : draft.trendPct < 0 ? `Turun ${Math.abs(draft.trendPct)}%` : "Normal 0%"})</label>
                      <input
                        type="range"
                        min="-50"
                        max="100"
                        step="5"
                        value={draft.trendPct}
                        onChange={(e) => setDraft((d) => ({ ...d, trendPct: Number(e.target.value) }))}
                      />
                    </div>
                    <div>
                      <label>Target Harian Kustom (unit/hari, opsional)</label>
                      <input
                        type="number"
                        min="0"
                        step="5"
                        placeholder="Kosongkan = ikut hasil optimasi"
                        value={draft.customDailyTotal}
                        onChange={(e) => setDraft((d) => ({ ...d, customDailyTotal: e.target.value }))}
                      />
                    </div>
                  </div>
                </>
              ),
            },
            {
              title: "Periode & Pengaman",
              subtitle: "Tentukan berapa hari ke depan yang ingin diprediksi beserta persentase cadangan bahan.",
              valid: Number(draft.horizonDays) >= 1 && Number(draft.safetyPct) >= 0,
              invalidMsg: "Periode minimal 1 hari dan cadangan pengaman minimal 0%.",
              content: (
                <div className="g-row2">
                  <div>
                    <label>Periode Prediksi</label>
                    <select value={draft.horizonDays} onChange={(e) => setDraft((d) => ({ ...d, horizonDays: Number(e.target.value) }))}>
                      <option value={7}>7 Hari (1 Minggu)</option>
                      <option value={14}>14 Hari (2 Minggu)</option>
                      <option value={30}>30 Hari (1 Bulan)</option>
                    </select>
                  </div>
                  <div>
                    <label>Stok Pengaman / Buffer (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="5"
                      value={draft.safetyPct}
                      onChange={(e) => setDraft((d) => ({ ...d, safetyPct: Number(e.target.value) }))}
                    />
                  </div>
                </div>
              ),
            },
            {
              title: "Pratinjau Prediksi",
              subtitle: "Ringkasan hasil prediksi yang akan ditampilkan di layar.",
              valid: true,
              content: (
                <div className="step-preview-box">
                  <div className="confirm-details">
                    <div className="confirm-detail-row"><span>Rata-rata Produksi / Hari</span><b>{previewFc.dailyTotal.toLocaleString("id-ID")} unit/hari</b></div>
                    <div className="confirm-detail-row"><span>Total Permintaan ({previewFc.horizon} hari)</span><b>{previewFc.totalHorizonUnits.toLocaleString("id-ID")} unit</b></div>
                    <div className="confirm-detail-row"><span>Bahan Perlu Dibeli</span><b>{previewFc.materialRows.filter((r) => r.suggestBuy > 0.05).length} jenis bahan</b></div>
                    {canFinance && <div className="confirm-detail-row"><span>Estimasi Laba ({previewFc.horizon} hari)</span><b style={{ color: "var(--green-text)" }}>{rp(previewFc.estProfit)}</b></div>}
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
