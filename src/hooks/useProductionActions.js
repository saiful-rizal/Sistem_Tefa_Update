import { api } from "../lib/api.js";
import { dayNameID } from "../lib/optimasi-lp.js";
import { capacityOf, ymd } from "../lib/pos.js";
import { PRODUCTION_PROCESS } from "../lib/roles.js";
import { localYmd } from "../lib/stokjadi.js";

export function useProductionActions(store, plan) {
  const {
    params,
    products, setProducts,
    materials, setMaterials,
    setLogs,
    setApproved,
    setRealisasi,
    setBatches,
    runs, setRuns,
    who, notify, guard, logAudit, syncApi,
  } = store;

  const deductMaterialsForUsage = (usage, noteBuilder) => {
    const kurang = materials.filter((m) => usage[m.id] > m.stock + 1e-9);
    if (kurang.length) {
      notify("Stok tidak cukup untuk: " + kurang.map((m) => m.name).join(", ") + ". Ajukan pembelian dahulu.", "error");
      return null;
    }
    const today = ymd();
    const materialUpdates = materials.map((m) => ({
      id: m.id,
      stock: Math.max(0, Math.round((m.stock - (usage[m.id] || 0)) * 100) / 100),
    }));
    const stockMap = Object.fromEntries(materialUpdates.map((u) => [u.id, u.stock]));
    const newLogs = materials
      .filter((m) => (usage[m.id] || 0) > 0)
      .map((m, i) => ({
        id: "LOG" + String(Date.now()).slice(-5) + i,
        date: today,
        materialId: m.id,
        type: "Keluar",
        qty: usage[m.id],
        note: noteBuilder(m),
        by: who,
      }));
    setMaterials((prev) => prev.map((m) => ({ ...m, stock: stockMap[m.id] ?? m.stock })));
    setLogs((prev) => [...newLogs, ...prev].slice(0, 100));
    return { materialUpdates, newLogs };
  };

  const approvePlan = () => {
    if (!guard("plan.approve", "Hanya Admin Utama yang dapat menyetujui rencana.")) return;
    if (plan.status !== "Optimal") return notify("Rencana belum layak, perbaiki input terlebih dahulu.", "error");
    const nextApproved = { status: "approved", approvedAt: new Date().toISOString(), approvedBy: who, snapshot: plan };
    setApproved(nextApproved);
    syncApi(() => api.saveSetting("approved_plan", nextApproved, who), "Persetujuan rencana");
    logAudit("Rencana disetujui", `Modal ${plan.modal} • laba ${Math.round(plan.monthly.profit)}`);
    notify("Rencana bulanan disetujui dan diterbitkan ke Admin Produksi.");
  };

  const revokePlan = () => {
    if (!guard("plan.approve")) return;
    setApproved(null);
    syncApi(() => api.saveSetting("approved_plan", null, who), "Pembatalan rencana");
    logAudit("Rencana ditarik", "");
    notify("Rencana ditarik kembali menjadi draft.");
  };

  const reportProduction = ({ reject, note, deduct, ...production }) => {
    if (!guard("production.report")) return false;
    const xs = products.map((_, index) => Math.max(0, Number(production[`x${index + 1}`]) || 0));
    if (!xs.some((quantity) => quantity > 0)) {
      notify("Isi minimal satu jumlah produksi.", "error");
      return false;
    }
    const reported = Object.fromEntries(xs.map((quantity, index) => [`x${index + 1}`, quantity]));
    const usage = Object.fromEntries(
      materials.map((m) => [
        m.id,
        Math.round(xs.reduce((s, x, i) => s + x * ((products[i] && products[i].bom[m.id]) || 0), 0) * 100) / 100,
      ])
    );

    let materialUpdates = [];
    let newLogs = [];
    if (deduct) {
      const deducted = deductMaterialsForUsage(usage, () => "Pemakaian produksi (otomatis dari realisasi)");
      if (!deducted) return false;
      materialUpdates = deducted.materialUpdates;
      newLogs = deducted.newLogs;
    }

    const d = new Date();
    const report = {
      id: "REAL" + Date.now(),
      date: localYmd(d),
      day: dayNameID(d),
      ...reported,
      reject: Number(reject) || 0,
      note,
      by: who,
    };
    const newBatches = xs
      .map((x, i) => ({ id: "B" + Date.now() + i, productId: products[i].id, date: localYmd(), qty: x, remaining: x }))
      .filter((b) => b.qty > 0);

    setRealisasi((prev) => [report, ...prev].slice(0, 200));
    setBatches((prev) => [...newBatches, ...prev].slice(0, 300));
    syncApi(() => api.createProductionReport({ report, batches: newBatches, materialUpdates, stockLogs: newLogs }), "Realisasi produksi");
    logAudit("Realisasi produksi", products.map((product, index) => (xs[index] > 0 ? `${product.name} ${xs[index]}` : null)).filter(Boolean).join(", "));
    notify("Realisasi produksi tersimpan." + (deduct ? " Stok bahan dikurangi." : ""));
    return true;
  };

  const startRun = ({ productId, kg }) => {
    if (!guard("process.track", "Hanya Admin Produksi / Admin Utama yang dapat memulai batch produksi.")) return false;
    const p = products.find((x) => x.id === productId);
    const berat = Number(kg);
    if (!p || !(berat > 0)) {
      notify("Pilih produk dan isi berat adonan (kg).", "error");
      return false;
    }
    const cap = capacityOf(params);
    const today = ymd();
    const todayKg = runs
      .filter((r) => r.date === today && r.status !== "batal")
      .reduce((s, r) => s + (Number(r.kg) || 0), 0);
    if (todayKg === 0 && berat < cap.min) {
      notify(`Batch pertama hari ini minimal ${cap.min} kg (mode ${cap.label}).`, "error");
      return false;
    }
    if (todayKg + berat > cap.max + 1e-9) {
      notify(`Melebihi kapasitas hari ini (${cap.label}). Sisa kapasitas ${Math.max(0, cap.max - todayKg)} kg.`, "error");
      return false;
    }

    const units = Math.floor((berat * 1000) / (p.beratAdonan || 50));
    const need = Object.fromEntries(
      materials.map((m) => [m.id, Math.round(units * ((p.bom && p.bom[m.id]) || 0) * 100) / 100])
    );
    const deducted = deductMaterialsForUsage(need, () => `Penimbangan batch ${p.name} ${berat} kg`);
    if (!deducted) return false;

    const now = new Date().toISOString();
    const run = {
      id: "RUN" + String(Date.now()).slice(-7),
      date: today,
      productId,
      productName: p.name,
      kg: berat,
      units,
      startedAt: now,
      current: 0,
      status: "jalan",
      by: who,
      stages: PRODUCTION_PROCESS.map((st, i) => ({ id: st.id, startedAt: i === 0 ? now : null, doneAt: null })),
    };
    setRuns((prev) => [run, ...prev].slice(0, 200));
    syncApi(() => api.startRun({ run, materialUpdates: deducted.materialUpdates, stockLogs: deducted.newLogs }), "Mulai batch produksi");
    logAudit("Mulai batch produksi", `${run.id} ${p.name} ${berat} kg`);
    notify(`Batch ${p.name} ${berat} kg dimulai. Tahap 1: Penimbangan.`);
    return true;
  };

  const advanceRun = (runId) => {
    if (!guard("process.track")) return false;
    const r = runs.find((x) => x.id === runId);
    if (!r || r.status !== "jalan") return false;
    const now = new Date().toISOString();
    const last = r.current >= r.stages.length - 1;
    const stages = r.stages.map((st, i) =>
      i === r.current ? { ...st, doneAt: now, doneBy: who } : i === r.current + 1 ? { ...st, startedAt: now } : st
    );
    const nextCurrent = last ? r.current : r.current + 1;
    const nextStatus = last ? "selesai" : "jalan";
    const finishedAt = last ? now : undefined;

    setRuns((prev) => prev.map((x) => (x.id === runId ? { ...x, stages, current: nextCurrent, status: nextStatus, finishedAt } : x)));
    const st = PRODUCTION_PROCESS[r.current];
    if (!last) {
      syncApi(() => api.updateRun(runId, { stages, current: nextCurrent, status: nextStatus, updatedBy: who }), "Tahap produksi");
      logAudit("Tahap produksi selesai", `${r.id} ${st ? st.name : ""}`);
      return { finished: false, stageIndex: r.current, productName: r.productName };
    }

    const idx = products.findIndex((p) => p.id === r.productId);
    const newBatch = { id: "B" + Date.now(), productId: r.productId, date: localYmd(), qty: r.units, remaining: r.units };
    const newReal = {
      id: "REAL" + Date.now(),
      date: ymd(),
      day: dayNameID(new Date()),
      x1: 0,
      x2: 0,
      x3: 0,
      x4: 0,
      x5: 0,
      reject: 0,
      note: `Batch ${r.id}: ${r.productName} ${r.kg} kg`,
      by: who,
    };
    newReal["x" + (idx + 1)] = r.units;
    setBatches((prev) => [newBatch, ...prev].slice(0, 300));
    setRealisasi((prev) => [newReal, ...prev].slice(0, 200));
    syncApi(() => api.updateRun(runId, { stages, current: nextCurrent, status: nextStatus, finishedAt, batch: newBatch, realisasi: newReal, updatedBy: who }), "Batch produksi selesai");
    logAudit("Batch produksi selesai", `${r.id} ${r.units} pcs ${r.productName}`);
    notify(`Batch selesai: ${r.units} pcs ${r.productName} masuk stok barang jadi.`);
    return { finished: true, productName: r.productName, units: r.units, kg: r.kg };
  };

  const cancelRun = (runId) => {
    if (!guard("process.track")) return false;
    const target = runs.find((x) => x.id === runId && x.status === "jalan");
    if (!target) return false;
    setRuns((prev) => prev.map((x) => (x.id === runId && x.status === "jalan" ? { ...x, status: "batal" } : x)));
    syncApi(() => api.updateRun(runId, { status: "batal", updatedBy: who }), "Pembatalan batch");
    logAudit("Batch dibatalkan", runId);
    notify("Batch dibatalkan. Bahan yang sudah ditimbang tidak dikembalikan otomatis; koreksi lewat Stok Bahan Baku bila perlu.");
    return true;
  };

  const updateProduct = (id, k, v) => {
    if (!guard("master.edit", "Master data hanya dapat diubah Admin Utama.")) return;
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? (() => { const n = { ...p, [k]: v }; n.margin = n.price - n.hpp; return n; })() : p))
    );
    syncApi(() => api.updateProduct(id, { [k]: v, by: who }), "Ubah produk");
    logAudit("Ubah produk", `${id}.${k} = ${v}`);
  };

  const addProduct = (values) => {
    if (!guard("master.edit", "Master data hanya dapat diubah Admin Utama.")) return false;
    const name = String(values.name || "").trim();
    const numeric = ["price", "hpp", "oven", "mixer", "sdm", "dmax", "shelfDays"].map((key) => Number(values[key]));
    if (!name || products.some((product) => product.name.toLowerCase() === name.toLowerCase())) {
      notify(name ? "Nama produk sudah terdaftar." : "Nama produk tidak boleh kosong.", "error");
      return false;
    }
    if (numeric.some((value) => !Number.isFinite(value) || value < 0) || numeric[5] < 1 || numeric[6] < 1) {
      notify("Pastikan harga, HPP, kapasitas, permintaan, dan masa simpan berisi angka yang valid.", "error");
      return false;
    }
    const [price, hpp, oven, mixer, sdm, dmax, shelfDays] = numeric;
    const next = Math.max(0, ...products.map((product) => Number(String(product.id).replace(/\D/g, "")) || 0)) + 1;
    const bom = Object.fromEntries(
      materials
        .map((material) => [material.id, Number(values.bom && values.bom[material.id]) || 0])
        .filter(([, quantity]) => quantity > 0)
    );
    const product = { id: `PRD${String(next).padStart(2, "0")}`, name, price, hpp, margin: price - hpp, oven, mixer, sdm, dmin: 0, dmax, shelfDays, bom };
    setProducts((prev) => [...prev, product]);
    syncApi(() => api.createProduct({ ...product, sortOrder: products.length + 1, by: who }), "Tambah produk");
    logAudit("Tambah produk", `${product.id} ${name}`);
    notify("Produk berhasil ditambahkan.");
    return true;
  };

  const updateBom = (pid, mid, v) => {
    if (!guard("master.edit")) return;
    const target = products.find((p) => p.id === pid);
    const nextBom = { ...(target ? target.bom : {}), [mid]: v };
    setProducts((prev) => prev.map((p) => (p.id === pid ? { ...p, bom: nextBom } : p)));
    syncApi(() => api.updateProduct(pid, { bom: nextBom, by: who }), "Ubah resep");
    logAudit("Ubah resep", `${pid}/${mid} = ${v}`);
  };

  return {
    approvePlan,
    revokePlan,
    reportProduction,
    startRun,
    advanceRun,
    cancelRun,
    updateProduct,
    addProduct,
    updateBom,
  };
}
