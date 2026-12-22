import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { rp, fmtQty } from "../lib/format.js";
import StepModal from "../components/StepModal.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";

const UNITS = ["kg", "gr", "liter", "ml", "pcs", "butir", "pak"];
const EMPTY = { name: "", unit: "kg", price: "", stock: "", minStock: "", shelfDays: "" };

export default function PengelolaanBahanModule({ materials, products, onAdd, onEdit, onDelete, canFinance = true, inputSignal = 0 }) {
  const [f, setF] = useState(EMPTY);
  const [draft, setDraft] = useState({});
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [openAdd, setOpenAdd] = useState(false);
  const [editId, setEditId] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const lastSignal = useRef(0);

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current) {
      lastSignal.current = inputSignal;
      setF(EMPTY);
      setOpenAdd(true);
    }
  }, [inputSignal]);

  const usedBy = (id) => products.filter((p) => (p.bom[id] || 0) > 0).map((p) => p.name);
  const list = materials.filter((m) => {
    const matchQ = !q || (m.name + " " + m.id + " " + (m.unit || "")).toLowerCase().includes(q.toLowerCase());
    const isLow = m.stock < (m.minStock || 0);
    const isUsed = usedBy(m.id).length > 0;
    const matchF =
      statusFilter === "all" ||
      (statusFilter === "low" && isLow) ||
      (statusFilter === "ok" && !isLow) ||
      (statusFilter === "used" && isUsed) ||
      (statusFilter === "unused" && !isUsed);
    return matchQ && matchF;
  });
  const low = materials.filter((m) => m.stock < (m.minStock || 0)).length;
  const value = materials.reduce((s, m) => s + m.stock * (m.price || 0), 0);
  const pg = usePagination(list, 100);

  const startEdit = (m) => {
    setEditId(m.id);
    setDraft({ name: m.name, unit: m.unit, price: m.price, minStock: m.minStock, shelfDays: m.shelfDays });
  };
  const d = (k) => (e) => setDraft((x) => ({ ...x, [k]: e.target.value }));
  const u = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const addStep1Valid = f.name.trim().length > 0 && Boolean(f.unit);
  const addStep2Valid =
    f.price !== "" && Number(f.price) >= 0 &&
    (f.stock === "" || Number(f.stock) >= 0) &&
    (f.minStock === "" || Number(f.minStock) >= 0) &&
    (f.shelfDays === "" || Number(f.shelfDays) >= 1);

  const editStep1Valid = String(draft.name || "").trim().length > 0 && Boolean(draft.unit);
  const editStep2Valid =
    draft.price !== "" && Number(draft.price) >= 0 &&
    (draft.minStock === "" || draft.minStock === undefined || Number(draft.minStock) >= 0) &&
    (draft.shelfDays === "" || draft.shelfDays === undefined || Number(draft.shelfDays) >= 1);

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}

      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Jenis bahan baku</div><div className="metric-value">{materials.length}</div><div className="metric-note">terdaftar di sistem</div></div>
        <div className="card metric-card"><div className="metric-label">Di bawah stok minimum</div><div className="metric-value" style={low ? { color: "var(--red)" } : null}>{low}</div><div className="metric-note">perlu restock</div></div>
        <div className="card metric-card"><div className="metric-label">Nilai persediaan</div><div className="metric-value">{canFinance ? rp(value) : "Terkunci"}</div><div className="metric-note">stok × harga satuan</div></div>
        <div className="card metric-card"><div className="metric-label">Dipakai di resep</div><div className="metric-value">{materials.filter((m) => usedBy(m.id).length).length}</div><div className="metric-note">bahan terhubung ke produk</div></div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div><h3>Daftar bahan baku</h3><p>Gunakan tombol <b>Tambah Bahan</b> di pojok kanan atas untuk menambah bahan baru.</p></div>
        </div>
        <TableToolbar
          search={q}
          onSearch={(v) => { setQ(v); pg.resetPage(); }}
          placeholder="Cari nama, kode, atau satuan bahan..."
          filter={statusFilter}
          onFilter={(v) => { setStatusFilter(v); pg.resetPage(); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "low", label: "Di Bawah Minimum" },
            { value: "ok", label: "Stok Aman" },
            { value: "used", label: "Dipakai di Resep" },
            { value: "unused", label: "Belum Dipakai" },
          ]}
          total={materials.length}
          shown={list.length}
        />
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Kode</th><th>Nama bahan</th><th>Satuan</th><th>Harga</th><th>Stok</th><th>Stok min.</th><th>Masa simpan</th><th>Dipakai di</th><th>Aksi</th></tr></thead>
          <tbody>
            {pg.paged.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "var(--faint)" }}>Tidak ada bahan.</td></tr>}
            {pg.paged.map((m) => {
              const used = usedBy(m.id);
              return (
                <tr key={m.id}>
                  <td>{m.id}</td>
                  <td><b>{m.name}</b></td>
                  <td>{m.unit}</td>
                  <td>{canFinance ? rp(m.price) : "Terkunci"}</td>
                  <td style={m.stock < (m.minStock || 0) ? { color: "var(--red)", fontWeight: 700 } : null}>{fmtQty(m.stock)} {m.unit}</td>
                  <td>{fmtQty(m.minStock || 0)}</td>
                  <td>{(m.shelfDays || "0") + " hari"}</td>
                  <td>{used.length ? used.join(", ") : <span style={{ color: "var(--faint)" }}>belum dipakai</span>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button type="button" className="icon-act" onClick={() => startEdit(m)}><Icon name="edit" size={13} /> Ubah</button>{" "}
                    <button type="button" className="icon-act danger" onClick={() => setDeleteItem(m)}><Icon name="trash" size={13} /> Hapus</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table></PaginatedTable>
        <TablePagination
          page={pg.page}
          totalPages={pg.totalPages}
          total={pg.total}
          pageSize={pg.pageSize}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
        />
        <div className="formula">Stok harian tidak diubah di sini. Tambah stok lewat <b>Barang Masuk</b>, kurangi lewat <b>Distribusi Bahan</b>, koreksi lewat <b>Stok Bahan Baku</b>. Bahan yang masih dipakai di resep tidak bisa dihapus.</div>
      </div>

      {openAdd && (
        <StepModal
          title="Tambah Bahan Baku Baru"
          desc="Bahan yang ditambahkan langsung muncul di tabel dan bisa dipakai di resep."
          icon="plus"
          submitLabel="Simpan Bahan ke Daftar"
          onSubmit={() => {
            if (onAdd(f)) {
              setUpdatedBanner(`Bahan ${f.name.trim()} ditambahkan ke daftar bahan baku.`);
              setF(EMPTY);
              setOpenAdd(false);
            }
          }}
          onClose={() => setOpenAdd(false)}
          steps={[
            {
              title: "Identitas Bahan",
              subtitle: "Masukkan nama bahan baku dan satuan pengukurannya.",
              valid: addStep1Valid,
              invalidMsg: "Isi nama bahan baku terlebih dahulu.",
              content: (
                <div className="g-row2">
                  <div><label>Nama bahan</label><input value={f.name} onChange={u("name")} placeholder="Contoh: Susu Bubuk" autoFocus /></div>
                  <div><label>Satuan</label><select value={f.unit} onChange={u("unit")}>{UNITS.map((x) => <option key={x}>{x}</option>)}</select></div>
                </div>
              ),
            },
            {
              title: "Harga & Batas Stok",
              subtitle: "Tentukan harga per satuan, stok awal, stok minimum, dan masa simpan.",
              valid: addStep2Valid,
              invalidMsg: "Isi harga per satuan (minimal Rp 0), stok awal & minimum minimal 0, dan masa simpan minimal 1 hari.",
              content: (
                <div className="inline-entry-grid" style={{ marginBottom: 0 }}>
                  <div><label>Harga per satuan (Rp)</label><input type="number" min="0" value={f.price} onChange={u("price")} placeholder="Contoh: 45000" /></div>
                  <div><label>Stok awal ({f.unit})</label><input type="number" min="0" step="0.1" value={f.stock} onChange={u("stock")} placeholder="0" /></div>
                  <div><label>Stok minimum ({f.unit})</label><input type="number" min="0" step="0.1" value={f.minStock} onChange={u("minStock")} placeholder="0" /></div>
                  <div><label>Masa simpan (hari)</label><input type="number" min="1" value={f.shelfDays} onChange={u("shelfDays")} placeholder="90" /></div>
                </div>
              ),
            },
            {
              title: "Ringkasan & Simpan",
              subtitle: "Periksa kembali data bahan baku sebelum ditambahkan ke tabel.",
              valid: addStep1Valid && addStep2Valid,
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Nama Bahan</span><b>{f.name || "-"}</b></div>
                  <div className="confirm-detail-row"><span>Satuan</span><b>{f.unit}</b></div>
                  <div className="confirm-detail-row"><span>Harga Satuan</span><b>{rp(Number(f.price) || 0)} / {f.unit}</b></div>
                  <div className="confirm-detail-row"><span>Stok Awal</span><b>{f.stock || 0} {f.unit}</b></div>
                  <div className="confirm-detail-row"><span>Stok Minimum</span><b>{f.minStock || 0} {f.unit}</b></div>
                  <div className="confirm-detail-row"><span>Masa Simpan</span><b>{f.shelfDays || 90} hari</b></div>
                </div>
              ),
            },
          ]}
        />
      )}

      {editId && (
        <StepModal
          title="Ubah Data Bahan Baku"
          desc="Perbarui informasi bahan baku dalam 3 langkah."
          icon="edit"
          submitLabel="Simpan Perubahan"
          onSubmit={() => {
            if (onEdit(editId, draft)) {
              setUpdatedBanner(`Data bahan ${draft.name} berhasil diperbarui.`);
              setEditId(null);
            }
          }}
          onClose={() => setEditId(null)}
          steps={[
            {
              title: "Identitas Bahan",
              subtitle: "Perbarui nama bahan dan satuannya.",
              valid: editStep1Valid,
              invalidMsg: "Nama bahan tidak boleh kosong.",
              content: (
                <div className="g-row2">
                  <div><label>Nama bahan</label><input value={draft.name || ""} onChange={d("name")} autoFocus /></div>
                  <div><label>Satuan</label><select value={draft.unit || "kg"} onChange={d("unit")}>{UNITS.map((x) => <option key={x}>{x}</option>)}</select></div>
                </div>
              ),
            },
            {
              title: "Harga & Stok Min.",
              subtitle: "Atur harga satuan, batas stok minimum, dan masa simpan.",
              valid: editStep2Valid,
              invalidMsg: "Isi harga dengan benar, stok minimum minimal 0, dan masa simpan minimal 1 hari.",
              content: (
                <div className="plan-row3">
                  <div><label>Harga per satuan (Rp)</label><input type="number" min="0" value={draft.price ?? ""} onChange={d("price")} /></div>
                  <div><label>Stok minimum</label><input type="number" min="0" step="0.1" value={draft.minStock ?? ""} onChange={d("minStock")} placeholder="0" /></div>
                  <div><label>Masa simpan (hari)</label><input type="number" min="1" value={draft.shelfDays ?? ""} onChange={d("shelfDays")} placeholder="90" /></div>
                </div>
              ),
            },
            {
              title: "Konfirmasi Ubah",
              subtitle: "Tinjau perubahan sebelum diterapkan ke daftar bahan.",
              valid: editStep1Valid && editStep2Valid,
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Kode Bahan</span><b>{editId}</b></div>
                  <div className="confirm-detail-row"><span>Nama Bahan</span><b>{draft.name}</b></div>
                  <div className="confirm-detail-row"><span>Satuan</span><b>{draft.unit}</b></div>
                  <div className="confirm-detail-row"><span>Harga Satuan</span><b>{rp(Number(draft.price) || 0)}</b></div>
                  <div className="confirm-detail-row"><span>Stok Minimum</span><b>{draft.minStock || 0} {draft.unit}</b></div>
                  <div className="confirm-detail-row"><span>Masa Simpan</span><b>{draft.shelfDays || 0} hari</b></div>
                </div>
              ),
            },
          ]}
        />
      )}

      {deleteItem && (
        <ConfirmModal
          title={`Hapus Bahan ${deleteItem.name}?`}
          message="Bahan yang dihapus akan hilang dari daftar bahan baku."
          details={[
            ["Kode", deleteItem.id],
            ["Sisa Stok", `${fmtQty(deleteItem.stock)} ${deleteItem.unit}`],
          ]}
          tone="danger"
          icon="trash"
          confirmLabel="Ya, Hapus Bahan"
          onConfirm={() => {
            const id = deleteItem.id;
            setDeleteItem(null);
            onDelete(id);
          }}
          onCancel={() => setDeleteItem(null)}
        />
      )}
    </>
  );
}
