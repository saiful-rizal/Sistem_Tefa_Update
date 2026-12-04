import React from "react";
import Icon from "../components/Icon.jsx";
import { rp, fmtQty } from "../lib/format.js";

export default function PeramalanModule({ res, materials, coverage, canFinance = true, canOptimasi = false, go }) {
  const crit = materials.filter((m) => {
    const c = coverage[m.id];
    return c && (c.status === "Kritis" || c.status === "Habis");
  });
  return (
    <>
      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title">
            <div><h3>Perkiraan Permintaan 7 Hari</h3><p>Estimasi kebutuhan harian berdasarkan pola penjualan & pesanan aktif.</p></div>
            <span className="chip-status ok"><span className="dot"></span>Estimasi Mingguan</span>
          </div>
          <div className="module-list">
            {["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"].map((d, i) => (
              <div className="module-list-row" key={d}>
                <div className="row-main"><strong>{d}</strong><span>{i < 5 ? "Hari aktif kampus" : "Akhir pekan"}</span></div>
                <div style={{ width: "42%" }}><div className="track"><div className="fill" style={{ width: 58 + i * 5 + "%" }} /></div></div>
                <div className="row-end">{110 + i * 14}<small>unit</small></div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="module-card-title">
            <div><h3>Kesiapan Stok Bahan</h3><p>Menunjukkan bahan apa saja yang perlu diperhatikan sebelum produksi berjalan.</p></div>
          </div>
          {crit.length === 0 ? (
            <div className="help-card">
              <div className="row-icon">✓</div>
              <div><b>Stok Mendukung Rencana</b><p>Semua bahan berada di atas batas minimum untuk rencana {res.x1 + res.x2 + res.x3} unit.</p></div>
            </div>
          ) : (
            <div className="help-card">
              <div className="row-icon">!</div>
              <div><b>{crit.length} Bahan Kritis</b><p>{crit.map((m) => m.name).join(", ")} berada di bawah batas minimum. Segera tambah atau ajukan pembelian.</p></div>
            </div>
          )}
          <div style={{ height: 10 }} />
          <div className="module-list">
            {materials.map((m) => {
              const c = coverage[m.id];
              if (!c) return null;
              return (
                <div className="module-list-row" key={m.id}>
                  <div className="row-main">
                    <strong>{m.name}</strong>
                    <span>Pakai {fmtQty(c.need)} {m.unit}/hari • sisa {fmtQty(c.left)} {m.unit}</span>
                  </div>
                  <div className="row-end">
                    {c.daysLabel} {c.daysLabel !== "Belum terpakai" ? "hari" : ""}<small>{c.suggest7 > 0.05 ? "beli " + fmtQty(Math.ceil(c.suggest7 * 10) / 10) + " " + m.unit : "cukup"}</small>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div><h3>Rekomendasi Produksi Saat Ini</h3><p>Angka terhubung langsung dengan stok gudang yang tersedia sekarang.</p></div>
          {canOptimasi && go && (
            <button type="button" className="primary-btn" onClick={() => go("Optimasi")}>
              Buka Simulasi Target <Icon name="arrowR" size={14} />
            </button>
          )}
        </div>
        <div className="formula">
          <b>Target saat ini:</b> Roti Manis {res.x1} unit • Roti Tawar {res.x2} unit • Kue Kering {res.x3} unit {canFinance ? ` • Estimasi laba ${rp(res.profit)}` : ""}
        </div>
      </div>
    </>
  );
}
