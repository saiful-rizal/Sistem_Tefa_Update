import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import StepModal from "../components/StepModal.jsx";
import { rp, fmtQty } from "../lib/format.js";
import { stockStatusClass } from "../lib/optimasi-lp.js";

export default function GudangModule({ res, materials, logs, coverage, stockValue, onSetStock, canFinance = true, canAdjust = true, go, roleId, inputSignal = 0 }) {
  const [opnameOpen, setOpnameOpen] = useState(false);
  const [opnameMatId, setOpnameMatId] = useState(materials[0] ? materials[0].id : "");
  const [opnameVal, setOpnameVal] = useState("");
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const lastSignal = useRef(0);

  const kritisList = materials.filter((m) => {
    const c = coverage[m.id];
    return c && (c.status === "Kritis" || c.status === "Habis");
  });

  const openOpname = (mat) => {
    const target = mat || materials[0];
    if (!target) return;
    setOpnameMatId(target.id);
    setOpnameVal(String(target.stock));
    setOpnameOpen(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current && canAdjust) {
      lastSignal.current = inputSignal;
      openOpname();
    }
  }, [inputSignal, canAdjust]);

  const selectedMat = materials.find((m) => m.id === opnameMatId);
  const newNum = Number(opnameVal);
  const opnameValid = Boolean(selectedMat) && opnameVal !== "" && Number.isFinite(newNum) && newNum >= 0;
  const delta = selectedMat && opnameValid ? Math.round((newNum - selectedMat.stock) * 100) / 100 : 0;

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}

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
                {canAdjust && (
                  <div className="module-list-row">
                    <div className="row-main"><strong>Koreksi Stok (Opname)</strong><span>Gunakan tombol Koreksi Stok di pojok kanan atas atau klik angka stok di tabel</span></div>
                  </div>
                )}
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
            <p>{canAdjust ? "Klik nilai pada kolom Stok Gudang untuk melakukan koreksi stok manual (opname) lewat popup." : "Pantau ketersediaan stok bahan baku saat ini."}</p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="primary-btn" onClick={() => window.print()}><Icon name="download" size={14} /> Cetak Daftar</button>
          </div>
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
                      {!canAdjust ? (
                        <b>{fmtQty(m.stock)} {m.unit}</b>
                      ) : (
                        <button type="button" className="text-btn" style={{ fontWeight: 700 }} title="Klik untuk koreksi stok" onClick={() => openOpname(m)}>
                          {fmtQty(m.stock)} {m.unit}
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

      {opnameOpen && canAdjust && (
        <StepModal
          title="Koreksi Stok Bahan Baku (Opname)"
          desc="Sesuaikan jumlah stok sistem dengan hasil hitung fisik di gudang."
          icon="box"
          submitLabel="Simpan & Update Stok"
          onSubmit={() => {
            if (selectedMat && opnameValid) {
              onSetStock(selectedMat.id, newNum);
              setOpnameOpen(false);
              setUpdatedBanner(`Stok ${selectedMat.name} diperbarui menjadi ${fmtQty(newNum)} ${selectedMat.unit}.`);
            }
          }}
          onClose={() => setOpnameOpen(false)}
          steps={[
            {
              title: "Pilih Bahan",
              subtitle: "Pilih bahan baku yang ingin disesuaikan stoknya.",
              valid: Boolean(selectedMat),
              content: (
                <>
                  <div>
                    <label>Bahan Baku</label>
                    <select
                      value={opnameMatId}
                      onChange={(e) => {
                        const next = materials.find((x) => x.id === e.target.value);
                        setOpnameMatId(e.target.value);
                        if (next) setOpnameVal(String(next.stock));
                      }}
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>{m.name} — stok saat ini {fmtQty(m.stock)} {m.unit}</option>
                      ))}
                    </select>
                  </div>
                  {selectedMat && (
                    <div className="formula" style={{ marginTop: 0 }}>
                      Stok sistem saat ini: <b>{fmtQty(selectedMat.stock)} {selectedMat.unit}</b> • Stok minimum: <b>{fmtQty(selectedMat.minStock || 0)} {selectedMat.unit}</b>.
                    </div>
                  )}
                </>
              ),
            },
            {
              title: "Stok Fisik Baru",
              subtitle: `Masukkan jumlah stok nyata ${selectedMat ? selectedMat.name : ""} hasil pengecekan di gudang.`,
              valid: opnameValid,
              invalidMsg: "Masukkan jumlah stok minimal 0.",
              content: (
                <div>
                  <label>Stok Baru ({selectedMat ? selectedMat.unit : "unit"})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={opnameVal}
                    onChange={(e) => setOpnameVal(e.target.value)}
                    autoFocus
                  />
                </div>
              ),
            },
            {
              title: "Pratinjau Selisih",
              subtitle: "Periksa selisih penyesuaian sebelum memperbarui data di layar.",
              valid: opnameValid,
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Bahan Baku</span><b>{selectedMat ? selectedMat.name : "-"}</b></div>
                  <div className="confirm-detail-row"><span>Stok Sebelumnya</span><b>{selectedMat ? `${fmtQty(selectedMat.stock)} ${selectedMat.unit}` : "-"}</b></div>
                  <div className="confirm-detail-row"><span>Stok Baru</span><b>{selectedMat ? `${fmtQty(newNum)} ${selectedMat.unit}` : "-"}</b></div>
                  <div className="confirm-detail-row">
                    <span>Selisih Opname</span>
                    <b style={{ color: delta < 0 ? "var(--red)" : delta > 0 ? "var(--green-text)" : "var(--ink)" }}>
                      {delta > 0 ? `Tambah ${fmtQty(delta)}` : delta < 0 ? `Kurang ${fmtQty(Math.abs(delta))}` : "Tetap (0)"} {selectedMat ? selectedMat.unit : ""}
                    </b>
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
