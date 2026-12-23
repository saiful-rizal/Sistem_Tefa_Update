import { api } from "../lib/api.js";
import { fmtQty } from "../lib/format.js";
import { localYmd } from "../lib/stokjadi.js";

export function useInventoryActions(store) {
  const {
    materials, setMaterials,
    products, setProducts,
    setLogs,
    requests, setRequests,
    who, notify, guard, logAudit, syncApi,
  } = store;

  const applyStock = ({ materialId, type, qty, note, skipApi = false }) => {
    const q = Number(qty);
    if (!materialId || !(q > 0)) {
      notify("Pilih bahan dan isi jumlah lebih dari nol.", "error");
      return false;
    }
    const mat = materials.find((m) => m.id === materialId);
    if (!mat) return false;
    if (type === "Keluar" && mat.stock - q < -1e-9) {
      notify("Stok belum cukup untuk pengeluaran sebesar itu.", "error");
      return false;
    }
    const delta = type === "Masuk" ? q : type === "Keluar" ? -q : 0;
    const today = localYmd();
    const newStock = Math.max(0, Math.round((mat.stock + delta) * 100) / 100);
    const logEntry = {
      id: "LOG" + String(Date.now()).slice(-6),
      date: today,
      materialId,
      type,
      qty: q,
      note: note || (type === "Masuk" ? "Pembelian atau restock" : "Pemakaian produksi"),
      by: who,
    };
    setMaterials((prev) => prev.map((m) => (m.id === materialId ? { ...m, stock: newStock } : m)));
    setLogs((prev) => [logEntry, ...prev].slice(0, 100));
    if (!skipApi) {
      syncApi(() => api.createStockLog(logEntry, newStock), "Mutasi stok").then((result) => {
        const serverStock = Number(result?.newStock);
        if (Number.isFinite(serverStock)) {
          setMaterials((prev) => prev.map((m) => (m.id === materialId ? { ...m, stock: serverStock } : m)));
        }
      });
    }
    notify(`${type} ${mat.name} ${fmtQty(q)} ${mat.unit} tercatat.`);
    return { newStock, logEntry };
  };

  const addStockLog = (p) => {
    if (p.type === "Masuk" && !guard("stock.in", "Barang masuk langsung hanya untuk Admin Utama. Gunakan menu Pengajuan Bahan.")) return false;
    if (p.type === "Keluar" && !guard("stock.out")) return false;
    const ok = applyStock(p);
    if (ok) logAudit("Stok " + p.type, `${p.materialId} ${p.qty}`);
    return Boolean(ok);
  };

  const setStockDirect = (materialId, newStock) => {
    if (!guard("stock.adjust", "Tambah stok hanya untuk Admin Utama.")) return;
    logAudit("Tambah stok", `${materialId} → ${newStock}`);
    const v = Number(newStock);
    if (!(v >= 0)) {
      notify("Stok minimal nol.", "error");
      return;
    }
    const mat = materials.find((m) => m.id === materialId);
    const rounded = Math.round(v * 100) / 100;
    setMaterials((prev) => prev.map((m) => (m.id === materialId ? { ...m, stock: rounded } : m)));
    const logEntry = {
      id: "LOG" + String(Date.now()).slice(-6),
      date: localYmd(),
      materialId,
      type: "Penyesuaian",
      qty: v,
      note: `Stok diset manual dari ${fmtQty(mat ? mat.stock : 0)} menjadi ${fmtQty(v)}`,
      by: who,
    };
    setLogs((prev) => [logEntry, ...prev].slice(0, 100));
    syncApi(() => api.createStockLog(logEntry, rounded), "Tambah stok").then((result) => {
      const serverStock = Number(result?.newStock);
      if (Number.isFinite(serverStock)) {
        setMaterials((prev) => prev.map((m) => (m.id === materialId ? { ...m, stock: serverStock } : m)));
      }
    });
    notify(`Stok ${mat ? mat.name : materialId} diperbarui.`);
  };

  const createRequest = ({ materialId, qty, reason }) => {
    if (!guard("request.create")) return false;
    const q = Number(qty);
    if (!materialId || !(q > 0)) {
      notify("Pilih bahan dan isi jumlah lebih dari nol.", "error");
      return false;
    }
    const req = {
      id: "REQ" + String(Date.now()).slice(-6),
      date: localYmd(),
      by: who,
      materialId,
      qty: q,
      reason: reason || "-",
      status: "Menunggu",
    };
    setRequests((prev) => [req, ...prev]);
    syncApi(() => api.createPurchaseRequest(req), "Pengajuan bahan");
    logAudit("Pengajuan bahan", `${materialId} ${q}`);
    notify("Pengajuan dikirim ke Admin Utama.");
    return true;
  };

  const decideRequest = (id, ok) => {
    if (!guard("request.approve", "Hanya Admin Utama yang dapat menyetujui pengajuan.")) return;
    const status = ok ? "Disetujui" : "Ditolak";
    const decidedAt = new Date().toISOString();
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status, decidedBy: who, decidedAt } : r)));
    syncApi(() => api.decidePurchaseRequest(id, status, who), "Keputusan pengajuan");
    logAudit(ok ? "Pengajuan disetujui" : "Pengajuan ditolak", id);
  };

  const receiveRequest = (id) => {
    if (!guard("request.receive")) return;
    const r = requests.find((x) => x.id === id);
    if (!r || r.status !== "Disetujui") return notify("Hanya pengajuan yang disetujui yang dapat diterima.", "error");
    const stockRes = applyStock({ materialId: r.materialId, type: "Masuk", qty: r.qty, note: "Penerimaan pengajuan " + id, skipApi: true });
    if (!stockRes) return;
    const receivedAt = new Date().toISOString();
    setRequests((prev) => prev.map((x) => (x.id === id ? { ...x, status: "Diterima", receivedBy: who, receivedAt } : x)));
    syncApi(
      () => api.receivePurchaseRequest(id, { materialId: r.materialId, newStock: stockRes.newStock, log: stockRes.logEntry }),
      "Penerimaan bahan"
    ).then((result) => {
      const serverStock = Number(result?.newStock);
      if (Number.isFinite(serverStock)) {
        setMaterials((prev) => prev.map((m) => (m.id === r.materialId ? { ...m, stock: serverStock } : m)));
      }
    });
    logAudit("Penerimaan bahan", `${id} ${r.materialId} ${r.qty}`);
  };

  const addMaterial = (f) => {
    if (!guard("material.manage", "Pengelolaan bahan baku hanya untuk Admin Utama.")) return false;
    const name = String(f.name || "").trim();
    if (!name || !(Number(f.price) >= 0) || f.price === "") {
      notify("Isi nama bahan dan harga satuan.", "error");
      return false;
    }
    if (materials.some((m) => m.name.toLowerCase() === name.toLowerCase())) {
      notify("Bahan dengan nama itu sudah ada.", "error");
      return false;
    }
    const n = materials.reduce((mx, m) => Math.max(mx, parseInt(String(m.id).replace(/\D/g, ""), 10) || 0), 0) + 1;
    const id = "RM" + String(n).padStart(3, "0");
    const stock = Math.max(0, Number(f.stock) || 0);
    const mat = {
      id,
      name,
      unit: f.unit || "kg",
      category: f.category || "utama",
      stock,
      price: Number(f.price),
      minStock: Number(f.minStock) || 0,
      shelfDays: Number(f.shelfDays) || 90,
    };
    const initialLog = stock > 0
      ? { id: "LOG" + String(Date.now()).slice(-6), date: localYmd(), materialId: id, type: "Masuk", qty: stock, note: "Stok awal bahan baru", by: who }
      : null;
    setMaterials((prev) => [...prev, mat]);
    if (initialLog) setLogs((prev) => [initialLog, ...prev].slice(0, 100));
    syncApi(() => api.createMaterial({ ...mat, by: who }, initialLog), "Tambah bahan");
    logAudit("Tambah bahan", `${id} ${name}`);
    notify(`Bahan ${name} ditambahkan. Atur takarannya di Produk & Resep.`);
    return true;
  };

  const editMaterial = (id, d) => {
    if (!guard("material.manage")) return false;
    const name = String(d.name || "").trim();
    if (!name) {
      notify("Nama bahan tidak boleh kosong.", "error");
      return false;
    }
    const patch = {
      name,
      unit: d.unit,
      price: Number(d.price) || 0,
      minStock: Number(d.minStock) || 0,
      shelfDays: Number(d.shelfDays) || 0,
    };
    setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    syncApi(() => api.updateMaterial(id, { ...patch, by: who }), "Ubah bahan");
    logAudit("Ubah bahan", `${id} ${name}`);
    notify("Data bahan diperbarui.");
    return true;
  };

  const deleteMaterial = (id) => {
    if (!guard("material.manage")) return;
    const pakai = products.filter((p) => (p.bom[id] || 0) > 0).map((p) => p.name);
    if (pakai.length) {
      notify("Bahan masih dipakai di resep " + pakai.join(", ") + ". Kosongkan di Produk & Resep dahulu.", "error");
      return;
    }
    const m = materials.find((x) => x.id === id);
    setMaterials((prev) => prev.filter((x) => x.id !== id));
    setProducts((prev) => prev.map((p) => { const bom = { ...p.bom }; delete bom[id]; return { ...p, bom }; }));
    syncApi(() => api.deleteMaterial(id), "Hapus bahan");
    logAudit("Hapus bahan", `${id} ${m ? m.name : ""}`);
    notify("Bahan dihapus.");
  };

  const updateMaterial = (id, k, v) => {
    if (!guard("master.edit")) return;
    setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, [k]: v } : m)));
    syncApi(() => api.updateMaterial(id, { [k]: v, by: who }), "Ubah bahan");
    logAudit("Ubah bahan", `${id}.${k} = ${v}`);
  };

  return {
    addStockLog,
    setStockDirect,
    createRequest,
    decideRequest,
    receiveRequest,
    addMaterial,
    editMaterial,
    deleteMaterial,
    updateMaterial,
  };
}
