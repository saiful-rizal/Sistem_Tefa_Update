import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ModalForm from "../components/ModalForm.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import { rp } from "../lib/format.js";
import { shelfOf } from "../lib/stokjadi.js";

const numInp = { width: 88, padding: "6px 8px", border: "1px solid var(--line)", borderRadius: 8 };

export default function MasterDataModule({ products, materials, onProduct, onBom, notify }) {
  const [openEdit, setOpenEdit] = useState(false);
  const [editProd, setEditProd] = useState(null);
  const [editVals, setEditVals] = useState({});
  const [confirmSave, setConfirmSave] = useState(false);

  const startEdit = (p) => {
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
    setOpenEdit(true);
  };
  const upd = (k) => (e) => setEditVals((v) => ({ ...v, [k]: e.target.value }));
  const saveEdit = () => {
    if (!editProd) return;
    onProduct(editProd.id, "name", editVals.name);
    ["price", "hpp", "oven", "mixer", "sdm", "dmax", "shelfDays"].forEach((k) => onProduct(editProd.id, k, Number(editVals[k])));
    if (notify) notify(`Data produk ${editVals.name} berhasil diperbarui.`);
    setOpenEdit(false);
    setEditProd(null);
  };

  return (
    <>
      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Daftar Produk, Harga & Kapasitas</h3>
            <p>Margin (laba per unit) = Harga Jual − HPP, dihitung otomatis. Perubahan langsung memengaruhi simulasi produksi.</p>
          </div>
        </div>
        <div className="data-table-wrap"><table className="data-table">
          <thead><tr><th>Produk</th><th>Harga Jual</th><th>HPP</th><th>Margin</th><th>Oven (mnt)</th><th>Mixer (mnt)</th><th>SDM (mnt)</th><th>Maks/Siklus</th><th>Tahan (hari)</th><th>Aksi</th></tr></thead>
          <tbody>{products.map((p) => (<tr key={p.id}>
            <td><b>{p.name}</b><small style={{ display: "block", color: "var(--muted)" }}>{p.id}</small></td>
            {["price", "hpp", null, "oven", "mixer", "sdm", "dmax", "shelfDays"].map((k, i) => k ? <td key={i}><input type="number" min="0" style={numInp} value={k === "shelfDays" ? shelfOf(p) : p[k]} onChange={(e) => onProduct(p.id, k, Number(e.target.value))} /></td> : <td key={i}><b>{rp(p.margin)}</b></td>)}
            <td style={{ whiteSpace: "nowrap" }}><button type="button" className="icon-act" onClick={() => startEdit(p)}><Icon name="edit" size={13} /> Ubah</button></td>
          </tr>))}</tbody>
        </table></div>
      </div>

      {openEdit && editProd && (
        <ModalForm title={`Ubah Produk: ${editProd.name}`} desc="Ubah harga jual, HPP, waktu alat/SDM, dan masa simpan." onClose={() => { setOpenEdit(false); setEditProd(null); }} icon="doc">
          <form className="gudang-form" onSubmit={(e) => { e.preventDefault(); setConfirmSave(true); }}>
            <div><label>Nama produk</label><input value={editVals.name ?? ""} onChange={upd("name")} required /></div>
            <div className="g-row2">
              <div><label>Harga jual (Rp)</label><input type="number" min="0" value={editVals.price ?? ""} onChange={upd("price")} required /></div>
              <div><label>HPP (Rp)</label><input type="number" min="0" value={editVals.hpp ?? ""} onChange={upd("hpp")} required /></div>
            </div>
            <div className="plan-row3">
              <div><label>Oven (menit)</label><input type="number" min="0" step="0.1" value={editVals.oven ?? ""} onChange={upd("oven")} /></div>
              <div><label>Mixer (menit)</label><input type="number" min="0" step="0.1" value={editVals.mixer ?? ""} onChange={upd("mixer")} /></div>
              <div><label>SDM (menit)</label><input type="number" min="0" step="0.1" value={editVals.sdm ?? ""} onChange={upd("sdm")} /></div>
            </div>
            <div className="g-row2">
              <div><label>Maksimum per siklus</label><input type="number" min="0" value={editVals.dmax ?? ""} onChange={upd("dmax")} /></div>
              <div><label>Masa simpan (hari)</label><input type="number" min="1" value={editVals.shelfDays ?? ""} onChange={upd("shelfDays")} /></div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="pill" onClick={() => { setOpenEdit(false); setEditProd(null); }}>Batal</button>
              <button type="submit" className="primary-btn" style={{ flex: 1, justifyContent: "center" }}><Icon name="check" size={14} /> Simpan Perubahan</button>
            </div>
          </form>
        </ModalForm>
      )}

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Takaran Resep per 1 Unit Produk (BOM)</h3>
            <p>Menentukan kebutuhan bahan baku setiap kali dapur memproduksi atau menyusun rencana bulanan.</p>
          </div>
        </div>
        <div className="data-table-wrap"><table className="data-table">
          <thead><tr><th>Bahan</th>{products.map((p) => <th key={p.id}>{p.name}</th>)}</tr></thead>
          <tbody>{materials.map((m) => (<tr key={m.id}><td><b>{m.name}</b> <small>({m.unit})</small></td>{products.map((p) => (<td key={p.id}><input type="number" min="0" step="0.001" style={numInp} value={p.bom[m.id] || 0} onChange={(e) => onBom(p.id, m.id, Number(e.target.value))} /></td>))}</tr>))}</tbody>
        </table></div>
      </div>

      {confirmSave && editProd && (
        <ConfirmModal
          title="Simpan Perubahan Produk?"
          message="Perubahan harga jual, HPP, atau kapasitas langsung dipakai dalam simulasi dan kasir."
          details={[
            ["Produk", editVals.name || editProd.name],
            ["Harga Jual", rp(Number(editVals.price) || 0)],
            ["HPP", rp(Number(editVals.hpp) || 0)],
            ["Masa Simpan", `${editVals.shelfDays} hari`],
          ]}
          confirmLabel="Ya, Simpan Perubahan"
          onConfirm={() => { setConfirmSave(false); saveEdit(); }}
          onCancel={() => setConfirmSave(false)}
        />
      )}
    </>
  );
}
