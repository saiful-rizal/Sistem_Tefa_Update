import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import StepModal from "../components/StepModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { rp, fmtQty } from "../lib/format.js";
import { stockStatusClass } from "../lib/optimasi-lp.js";

export default function GudangModule({ res, materials, logs, coverage, stockValue, onSetStock, onAddMaterial, canFinance = true, canAdjust = true, go, roleId, inputSignal = 0 }) {
  const [opnameOpen, setOpnameOpen] = useState(false);
  const [opnameMatId, setOpnameMatId] = useState(materials[0] ? materials[0].id : "");
  const [opnameVal, setOpnameVal] = useState("");
  const [newMatMode, setNewMatMode] = useState(false);
  const [newMat, setNewMat] = useState({ name: "", unit: "kg", price: "0", minStock: "0", shelfDays: "90" });
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const lastSignal = useRef(0);
  const filteredMaterials = materials.filter((m) => {
    const c = coverage[m.id] || { status: "Aman" };
    const q = search.trim().toLowerCase();
    const matchQ = !q || `${m.name} ${m.id} ${m.unit || ""}`.toLowerCase().includes(q);
    const matchF = statusFilter === "all" || c.status === statusFilter;
    return matchQ && matchF;
  });
  const pg = usePagination(filteredMaterials, 100);

  const kritisList = materials.filter((m) => {
    const c = coverage[m.id];
    return c && (c.status === "Kritis" || c.status === "Habis");
  });

  const openOpname = (mat) => {
    const target = mat || materials[0];
    if (!target) return;
    setOpnameMatId(target.id);
    setOpnameVal(String(target.stock));
    setNewMatMode(false);
    setNewMat({ name: "", unit: "kg", price: "0", minStock: "0", shelfDays: "90" });
    setOpnameOpen(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current && canAdjust) {
      lastSignal.current = inputSignal;
      openOpname();
    }
  }, [inputSignal, canAdjust]);

  const isAddingNew = opnameMatId === "__NEW__" || newMatMode;
  const selectedMat = isAddingNew ? null : materials.find((m) => m.id === opnameMatId);
  const isBahanLain = Boolean(selectedMat && /lain/i.test(selectedMat.name));
  const newNum = Number(opnameVal);
  const opnameValid = isAddingNew
    ? Boolean(newMat.name.trim()) && opnameVal !== "" && Number.isFinite(newNum) && newNum >= 0
    : Boolean(selectedMat) && opnameVal !== "" && Number.isFinite(newNum) && newNum >= 0;
  const step1Valid = isAddingNew
    ? Boolean(newMat.name.trim()) && newMat.price !== "" && Number(newMat.price) >= 0
    : Boolean(selectedMat);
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
                  <div className="row-main"><strong>Tambah Stok</strong><span>Gunakan tombol Tambah Stok di pojok kanan atas atau klik angka stok di tabel</span></div>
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

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Rincian Stok & Kebutuhan Produksi</h3>
            <p>{canAdjust ? "Klik nilai pada kolom Stok Gudang untuk menambah atau menyesuaikan stok lewat popup." : "Pantau ketersediaan stok bahan baku saat ini."}</p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="primary-btn" onClick={() => window.print()}><Icon name="download" size={14} /> Cetak Daftar</button>
          </div>
        </div>
        <TableToolbar
          search={search}
          onSearch={(v) => { setSearch(v); pg.resetPage(); }}
          placeholder="Cari nama, kode, atau satuan bahan..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); pg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); pg.resetPage(); }}
          filter={statusFilter}
          onFilter={(v) => { setStatusFilter(v); pg.resetPage(); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "Aman", label: "Aman" },
            { value: "Waspada", label: "Waspada" },
            { value: "Kritis", label: "Kritis" },
            { value: "Habis", label: "Habis" },
          ]}
          total={materials.length}
          shown={filteredMaterials.length}
        />
        <PaginatedTable>
          <table className="data-table">
            <thead><tr><th>Bahan</th>{canFinance && <th>Harga</th>}<th>Stok Gudang</th><th>Kebutuhan / Hari</th><th>Perkiraan Sisa</th><th>Tahan</th><th>Saran 7 Hari</th><th>Status</th></tr></thead>
            <tbody>
              {pg.paged.length === 0 && (
                <tr><td colSpan={canFinance ? 8 : 7} className="empty-cell">Tidak ada bahan yang cocok dengan pencarian / filter.</td></tr>
              )}
              {pg.paged.map((m) => {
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
                        <button type="button" className="text-btn" style={{ fontWeight: 700 }} title="Klik untuk tambah stok" onClick={() => openOpname(m)}>
                          {fmtQty(m.stock)} {m.unit}
                        </button>
                      )}
                    </td>
                    <td>{fmtQty(need)} {m.unit}</td>
                    <td><b>{fmtQty(Math.max(0, left))} {m.unit}</b></td>
                    <td>{c.daysLabel} {c.daysLabel !== "Belum terpakai" ? "hari" : ""}</td>
                    <td>{c.suggest7 > 0.05 ? <b style={{ color: "var(--amber)" }}>{fmtQty(Math.ceil(c.suggest7 * 10) / 10)} {m.unit}</b> : <span style={{ color: "var(--muted)" }}>Cukup</span>}</td>
                    <td><span className={"st " + stockStatusClass(c.status)}><span className="dot"></span>{c.status}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </PaginatedTable>
        <TablePagination
          page={pg.page}
          totalPages={pg.totalPages}
          total={pg.total}
          pageSize={pg.pageSize}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
        />
      </div>

      {opnameOpen && canAdjust && (
        <StepModal
          title={isAddingNew ? "Tambah Bahan Baru & Stok Awal" : "Tambah Stok Bahan Baku"}
          desc={
            isAddingNew
              ? "Tambahkan nama bahan baru beserta stok awalnya ke gudang."
              : "Tambah atau sesuaikan jumlah stok bahan baku di gudang."
          }
          icon="box"
          submitLabel={isAddingNew ? "Tambah Bahan & Simpan Stok" : "Simpan & Update Stok"}
          onSubmit={() => {
            if (isAddingNew && onAddMaterial) {
              if (!opnameValid) return;
              const ok = onAddMaterial({
                name: newMat.name.trim(),
                unit: newMat.unit || "kg",
                category: "lain",
                stock: newNum,
                price: Number(newMat.price) || 0,
                minStock: Number(newMat.minStock) || 0,
                shelfDays: Number(newMat.shelfDays) || 90,
              });
              if (ok) {
                setOpnameOpen(false);
                setUpdatedBanner(`Bahan baru "${newMat.name.trim()}" ditambahkan dengan stok awal ${fmtQty(newNum)} ${newMat.unit || "kg"}.`);
              }
              return;
            }
            if (selectedMat && opnameValid) {
              onSetStock(selectedMat.id, newNum);
              setOpnameOpen(false);
              setUpdatedBanner(`Stok ${selectedMat.name} diperbarui menjadi ${fmtQty(newNum)} ${selectedMat.unit}.`);
            }
          }}
          onClose={() => setOpnameOpen(false)}
          steps={[
            {
              title: isAddingNew ? "Nama & Detail Bahan" : "Pilih Bahan",
              subtitle: isAddingNew
                ? "Isi nama bahan baru yang belum terdaftar di daftar gudang."
                : "Pilih bahan baku yang ingin disesuaikan stoknya, atau tambah bahan baru.",
              valid: step1Valid,
              invalidMsg: "Isi nama bahan baru dan pastikan harga satuan minimal 0.",
              content: (
                <>
                  <div>
                    <label>Bahan Baku</label>
                    <select
                      value={newMatMode ? "__NEW__" : opnameMatId}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "__NEW__") {
                          setNewMatMode(true);
                          setOpnameMatId("__NEW__");
                          setOpnameVal("0");
                          return;
                        }
                        const next = materials.find((x) => x.id === val);
                        setNewMatMode(false);
                        setOpnameMatId(val);
                        if (next) setOpnameVal(String(next.stock));
                      }}
                    >
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>{m.name} (stok saat ini {fmtQty(m.stock)} {m.unit})</option>
                      ))}
                      {onAddMaterial && (
                        <option value="__NEW__">+ Tambah Bahan Baru (Nama Baru)</option>
                      )}
                    </select>
                  </div>

                  {!isAddingNew && isBahanLain && onAddMaterial && (
                    <div className="formula" style={{ marginTop: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                      <span>Ingin mencatat nama bahan spesifik (bukan digabung ke Bahan Lain-lain)?</span>
                      <button
                        type="button"
                        className="pill"
                        onClick={() => {
                          setNewMatMode(true);
                          setOpnameVal("0");
                        }}
                      >
                        <Icon name="plus" size={13} /> Tambah Nama Bahan Baru
                      </button>
                    </div>
                  )}

                  {isAddingNew ? (
                    <>
                      <div>
                        <label>Nama Bahan Baru</label>
                        <input
                          type="text"
                          placeholder="Contoh: Keju Cheddar, Vanili, Wijan"
                          value={newMat.name}
                          onChange={(e) => setNewMat((d) => ({ ...d, name: e.target.value }))}
                          autoFocus
                        />
                      </div>
                      <div className="g-row2">
                        <div>
                          <label>Satuan</label>
                          <select value={newMat.unit} onChange={(e) => setNewMat((d) => ({ ...d, unit: e.target.value }))}>
                            {["kg", "gr", "liter", "ml", "pcs", "butir", "pak"].map((u) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label>Harga Satuan (Rp)</label>
                          <input
                            type="number"
                            min="0"
                            step="500"
                            value={newMat.price}
                            onChange={(e) => setNewMat((d) => ({ ...d, price: e.target.value }))}
                          />
                        </div>
                      </div>
                      <div className="g-row2">
                        <div>
                          <label>Stok Minimum ({newMat.unit})</label>
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={newMat.minStock}
                            onChange={(e) => setNewMat((d) => ({ ...d, minStock: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label>Masa Simpan (hari)</label>
                          <input
                            type="number"
                            min="1"
                            value={newMat.shelfDays}
                            onChange={(e) => setNewMat((d) => ({ ...d, shelfDays: e.target.value }))}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    selectedMat && (
                      <div className="formula" style={{ marginTop: 0 }}>
                        Stok sistem saat ini: <b>{fmtQty(selectedMat.stock)} {selectedMat.unit}</b> • Stok minimum: <b>{fmtQty(selectedMat.minStock || 0)} {selectedMat.unit}</b>.
                      </div>
                    )
                  )}
                </>
              ),
            },
            {
              title: isAddingNew ? "Stok Awal Baru" : "Stok Fisik Baru",
              subtitle: isAddingNew
                ? `Masukkan jumlah stok awal untuk ${newMat.name.trim() || "bahan baru"}.`
                : `Masukkan jumlah stok nyata ${selectedMat ? selectedMat.name : ""} hasil pengecekan di gudang.`,
              valid: opnameValid,
              invalidMsg: isAddingNew ? "Masukkan nama bahan dan jumlah stok minimal 0." : "Masukkan jumlah stok minimal 0.",
              content: (
                <div>
                  <label>{isAddingNew ? `Stok Awal (${newMat.unit})` : `Stok Baru (${selectedMat ? selectedMat.unit : "unit"})`}</label>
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
              title: isAddingNew ? "Pratinjau Bahan Baru" : "Pratinjau Selisih",
              subtitle: isAddingNew
                ? "Periksa data bahan baru sebelum disimpan ke database gudang."
                : "Periksa selisih penyesuaian sebelum memperbarui data di layar.",
              valid: opnameValid,
              content: isAddingNew ? (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Nama Bahan Baru</span><b>{newMat.name.trim() || "-"}</b></div>
                  <div className="confirm-detail-row"><span>Kategori</span><b>Bahan Lain-lain</b></div>
                  <div className="confirm-detail-row"><span>Harga Satuan</span><b>Rp {Number(newMat.price || 0).toLocaleString("id-ID")}/{newMat.unit}</b></div>
                  <div className="confirm-detail-row"><span>Stok Minimum</span><b>{fmtQty(Number(newMat.minStock) || 0)} {newMat.unit}</b></div>
                  <div className="confirm-detail-row"><span>Stok Awal</span><b style={{ color: "var(--green-text)" }}>Tambah {fmtQty(newNum)} {newMat.unit}</b></div>
                </div>
              ) : (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Bahan Baku</span><b>{selectedMat ? selectedMat.name : "-"}</b></div>
                  <div className="confirm-detail-row"><span>Stok Sebelumnya</span><b>{selectedMat ? `${fmtQty(selectedMat.stock)} ${selectedMat.unit}` : "-"}</b></div>
                  <div className="confirm-detail-row"><span>Stok Baru</span><b>{selectedMat ? `${fmtQty(newNum)} ${selectedMat.unit}` : "-"}</b></div>
                  <div className="confirm-detail-row">
                    <span>Selisih Stok</span>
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
