import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import { rp, fmtQty } from "../lib/format.js";
import { stockStatusClass } from "../lib/solver.js";

export default function GudangModule({ res, materials, logs, coverage, stockValue, onSetStock, canFinance = true, canAdjust = true, go, roleId }) {
  const [editId, setEditId] = useState(null);
  const [editVal, setEditVal] = useState("");
  const kritisList = materials.filter((m) => {
    const c = coverage[m.id];
    return c && (c.status === "Kritis" || c.status === "Habis");
  });

  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card">
          <div className="metric-label">{canFinance ? "Nilai persediaan" : "Jenis bahan"}</div>
          <div className="metric-value">{canFinance ? rp(stockValue) : materials.length}</div>
          <div className="metric-note">{materials.length} jenis bahan baku</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Bahan kritis / habis</div>
          <div className="metric-value" style={kritisList.length ? { color: "var(--red)" } : { color: "var(--green-text)" }}>{kritisList.length}</div>
          <div className="metric-note">Di bawah stok minimum</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Kendala stok</div>
          <div className="metric-value" style={{ fontSize: 18 }}>{res.bottleneck}</div>
          <div className="metric-note">{res.bottleneckPct}% utilisasi rencana</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Riwayat keluar-masuk</div>
          <div className="metric-value">{logs.length}</div>
          <div className="metric-note">Catatan mutasi gudang</div>
        </div>
      </div>

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title">
            <div>
              <h3>Prediksi Daya Tahan & Saran Belanja</h3>
              <p>Perkiraan berdasarkan pemakaian harian dari simulasi produksi.</p>
            </div>
          </div>
          <div className="module-list">
            {materials.map((m) => {
              const c = coverage[m.id] || { need: 0, left: m.stock, daysLabel: "—", suggest7: 0, status: "Aman" };
              return (
                <div className="module-list-row" key={m.id}>
                  <div
                    className="row-icon"
                    style={{ background: c.status === "Aman" ? "var(--green-soft)" : c.status === "Waspada" ? "var(--blue-soft)" : "var(--amber-soft)" }}
                  >
                    {m.id.replace("RM", "")}
                  </div>
                  <div className="row-main">
                    <strong>{m.name} — {fmtQty(c.left)} {m.unit}</strong>
                    <span>
                      Pakai {fmtQty(c.need)} {m.unit}/hari • tahan {c.daysLabel} {c.daysLabel !== "Belum terpakai" ? "hari" : ""} • saran 7 hari:{" "}
                      {c.suggest7 > 0.05 ? fmtQty(Math.ceil(c.suggest7 * 10) / 10) + " " + m.unit : "cukup"}
                    </span>
                  </div>
                  <div className="row-end">
                    <span className={"st " + stockStatusClass(c.status)}><span className="dot"></span>{c.status}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card">
          <div className="module-card-title">
            <div>
              <h3>Tindakan Cepat Gudang</h3>
              <p>{roleId === "kasir" ? "Halaman ini hanya-baca untuk Kasir." : "Pilih aksi yang sesuai dengan tugas peran Anda."}</p>
            </div>
          </div>
          {kritisList.length > 0 ? (
            <div className="alert-strip warn" style={{ marginBottom: 14 }}>
              <Icon name="alert" size={17} />
              <div>
                <b>{kritisList.length} bahan perlu segera ditambah</b>
                <span>{kritisList.map((m) => m.name).join(", ")}</span>
              </div>
            </div>
          ) : (
            <div className="formula" style={{ marginTop: 0, marginBottom: 14 }}>
              Semua stok bahan baku masih berada di atas batas minimum.
            </div>
          )}

          <div className="module-list">
            {roleId === "utama" && (
              <>
                <div className="module-list-row">
                  <div className="row-main"><strong>Catat Barang Masuk</strong><span>Tambah stok langsung dari pembelian supplier</span></div>
                  <button type="button" className="primary-btn" onClick={() => go && go("Barang Masuk")}>Buka</button>
                </div>
                <div className="module-list-row">
                  <div className="row-main"><strong>Persetujuan Pengajuan</strong><span>Tinjau permintaan beli bahan dari tim dapur</span></div>
                  <button type="button" className="pill" onClick={() => go && go("Pengajuan Bahan")}>Tinjau</button>
                </div>
                <div className="module-list-row">
                  <div className="row-main"><strong>Koreksi Stok (Opname)</strong><span>Klik angka stok pada tabel di bawah untuk mengubah langsung</span></div>
                </div>
              </>
            )}
            {roleId === "produksi" && (
              <>
                <div className="module-list-row">
                  <div className="row-main"><strong>Ajukan Pembelian Bahan</strong><span>Minta persetujuan Admin Utama untuk restock bahan</span></div>
                  <button type="button" className="primary-btn" onClick={() => go && go("Pengajuan Bahan")}>Ajukan</button>
                </div>
                <div className="module-list-row">
                  <div className="row-main"><strong>Catat Pemakaian Bahan</strong><span>Kurangi stok saat bahan diambil ke dapur</span></div>
                  <button type="button" className="pill" onClick={() => go && go("Distribusi Bahan")}>Catat</button>
                </div>
              </>
            )}
            {roleId === "kasir" && (
              <div className="module-list-row">
                <div className="row-main"><strong>Akses Kasir (Hanya Baca)</strong><span>Jika ada bahan yang kritis, beri tahu tim produksi atau Admin Utama.</span></div>
                <button type="button" className="pill" onClick={() => go && go("Stok Barang Jadi")}>Cek Roti Jadi</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Rincian Stok & Kebutuhan Produksi</h3>
            <p>{canAdjust ? "Klik nilai pada kolom Stok Gudang untuk melakukan koreksi stok manual (stock opname)." : "Pantau ketersediaan stok bahan baku saat ini."}</p>
          </div>
          <button type="button" className="primary-btn" onClick={() => window.print()}><Icon name="download" size={14} /> Cetak Daftar</button>
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead><tr><th>Bahan</th>{canFinance && <th>Harga</th>}<th>Stok Gudang</th><th>Kebutuhan / Hari</th><th>Perkiraan Sisa</th><th>Tahan</th><th>Status</th></tr></thead>
            <tbody>
              {materials.map((m) => {
                const c = coverage[m.id] || { need: 0, left: m.stock, daysLabel: "—", suggest7: 0, status: "Aman" };
                const need = res.usage[m.id] || 0;
                const left = res.remain[m.id] ?? m.stock;
                return (
                  <tr key={m.id}>
                    <td><b>{m.name}</b><small style={{ display: "block", color: "var(--muted)", marginTop: 3 }}>{m.id} • min {fmtQty(m.minStock || 0)} {m.unit}</small></td>
                    {canFinance && <td>Rp {Number(m.price || 0).toLocaleString("id-ID")}/{m.unit}</td>}
                    <td>
                      {canAdjust && editId === m.id ? (
                        <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <input
                            type="number" min="0" step="0.1" value={editVal} onChange={(e) => setEditVal(e.target.value)}
                            style={{ width: 88, padding: "6px 8px", border: "1px solid var(--line)", borderRadius: 8 }}
                          />
                          <button type="button" className="primary-btn" style={{ minHeight: 34, padding: "6px 12px" }} onClick={() => { onSetStock(m.id, editVal); setEditId(null); }}>Simpan</button>
                          <button type="button" className="pill" style={{ minHeight: 34, padding: "6px 10px" }} onClick={() => setEditId(null)}>Batal</button>
                        </span>
                      ) : !canAdjust ? (
                        <b>{fmtQty(m.stock)} {m.unit}</b>
                      ) : (
                        <button type="button" className="text-btn" style={{ fontWeight: 700 }} title="Klik untuk koreksi stok" onClick={() => { setEditId(m.id); setEditVal(m.stock); }}>
                          {fmtQty(m.stock)} {m.unit} ✎
                        </button>
                      )}
                    </td>
                    <td>{fmtQty(need)} {m.unit}</td>
                    <td><b>{fmtQty(Math.max(0, left))} {m.unit}</b></td>
                    <td>{c.daysLabel} {c.daysLabel !== "Belum terpakai" ? "hari" : ""}</td>
                    <td><span className={"st " + stockStatusClass(c.status)}><span className="dot"></span>{c.status}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
