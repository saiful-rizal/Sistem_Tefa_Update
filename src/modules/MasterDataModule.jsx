import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import StepModal from "../components/StepModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { rp, fmtQty } from "../lib/format.js";
import { shelfOf } from "../lib/stokjadi.js";

const EMPTY_ADD = { name: "", price: "", hpp: "", oven: 2, mixer: 1, sdm: 1, dmax: 100, shelfDays: 3, bom: {} };

export default function MasterDataModule({ products, materials, onProduct, onBom, onAddProduct, notify, inputSignal = 0 }) {
  const [openEdit, setOpenEdit] = useState(false);
  const [editProd, setEditProd] = useState(null);
  const [editVals, setEditVals] = useState({});
  const [editBom, setEditBom] = useState({});

  const [openAdd, setOpenAdd] = useState(false);
  const [addVals, setAddVals] = useState(EMPTY_ADD);

  const [bomModalOpen, setBomModalOpen] = useState(false);
  const [bomPid, setBomPid] = useState(products[0] ? products[0].id : "");
  const [bomDraft, setBomDraft] = useState({});

  const [updatedBanner, setUpdatedBanner] = useState(null);
  const [prodSearch, setProdSearch] = useState("");
  const [prodFilter, setProdFilter] = useState("all");
  const [bomSearch, setBomSearch] = useState("");
  const [bomFilter, setBomFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const lastSignal = useRef(0);
  const filteredProducts = products.filter((p) => {
    const q = prodSearch.trim().toLowerCase();
    const sd = shelfOf(p);
    const matchF =
      prodFilter === "all" ||
      (prodFilter === "short" && sd <= 3) ||
      (prodFilter === "long" && sd > 3);
    const matchQ = !q || `${p.name} ${p.id}`.toLowerCase().includes(q);
    return matchF && matchQ;
  });
  const prodPg = usePagination(filteredProducts, 100);
  const filteredBomMats = materials.filter((m) => {
    const q = bomSearch.trim().toLowerCase();
    const isUsed = products.some((p) => (p.bom[m.id] || 0) > 0);
    const matchF =
      bomFilter === "all" ||
      (bomFilter === "used" && isUsed) ||
      (bomFilter === "unused" && !isUsed);
    const matchQ = !q || `${m.name} ${m.id} ${m.unit || ""}`.toLowerCase().includes(q);
    return matchF && matchQ;
  });
  const bomPg = usePagination(filteredBomMats, 100);

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      setAddVals(EMPTY_ADD);
      setOpenAdd(true);
    }
  }, [inputSignal]);

  const startEdit = (p, startStep = 0) => {
    setEditProd(p);
    setEditVals({
      name: p.name,
      price: p.price,
      hpp: p.hpp,
      oven: p.oven,
      mixer: p.mixer,
      sdm: p.sdm,
      dmax: p.dmax,
      shelfDays: shelfOf(p),
    });
    setEditBom({ ...(p.bom || {}) });
    setOpenEdit(startStep);
  };

  const openBomPopup = (productId) => {
    const target = products.find((p) => p.id === (productId || bomPid)) || products[0];
    if (!target) return;
    setBomPid(target.id);
    setBomDraft({ ...(target.bom || {}) });
    setBomModalOpen(true);
  };

  const upd = (k) => (e) => setEditVals((v) => ({ ...v, [k]: e.target.value }));
  const updAdd = (k) => (e) => setAddVals((v) => ({ ...v, [k]: e.target.value }));

  const saveAdd = () => {
    const bom = Object.fromEntries(
      materials
        .map((material) => [material.id, Number(addVals.bom[material.id]) || 0])
        .filter(([, quantity]) => quantity > 0),
    );
    if (onAddProduct({ ...addVals, bom })) {
      setUpdatedBanner(`Produk baru ${addVals.name.trim()} ditambahkan ke master data.`);
      setOpenAdd(false);
      setAddVals(EMPTY_ADD);
    }
  };

  const saveEdit = () => {
    if (!editProd) return;
    onProduct(editProd.id, "name", editVals.name);
    ["price", "hpp", "oven", "mixer", "sdm", "dmax", "shelfDays"].forEach((k) => onProduct(editProd.id, k, Number(editVals[k])));
    materials.forEach((m) => {
      onBom(editProd.id, m.id, Math.max(0, Number(editBom[m.id]) || 0));
    });
    setUpdatedBanner(`Data produk & resep ${editVals.name} berhasil diperbarui.`);
    if (notify) notify(`Data produk ${editVals.name} berhasil diperbarui.`);
    setOpenEdit(false);
    setEditProd(null);
  };

  const saveBomOnly = () => {
    const target = products.find((p) => p.id === bomPid);
    if (!target) return;
    materials.forEach((m) => {
      onBom(target.id, m.id, Math.max(0, Number(bomDraft[m.id]) || 0));
    });
    setUpdatedBanner(`Takaran resep (BOM) ${target.name} berhasil diperbarui.`);
    if (notify) notify(`Resep ${target.name} diperbarui.`);
    setBomModalOpen(false);
  };

  const addStep1Valid = addVals.name.trim().length > 0 && addVals.price !== "" && Number(addVals.price) >= 0 && addVals.hpp !== "" && Number(addVals.hpp) >= 0;
  const addStep2Valid = Number(addVals.dmax) >= 1 && Number(addVals.shelfDays) >= 1 && Number(addVals.oven) >= 0 && Number(addVals.mixer) >= 0 && Number(addVals.sdm) >= 0;

  const editStep1Valid = String(editVals.name || "").trim().length > 0 && editVals.price !== "" && Number(editVals.price) >= 0 && editVals.hpp !== "" && Number(editVals.hpp) >= 0;
  const editStep2Valid = Number(editVals.dmax) >= 1 && Number(editVals.shelfDays) >= 1;

  const bomTargetProd = products.find((p) => p.id === bomPid);
  const bomRecipeCost = materials.reduce((sum, m) => sum + (Number(bomDraft[m.id]) || 0) * (m.price || 0), 0);

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Daftar Produk, Harga & Kapasitas</h3>
            <p>Margin (laba per unit) = Harga Jual dikurangi HPP, dihitung otomatis. Gunakan tombol <b>Tambah Produk</b> di pojok kanan atas untuk menambah produk baru.</p>
          </div>
        </div>
        <TableToolbar
          search={prodSearch}
          onSearch={(v) => { setProdSearch(v); prodPg.resetPage(); }}
          placeholder="Cari nama atau kode produk..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); prodPg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); prodPg.resetPage(); }}
          filter={prodFilter}
          onFilter={(v) => { setProdFilter(v); prodPg.resetPage(); }}
          filterLabel="Masa Simpan"
          filters={[
            { value: "all", label: "Semua" },
            { value: "short", label: "≤ 3 hari" },
            { value: "long", label: "> 3 hari" },
          ]}
          total={products.length}
          shown={filteredProducts.length}
        />
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Produk</th><th>Harga Jual</th><th>HPP</th><th>Margin</th><th>Oven</th><th>Mixer</th><th>SDM</th><th>Maks/Siklus</th><th>Tahan</th><th>Aksi</th></tr></thead>
          <tbody>
            {prodPg.paged.length === 0 && <tr><td colSpan={10} className="empty-cell">Tidak ada produk yang cocok.</td></tr>}
            {prodPg.paged.map((p) => (<tr key={p.id}>
              <td><b>{p.name}</b><small style={{ display: "block", color: "var(--muted)" }}>{p.id}</small></td>
              <td>{rp(p.price)}</td>
              <td>{rp(p.hpp)}</td>
              <td><b>{rp(p.margin)}</b></td>
              <td>{p.oven} mnt</td>
              <td>{p.mixer} mnt</td>
              <td>{p.sdm} mnt</td>
              <td>{p.dmax} unit</td>
              <td>{shelfOf(p)} hari</td>
              <td style={{ whiteSpace: "nowrap" }}>
                <button type="button" className="icon-act" onClick={() => startEdit(p, 0)}><Icon name="edit" size={13} /> Ubah</button>
              </td>
            </tr>))}
          </tbody>
        </table></PaginatedTable>
        <TablePagination
          page={prodPg.page}
          totalPages={prodPg.totalPages}
          total={prodPg.total}
          pageSize={prodPg.pageSize}
          onPageChange={prodPg.setPage}
          onPageSizeChange={prodPg.setPageSize}
        />
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Takaran Resep per 1 Unit Produk (BOM)</h3>
            <p>Menentukan kebutuhan bahan baku setiap kali dapur memproduksi atau menyusun rencana bulanan.</p>
          </div>
          <button type="button" className="primary-btn" onClick={() => openBomPopup()}>
            <Icon name="plus" size={14} /> Atur Resep (BOM)
          </button>
        </div>
        <TableToolbar
          search={bomSearch}
          onSearch={(v) => { setBomSearch(v); bomPg.resetPage(); }}
          placeholder="Cari nama bahan pada resep (BOM)..."
          dateFrom={dateFrom}
          onDateFrom={(v) => { setDateFrom(v); bomPg.resetPage(); }}
          dateTo={dateTo}
          onDateTo={(v) => { setDateTo(v); bomPg.resetPage(); }}
          filter={bomFilter}
          onFilter={(v) => { setBomFilter(v); bomPg.resetPage(); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "used", label: "Dipakai di Resep" },
            { value: "unused", label: "Belum Dipakai" },
          ]}
          total={materials.length}
          shown={filteredBomMats.length}
        />
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Bahan</th>{products.map((p) => <th key={p.id}>{p.name}</th>)}</tr></thead>
          <tbody>
            {bomPg.paged.length === 0 && <tr><td colSpan={products.length + 1} className="empty-cell">Tidak ada bahan yang cocok.</td></tr>}
            {bomPg.paged.map((m) => (
              <tr key={m.id}>
                <td><b>{m.name}</b> <small>({m.unit})</small></td>
                {products.map((p) => (
                  <td key={p.id}>{fmtQty(p.bom[m.id] || 0)} {m.unit}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table></PaginatedTable>
        <TablePagination
          page={bomPg.page}
          totalPages={bomPg.totalPages}
          total={bomPg.total}
          pageSize={bomPg.pageSize}
          onPageChange={bomPg.setPage}
          onPageSizeChange={bomPg.setPageSize}
        />
      </div>

      {openAdd && (
        <StepModal
          title="Tambah Produk Baru"
          desc="Lengkapi harga, kapasitas, dan takaran resep dalam 3 langkah."
          icon="bread"
          submitLabel="Simpan Produk Baru"
          onSubmit={saveAdd}
          onClose={() => setOpenAdd(false)}
          steps={[
            {
              title: "Harga & Nama",
              subtitle: "Masukkan nama produk, harga jual, dan HPP per unit.",
              valid: addStep1Valid,
              invalidMsg: "Isi nama produk, harga jual, dan HPP yang valid.",
              content: (
                <>
                  <div><label>Nama produk</label><input value={addVals.name} onChange={updAdd("name")} placeholder="Contoh: Roti Cokelat Keju" autoFocus /></div>
                  <div className="g-row2">
                    <div><label>Harga jual (Rp)</label><input type="number" min="0" value={addVals.price} onChange={updAdd("price")} placeholder="Contoh: 8000" /></div>
                    <div><label>HPP (Rp)</label><input type="number" min="0" value={addVals.hpp} onChange={updAdd("hpp")} placeholder="Contoh: 4500" /></div>
                  </div>
                  {(addVals.price !== "" || addVals.hpp !== "") && (
                    <div className="formula" style={{ marginTop: 0 }}>
                      Margin laba per unit: <b>{rp((Number(addVals.price) || 0) - (Number(addVals.hpp) || 0))}</b>
                    </div>
                  )}
                </>
              ),
            },
            {
              title: "Kapasitas & Simpan",
              subtitle: "Tentukan waktu proses (menit/unit), batas produksi per siklus, dan masa simpan.",
              valid: addStep2Valid,
              invalidMsg: "Maksimum per siklus dan masa simpan minimal 1.",
              content: (
                <>
                  <div className="plan-row3">
                    <div><label>Oven (menit)</label><input type="number" min="0" step="0.1" value={addVals.oven} onChange={updAdd("oven")} /></div>
                    <div><label>Mixer (menit)</label><input type="number" min="0" step="0.1" value={addVals.mixer} onChange={updAdd("mixer")} /></div>
                    <div><label>SDM (menit)</label><input type="number" min="0" step="0.1" value={addVals.sdm} onChange={updAdd("sdm")} /></div>
                  </div>
                  <div className="g-row2">
                    <div><label>Maksimum per siklus</label><input type="number" min="1" value={addVals.dmax} onChange={updAdd("dmax")} /></div>
                    <div><label>Masa simpan (hari)</label><input type="number" min="1" value={addVals.shelfDays} onChange={updAdd("shelfDays")} /></div>
                  </div>
                </>
              ),
            },
            {
              title: "Takaran Resep (BOM)",
              subtitle: "Isi takaran bahan baku per 1 unit produk, lalu simpan.",
              valid: addStep1Valid && addStep2Valid,
              content: (
                <div>
                  {materials.map((material) => (
                    <div key={material.id} style={{ display: "grid", gridTemplateColumns: "1fr 130px", gap: 8, alignItems: "center", marginBottom: 8 }}>
                      <label style={{ marginBottom: 0 }}>{material.name} ({material.unit})</label>
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        placeholder="0"
                        value={addVals.bom[material.id] || ""}
                        onChange={(event) => setAddVals((values) => ({ ...values, bom: { ...values.bom, [material.id]: event.target.value } }))}
                      />
                    </div>
                  ))}
                </div>
              ),
            },
          ]}
        />
      )}

      {openEdit !== false && editProd && (
        <StepModal
          title={`Ubah Produk: ${editProd.name}`}
          desc="Perbarui harga, kapasitas alat/SDM, dan resep produk dalam 3 langkah."
          icon="edit"
          initialStep={typeof openEdit === "number" ? openEdit : 0}
          submitLabel="Simpan Perubahan"
          onSubmit={saveEdit}
          onClose={() => { setOpenEdit(false); setEditProd(null); }}
          steps={[
            {
              title: "Harga & Margin",
              subtitle: "Perbarui nama produk, harga jual, dan HPP.",
              valid: editStep1Valid,
              invalidMsg: "Isi nama produk, harga jual, dan HPP dengan benar.",
              content: (
                <>
                  <div><label>Nama produk</label><input value={editVals.name ?? ""} onChange={upd("name")} autoFocus /></div>
                  <div className="g-row2">
                    <div><label>Harga jual (Rp)</label><input type="number" min="0" value={editVals.price ?? ""} onChange={upd("price")} /></div>
                    <div><label>HPP (Rp)</label><input type="number" min="0" value={editVals.hpp ?? ""} onChange={upd("hpp")} /></div>
                  </div>
                  <div className="formula" style={{ marginTop: 0 }}>
                    Margin laba otomatis: <b>{rp((Number(editVals.price) || 0) - (Number(editVals.hpp) || 0))}</b> per unit.
                  </div>
                </>
              ),
            },
            {
              title: "Alat & Masa Simpan",
              subtitle: "Atur waktu oven, mixer, SDM per unit serta batas siklus dan masa simpan.",
              valid: editStep2Valid,
              invalidMsg: "Maksimum per siklus dan masa simpan minimal 1.",
              content: (
                <>
                  <div className="plan-row3">
                    <div><label>Oven (menit)</label><input type="number" min="0" step="0.1" value={editVals.oven ?? ""} onChange={upd("oven")} /></div>
                    <div><label>Mixer (menit)</label><input type="number" min="0" step="0.1" value={editVals.mixer ?? ""} onChange={upd("mixer")} /></div>
                    <div><label>SDM (menit)</label><input type="number" min="0" step="0.1" value={editVals.sdm ?? ""} onChange={upd("sdm")} /></div>
                  </div>
                  <div className="g-row2">
                    <div><label>Maksimum per siklus</label><input type="number" min="1" value={editVals.dmax ?? ""} onChange={upd("dmax")} /></div>
                    <div><label>Masa simpan (hari)</label><input type="number" min="1" value={editVals.shelfDays ?? ""} onChange={upd("shelfDays")} /></div>
                  </div>
                </>
              ),
            },
            {
              title: "Resep & Simpan",
              subtitle: "Sesuaikan takaran resep (BOM) per unit jika ada perubahan.",
              valid: editStep1Valid && editStep2Valid,
              content: (
                <div>
                  {materials.map((material) => (
                    <div key={material.id} style={{ display: "grid", gridTemplateColumns: "1fr 130px", gap: 8, alignItems: "center", marginBottom: 8 }}>
                      <label style={{ marginBottom: 0 }}>{material.name} ({material.unit})</label>
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        value={editBom[material.id] ?? 0}
                        onChange={(e) => setEditBom((prev) => ({ ...prev, [material.id]: e.target.value }))}
                      />
                    </div>
                  ))}
                </div>
              ),
            },
          ]}
        />
      )}

      {bomModalOpen && (
        <StepModal
          title="Atur Takaran Resep (BOM)"
          desc="Pilih produk, sesuaikan takaran bahan baku per unit, lalu simpan."
          icon="list"
          submitLabel="Simpan Resep ke Tabel"
          onSubmit={saveBomOnly}
          onClose={() => setBomModalOpen(false)}
          steps={[
            {
              title: "Pilih Produk",
              subtitle: "Pilih produk yang resepnya akan diatur.",
              valid: Boolean(bomTargetProd),
              content: (
                <>
                  <div>
                    <label>Produk</label>
                    <select
                      value={bomPid}
                      onChange={(e) => {
                        const target = products.find((p) => p.id === e.target.value);
                        setBomPid(e.target.value);
                        if (target) setBomDraft({ ...(target.bom || {}) });
                      }}
                    >
                      {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.id})</option>)}
                    </select>
                  </div>
                  {bomTargetProd && (
                    <div className="formula" style={{ marginTop: 0 }}>
                      Harga jual: <b>{rp(bomTargetProd.price)}</b> • HPP saat ini: <b>{rp(bomTargetProd.hpp)}</b>.
                    </div>
                  )}
                </>
              ),
            },
            {
              title: "Takaran Bahan",
              subtitle: `Masukkan takaran bahan untuk 1 unit ${bomTargetProd ? bomTargetProd.name : "produk"}.`,
              valid: true,
              content: (
                <div>
                  {materials.map((m) => (
                    <div key={m.id} style={{ display: "grid", gridTemplateColumns: "1fr 130px", gap: 8, alignItems: "center", marginBottom: 8 }}>
                      <label style={{ marginBottom: 0 }}>{m.name} ({m.unit})</label>
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        value={bomDraft[m.id] ?? 0}
                        onChange={(e) => setBomDraft((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      />
                    </div>
                  ))}
                </div>
              ),
            },
            {
              title: "Pratinjau Biaya Resep",
              subtitle: "Periksa estimasi biaya bahan per unit sebelum disimpan.",
              valid: Boolean(bomTargetProd),
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Produk</span><b>{bomTargetProd ? bomTargetProd.name : "-"}</b></div>
                  <div className="confirm-detail-row"><span>Jumlah Bahan Terpakai</span><b>{materials.filter((m) => Number(bomDraft[m.id]) > 0).length} jenis bahan</b></div>
                  <div className="confirm-detail-row"><span>Estimasi Biaya Resep / Unit</span><b>{rp(Math.round(bomRecipeCost))}</b></div>
                </div>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
