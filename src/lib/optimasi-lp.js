// ============================================================================
// OPTIMASI PRODUKSI ROTI — LINEAR PROGRAMMING / MILP (1 FILE TERPADU)
// Mengimplementasikan seluruh model matematis & 4 Layer Arsitektur Sistem:
//   1. Layer Input & Master Data (Modal, BOM > 5 bahan, Harga Jual, HPP, Demand)
//   2. Layer Logika & Penjadwalan (4 Minggu: Senin-Kamis Roti, Selasa-Jumat Kering)
//   3. Layer Engine Optimasi MILP Eksak (Branch-and-Bound Bilangan Bulat)
//   4. Layer Output (Target Produksi, Daftar Belanja Bahan, Jadwal, Proyeksi Laba)
//
// Model Matematis:
//   Variabel Keputusan : x_i ∈ Z>=0 (x1 = Roti Manis, x2 = Roti Tawar, x3 = Kue Kering)
//   Fungsi Tujuan      : max Z = Σ (p_i - c_i) * x_i
//   Kendala            :
//     - Modal          : Σ c_i * x_i <= Modal
//     - Mesin & SDM    : Σ t_{i,k} * x_i <= Kapasitas_k  (Oven, Mixer, SDM)
//     - Bahan Baku (n) : Σ a_{j,i} * x_i <= Stok_j       (untuk setiap bahan j = 1..n)
//     - Permintaan     : Dmin_i <= x_i <= Dmax_i
// ============================================================================

export const WEEKS = 4;
export const DAYS_ROTI = ["Senin", "Kamis"];
export const DAYS_KERING = ["Selasa", "Jumat"];
export const CYCLES_PER_MONTH = WEEKS * 2; // 8 siklus roti + 8 siklus kue kering

export const DEFAULT_PARAMS = {
  modal: 750000,          // Modal harian (Rp)
  modalBulanan: 15000000, // Modal bulanan M_total (Rp)
  ovenJam: 8,             // Kapasitas oven (jam/hari)
  mixerJam: 4,            // Kapasitas mixer (jam/hari)
  sdmJam: 16,             // Kapasitas tenaga kerja (jam/hari)
  orderMin: 50,           // Batas minimum pesanan khusus Roti Manis (Dmin)
};

export const DEFAULT_MATERIALS = [
  { id: "RM001", name: "Tepung Terigu", unit: "kg", category: "utama", stock: 50, price: 12000, minStock: 10, shelfDays: 180 },
  { id: "RM002", name: "Air", unit: "liter", category: "utama", stock: 100, price: 500, minStock: 20, shelfDays: 365 },
  { id: "RM003", name: "Ragi (Yeast)", unit: "kg", category: "utama", stock: 5, price: 120000, minStock: 1, shelfDays: 90 },
  { id: "RM004", name: "Garam", unit: "kg", category: "utama", stock: 10, price: 15000, minStock: 2, shelfDays: 365 },
  { id: "RM005", name: "Margarin", unit: "kg", category: "penunjang", stock: 10, price: 35000, minStock: 3, shelfDays: 60 },
  { id: "RM006", name: "Gula Pasir", unit: "kg", category: "penunjang", stock: 15, price: 16000, minStock: 5, shelfDays: 365 },
  { id: "RM007", name: "Telur Ayam", unit: "kg", category: "penunjang", stock: 20, price: 26000, minStock: 5, shelfDays: 14 },
  { id: "RM008", name: "Bread Improver", unit: "kg", category: "penunjang", stock: 5, price: 80000, minStock: 1, shelfDays: 180 },
  { id: "RM009", name: "Coklat", unit: "kg", category: "isian", stock: 10, price: 85000, minStock: 2, shelfDays: 180 },
  { id: "RM010", name: "Mesis", unit: "kg", category: "isian", stock: 10, price: 90000, minStock: 2, shelfDays: 180 },
  { id: "RM011", name: "Kacang", unit: "kg", category: "isian", stock: 10, price: 60000, minStock: 2, shelfDays: 180 },
  { id: "RM012", name: "Susu", unit: "liter", category: "isian", stock: 20, price: 18000, minStock: 5, shelfDays: 7 },
  { id: "RM013", name: "Bahan Lain-lain", unit: "kg", category: "lain", stock: 20, price: 30000, minStock: 5, shelfDays: 180 },
];

export const DEFAULT_PRODUCTS = [
  {
    id: "PRD01",
    name: "Roti Manis",
    price: 5000,
    hpp: 3000,
    margin: 2000,
    oven: 2,
    mixer: 1,
    sdm: 1,
    dmin: 0,
    dmax: 250,
    shelfDays: 3,
    bom: { RM001: 0.026, RM002: 0.01, RM003: 0.0003, RM004: 0.0003, RM005: 0.003, RM006: 0.004, RM007: 0.003, RM008: 0.0003, RM013: 0.0005, RM009: 0.0015, RM010: 0.0005, RM012: 0.0015 },
  },
  {
    id: "PRD02",
    name: "Roti Tawar",
    price: 12000,
    hpp: 7000,
    margin: 5000,
    oven: 5,
    mixer: 2,
    sdm: 3,
    dmin: 0,
    dmax: 100,
    shelfDays: 4,
    bom: { RM001: 0.13, RM002: 0.05, RM003: 0.0015, RM004: 0.0015, RM005: 0.015, RM006: 0.02, RM007: 0.015, RM008: 0.0015, RM013: 0.0025, RM012: 0.01 },
  },
  {
    id: "PRD03",
    name: "Roti Kering (Bagelan)",
    price: 10000,
    hpp: 6000,
    margin: 4000,
    oven: 3,
    mixer: 1.5,
    sdm: 2,
    dmin: 0,
    dmax: 100,
    shelfDays: 14,
    bom: { RM001: 0.052, RM002: 0.02, RM003: 0.0006, RM004: 0.0006, RM005: 0.006, RM006: 0.008, RM007: 0.006, RM008: 0.0006, RM013: 0.001, RM009: 0.002, RM011: 0.004, RM012: 0.002 },
  },
];

const floorDiv = (avail, perUnit) => (perUnit > 0 ? Math.floor(avail / perUnit + 1e-9) : Infinity);
const marginOf = (p) => (p.margin != null ? p.margin : (p.price || 0) - (p.hpp || 0));

/**
 * Hitung total biaya bahan baku murni per 1 unit produk dari matriks resep BOM.
 */
export function hitungBiayaResepPerUnit(product, materials = DEFAULT_MATERIALS) {
  const bom = product?.bom || {};
  return materials.reduce((sum, m) => sum + (bom[m.id] || 0) * (m.price || 0), 0);
}

/**
 * Hitung batas atas produksi berdasarkan stok seluruh bahan baku (a_{j,i} * x_i <= Stok_j).
 */
export function batasStokProduk(stockMap, bom = {}, dmax = Infinity) {
  let cap = dmax;
  for (const mid of Object.keys(bom)) {
    const need = bom[mid] || 0;
    if (need > 0) {
      cap = Math.min(cap, Math.floor(((stockMap[mid] ?? 0) + 1e-9) / need));
    }
  }
  return Math.max(0, cap);
}

/**
 * Prediksi daya tahan stok bahan baku (hari) dan saran pembelian untuk 7 hari ke depan.
 */
export function prediksiKetahananStok(materials, usage, remain) {
  const out = {};
  for (const m of materials) {
    const need = usage[m.id] || 0;
    const left = Math.max(0, remain[m.id] ?? m.stock);
    const days = need > 1e-9 ? Math.min(99, left / need) : 99;
    const suggest7 = Math.max(0, need * 7 - left);
    const status =
      left <= 0
        ? "Habis"
        : left < (m.minStock || 0)
          ? "Kritis"
          : need > 0 && days < 3
            ? "Menipis"
            : left < (m.minStock || 0) * 2
              ? "Waspada"
              : "Aman";

    out[m.id] = {
      need,
      left,
      days,
      daysLabel: need > 1e-9 ? (days >= 99 ? "99 lebih" : days.toFixed(1).replace(".", ",")) : "Belum terpakai",
      suggest7,
      status,
    };
  }
  return out;
}

/**
 * Verifikasi apakah sebuah solusi x memenuhi seluruh kendala model LP/MILP.
 */
export function verifikasiKendalaLP(xs, params, materials = DEFAULT_MATERIALS, products = DEFAULT_PRODUCTS) {
  const caps = {
    modal: Number(params.modal) || 0,
    oven: (Number(params.ovenJam) || 0) * 60,
    mixer: (Number(params.mixerJam) || 0) * 60,
    sdm: (Number(params.sdmJam) || 0) * 60,
  };
  const used = {
    modal: xs.reduce((s, x, i) => s + x * (products[i]?.hpp || 0), 0),
    oven: xs.reduce((s, x, i) => s + x * (products[i]?.oven || 0), 0),
    mixer: xs.reduce((s, x, i) => s + x * (products[i]?.mixer || 0), 0),
    sdm: xs.reduce((s, x, i) => s + x * (products[i]?.sdm || 0), 0),
  };

  const violations = [];
  if (used.modal > caps.modal + 1e-6) violations.push(`Modal terlampaui (${used.modal} > ${caps.modal})`);
  if (used.oven > caps.oven + 1e-6) violations.push(`Oven terlampaui (${used.oven} > ${caps.oven} menit)`);
  if (used.mixer > caps.mixer + 1e-6) violations.push(`Mixer terlampaui (${used.mixer} > ${caps.mixer} menit)`);
  if (used.sdm > caps.sdm + 1e-6) violations.push(`SDM terlampaui (${used.sdm} > ${caps.sdm} menit)`);

  for (const m of materials) {
    const need = xs.reduce((s, x, i) => s + x * ((products[i]?.bom || {})[m.id] || 0), 0);
    if (need > (m.stock || 0) + 1e-6) {
      violations.push(`Stok ${m.name} kurang (${need.toFixed(3)} > ${m.stock} ${m.unit})`);
    }
  }
  products.forEach((p, i) => {
    const dmin = i === 0 ? Math.max(p.dmin || 0, Number(params.orderMin) || 0) : p.dmin || 0;
    const dmax = p.dmax ?? Infinity;
    if (xs[i] < dmin || xs[i] > dmax || !Number.isInteger(xs[i])) {
      violations.push(`Permintaan/integritas ${p.name} tidak valid (${xs[i]})`);
    }
  });

  return { feasible: violations.length === 0, violations, used, caps };
}

/**
 * LAYER 3 (ENGINE OPTIMASI MILP EKSAK) — SKENARIO HARIAN / PER SIKLUS
 * Menggunakan Branch-and-Bound bilangan bulat untuk memaksimalkan laba:
 *   max Z = Σ (p_i - c_i) * x_i
 * dengan kendala modal, oven, mixer, SDM, stok seluruh bahan baku (n > 5), dan Dmin <= x_i <= Dmax.
 */
export function solveProduksiHarian(
  params = DEFAULT_PARAMS,
  materials = DEFAULT_MATERIALS,
  products = DEFAULT_PRODUCTS,
  { useStockConstraint = true } = {}
) {
  const n = products.length;
  const caps = {
    modal: Math.max(0, Number(params.modal) || 0),
    oven: Math.max(0, (Number(params.ovenJam) || 0) * 60),
    mixer: Math.max(0, (Number(params.mixerJam) || 0) * 60),
    sdm: Math.max(0, (Number(params.sdmJam) || 0) * 60),
  };

  const stockMap = {};
  const usage = {};
  const remain = {};
  for (const m of materials) {
    stockMap[m.id] = useStockConstraint ? Math.max(0, Number(m.stock) || 0) : Infinity;
    usage[m.id] = 0;
    remain[m.id] = m.stock;
  }

  const infeasible = (reason) => ({
    status: "Infeasible",
    reason,
    x: products.map(() => 0),
    x1: 0,
    x2: 0,
    x3: 0,
    profit: 0,
    revenue: 0,
    used: { modal: 0, oven: 0, mixer: 0, sdm: 0 },
    usage,
    remain,
    caps,
    bottleneck: "Belum ada",
    bottleneckPct: 0,
    stockConstrained: false,
    coverage: {},
  });

  const dmins = products.map((p, i) => (i === 0 ? Math.max(p.dmin || 0, Number(params.orderMin) || 0) : p.dmin || 0));
  const dmaxs = products.map((p) => (p.dmax != null ? p.dmax : Infinity));
  const margins = products.map(marginOf);

  // Cek kelayakan batas minimum (Dmin)
  let minModal = 0, minOven = 0, minMixer = 0, minSdm = 0;
  const minMatUsage = {};
  for (let i = 0; i < n; i++) {
    if (dmins[i] > dmaxs[i]) return infeasible(`Pesanan minimum ${products[i].name} melebihi Dmax.`);
    minModal += dmins[i] * (products[i].hpp || 0);
    minOven += dmins[i] * (products[i].oven || 0);
    minMixer += dmins[i] * (products[i].mixer || 0);
    minSdm += dmins[i] * (products[i].sdm || 0);
    for (const m of materials) {
      minMatUsage[m.id] = (minMatUsage[m.id] || 0) + dmins[i] * ((products[i].bom || {})[m.id] || 0);
    }
  }
  if (minModal > caps.modal + 1e-9) return infeasible("Modal belum cukup untuk memenuhi pesanan khusus minimum.");
  if (minOven > caps.oven + 1e-9 || minMixer > caps.mixer + 1e-9 || minSdm > caps.sdm + 1e-9) {
    return infeasible("Kapasitas mesin atau SDM belum cukup untuk pesanan khusus minimum.");
  }
  if (useStockConstraint) {
    const kurang = materials.find((m) => (minMatUsage[m.id] || 0) > (stockMap[m.id] || 0) + 1e-9);
    if (kurang) return infeasible(`Stok ${kurang.name} tidak cukup untuk memenuhi pesanan minimum.`);
  }

  // Hitung batas atas per produk dari sisa kapasitas setelah Dmin terpenuhi
  const maxPossible = (idx, remModal, remOven, remMixer, remSdm, remStocks) => {
    const p = products[idx];
    let hi = Math.min(
      dmaxs[idx],
      dmins[idx] + floorDiv(remModal, p.hpp || 0),
      dmins[idx] + floorDiv(remOven, p.oven || 0),
      dmins[idx] + floorDiv(remMixer, p.mixer || 0),
      dmins[idx] + floorDiv(remSdm, p.sdm || 0)
    );
    if (useStockConstraint && p.bom) {
      for (const mid of Object.keys(p.bom)) {
        const need = p.bom[mid] || 0;
        if (need > 0) {
          hi = Math.min(hi, dmins[idx] + floorDiv(remStocks[mid] || 0, need));
        }
      }
    }
    return Math.max(dmins[idx], Number.isFinite(hi) ? hi : dmins[idx]);
  };

  // Branch-and-Bound eksak untuk bilangan bulat (MILP)
  let bestProfit = -1;
  let bestX = null;
  let nodes = 0;
  const MAX_NODES = 120000;
  const currentX = new Array(n).fill(0);

  const upperBound = (startIdx, curProfit, remModal, remOven, remMixer, remSdm, remStocks) => {
    let ub = curProfit;
    for (let i = startIdx; i < n; i++) {
      if (margins[i] <= 0) continue;
      const hi = maxPossible(i, remModal, remOven, remMixer, remSdm, remStocks);
      ub += hi * margins[i];
    }
    return ub;
  };

  const dfs = (idx, curProfit, remModal, remOven, remMixer, remSdm, remStocks) => {
    if (nodes++ > MAX_NODES) return;
    if (idx === n) {
      if (curProfit > bestProfit) {
        bestProfit = curProfit;
        bestX = [...currentX];
      }
      return;
    }
    // Pruning jika batas atas optimistik tidak bisa mengalahkan bestProfit
    if (upperBound(idx, curProfit, remModal, remOven, remMixer, remSdm, remStocks) <= bestProfit) return;

    const p = products[idx];
    const lo = dmins[idx];
    const hi = maxPossible(idx, remModal, remOven, remMixer, remSdm, remStocks);

    // Iterasi dari hi -> lo agar solusi tinggi ditemukan cepat dan mempercepat pruning
    for (let v = hi; v >= lo; v--) {
      const add = v - lo;
      const nm = remModal - add * (p.hpp || 0);
      const no = remOven - add * (p.oven || 0);
      const nx = remMixer - add * (p.mixer || 0);
      const ns = remSdm - add * (p.sdm || 0);
      if (nm < -1e-9 || no < -1e-9 || nx < -1e-9 || ns < -1e-9) continue;

      let nextStocks = remStocks;
      if (useStockConstraint) {
        let ok = true;
        nextStocks = { ...remStocks };
        for (const m of materials) {
          const need = add * ((p.bom || {})[m.id] || 0);
          if (need > 0) {
            nextStocks[m.id] -= need;
            if (nextStocks[m.id] < -1e-9) { ok = false; break; }
          }
        }
        if (!ok) continue;
      }

      currentX[idx] = v;
      dfs(idx + 1, curProfit + v * margins[idx], nm, no, nx, ns, nextStocks);
    }
  };

  const remStocksInit = {};
  for (const m of materials) {
    remStocksInit[m.id] = useStockConstraint ? (stockMap[m.id] || 0) - (minMatUsage[m.id] || 0) : Infinity;
  }

  dfs(
    0,
    0,
    caps.modal - minModal,
    caps.oven - minOven,
    caps.mixer - minMixer,
    caps.sdm - minSdm,
    remStocksInit
  );

  if (!bestX) return infeasible("Belum ada kombinasi produksi yang memenuhi seluruh kendala.");

  const used = {
    modal: bestX.reduce((s, x, i) => s + x * (products[i]?.hpp || 0), 0),
    oven: bestX.reduce((s, x, i) => s + x * (products[i]?.oven || 0), 0),
    mixer: bestX.reduce((s, x, i) => s + x * (products[i]?.mixer || 0), 0),
    sdm: bestX.reduce((s, x, i) => s + x * (products[i]?.sdm || 0), 0),
  };

  for (const m of materials) {
    usage[m.id] = bestX.reduce((s, x, i) => s + x * ((products[i]?.bom || {})[m.id] || 0), 0);
    remain[m.id] = useStockConstraint ? Math.max(0, (stockMap[m.id] || 0) - usage[m.id]) : m.stock;
  }

  const utils = [
    { k: "Modal", v: caps.modal > 0 ? used.modal / caps.modal : 0 },
    { k: "Oven", v: caps.oven > 0 ? used.oven / caps.oven : 0 },
    { k: "Mixer", v: caps.mixer > 0 ? used.mixer / caps.mixer : 0 },
    { k: "SDM", v: caps.sdm > 0 ? used.sdm / caps.sdm : 0 },
  ];
  if (useStockConstraint) {
    for (const m of materials) {
      if ((m.stock || 0) > 0) utils.push({ k: m.name, v: usage[m.id] / m.stock });
    }
  }
  utils.sort((a, b) => b.v - a.v);

  const coverage = prediksiKetahananStok(materials, usage, remain);
  const stockConstrained = useStockConstraint && materials.some((m) => remain[m.id] < (m.minStock || 0));

  return {
    status: "Optimal",
    x: bestX,
    x1: bestX[0] || 0,
    x2: bestX[1] || 0,
    x3: bestX[2] || 0,
    profit: bestProfit,
    revenue: bestX.reduce((s, x, i) => s + x * (products[i]?.price || 0), 0),
    used,
    usage,
    remain,
    caps,
    bottleneck: utils[0] ? utils[0].k : "Belum ada",
    bottleneckPct: utils[0] ? Math.round(utils[0].v * 100) : 0,
    stockConstrained,
    coverage,
  };
}

/**
 * LAYER 2, 3 & 4 — PERENCANA BULANAN (ALOKASI MODAL, BELANJA BAHAN, JADWAL & LABA)
 * Sesuai arsitektur klien:
 *   - Siklus 1 (Senin & Kamis) : Roti Manis + Roti Tawar (8 siklus / bulan)
 *   - Siklus 2 (Selasa & Jumat): Kue Kering / Bagelan   (8 siklus / bulan)
 */
export function hitungRencanaBulanan(
  params = DEFAULT_PARAMS,
  products = DEFAULT_PRODUCTS,
  materials = DEFAULT_MATERIALS
) {
  const [A, B, C] = products;
  const M = Math.max(0, Number(params.modalBulanan) || 0);
  const caps = {
    oven: (Number(params.ovenJam) || 0) * 60,
    mixer: (Number(params.mixerJam) || 0) * 60,
    sdm: (Number(params.sdmJam) || 0) * 60,
  };
  const dminA = Math.max(A.dmin || 0, Number(params.orderMin) || 0);

  const solveCycleRoti = (modalCycle) => {
    const res = solveProduksiHarian(
      { ...params, modal: modalCycle, orderMin: dminA },
      materials,
      [A, B],
      { useStockConstraint: false }
    );
    return res.status === "Optimal" ? { x1: res.x1, x2: res.x2, profit: res.profit } : null;
  };

  const solveCycleKering = (modalCycle) => {
    const res = solveProduksiHarian(
      { ...params, modal: modalCycle, orderMin: C.dmin || 0 },
      materials,
      [C],
      { useStockConstraint: false }
    );
    return res.status === "Optimal" ? { x3: res.x1, profit: res.profit } : { x3: 0, profit: 0 };
  };

  // Cari pembagian persentase modal terbaik antara Siklus Roti dan Siklus Kue Kering
  let best = null;
  for (let pct = 0; pct <= 100; pct++) {
    const mRoti = (M * pct) / 100;
    const mKering = M - mRoti;
    const r = solveCycleRoti(mRoti / CYCLES_PER_MONTH);
    if (!r) continue;
    const k = solveCycleKering(mKering / CYCLES_PER_MONTH);
    const totalProfit = CYCLES_PER_MONTH * (r.profit + k.profit);
    if (!best || totalProfit > best.totalProfit) {
      best = { pct, r, k, totalProfit, mRoti, mKering };
    }
  }

  if (!best) {
    return {
      status: "Infeasible",
      reason: "Modal atau kapasitas belum cukup untuk memenuhi pesanan minimum per siklus.",
      modal: M,
      monthly: { x1: 0, x2: 0, x3: 0, units: 0, revenue: 0, hpp: 0, profit: 0 },
      shopping: [],
      days: [],
      usage: {},
    };
  }

  const { r, k } = best;
  const monthly = {
    x1: CYCLES_PER_MONTH * r.x1,
    x2: CYCLES_PER_MONTH * r.x2,
    x3: CYCLES_PER_MONTH * k.x3,
  };
  const xs = [monthly.x1, monthly.x2, monthly.x3];
  monthly.units = xs.reduce((s, x) => s + x, 0);
  monthly.revenue = xs.reduce((s, x, i) => s + x * products[i].price, 0);
  monthly.hpp = xs.reduce((s, x, i) => s + x * products[i].hpp, 0);
  monthly.profit = monthly.revenue - monthly.hpp;

  // Matriks kebutuhan bahan baku bulanan (BOM * output bulanan)
  const usage = {};
  for (const m of materials) {
    usage[m.id] = xs.reduce((s, x, i) => s + x * ((products[i].bom || {})[m.id] || 0), 0);
  }

  // Rencana belanja bahan baku (kebutuhan + stok pengaman - stok saat ini)
  const shopping = materials.map((m) => {
    const need = usage[m.id] || 0;
    const safety = m.minStock || 0;
    const buy = Math.max(0, Math.ceil((need + safety - (m.stock || 0)) * 10) / 10);
    const weekly = (m.shelfDays || 999) < 30;
    return {
      id: m.id,
      name: m.name,
      unit: m.unit,
      need,
      stock: m.stock || 0,
      safety,
      buy,
      price: m.price || 0,
      cost: buy * (m.price || 0),
      freq: weekly ? "Mingguan (4x)" : "Sekali di awal bulan (Bulk)",
      perWeek: weekly ? Math.ceil((buy / WEEKS) * 10) / 10 : null,
      shelfDays: m.shelfDays,
    };
  });

  const belanja = shopping.reduce((s, x) => s + x.cost, 0);
  const bahanTerpakai = xs.reduce((s, x, i) => s + x * hitungBiayaResepPerUnit(products[i], materials), 0);

  // Utilisasi & faktor pembatas (bottleneck)
  const util = (used, cap) => (cap > 0 ? used / cap : 0);
  const rotiUsed = {
    oven: r.x1 * A.oven + r.x2 * B.oven,
    mixer: r.x1 * A.mixer + r.x2 * B.mixer,
    sdm: r.x1 * A.sdm + r.x2 * B.sdm,
    modal: r.x1 * A.hpp + r.x2 * B.hpp,
  };
  const kerUsed = {
    oven: k.x3 * C.oven,
    mixer: k.x3 * C.mixer,
    sdm: k.x3 * C.sdm,
    modal: k.x3 * C.hpp,
  };
  const utilRoti = {
    Oven: util(rotiUsed.oven, caps.oven),
    Mixer: util(rotiUsed.mixer, caps.mixer),
    SDM: util(rotiUsed.sdm, caps.sdm),
    Modal: util(rotiUsed.modal, best.mRoti / CYCLES_PER_MONTH),
  };
  const utilKering = {
    Oven: util(kerUsed.oven, caps.oven),
    Mixer: util(kerUsed.mixer, caps.mixer),
    SDM: util(kerUsed.sdm, caps.sdm),
    Modal: util(kerUsed.modal, best.mKering / CYCLES_PER_MONTH),
  };
  const topRoti = Object.entries(utilRoti).sort((a, b) => b[1] - a[1])[0];
  const topKering = Object.entries(utilKering).sort((a, b) => b[1] - a[1])[0];
  const atDemand = r.x2 >= B.dmax && k.x3 >= C.dmax;
  const bottleneck =
    atDemand && topRoti[1] < 0.95 && topKering[1] < 0.95
      ? { name: "Permintaan pasar (Dmax)", pct: 100 }
      : topRoti[1] >= topKering[1]
        ? { name: `${topRoti[0]} (siklus roti)`, pct: Math.round(topRoti[1] * 100) }
        : { name: `${topKering[0]} (siklus kering)`, pct: Math.round(topKering[1] * 100) };

  // Jadwal produksi 4 minggu (Senin, Selasa, Kamis, Jumat)
  const days = [];
  for (let w = 1; w <= WEEKS; w++) {
    for (const [day, group] of [["Senin", "roti"], ["Selasa", "kering"], ["Kamis", "roti"], ["Jumat", "kering"]]) {
      days.push(
        group === "roti"
          ? {
              week: w,
              day,
              group,
              items: [{ pid: A.id, name: A.name, qty: r.x1 }, { pid: B.id, name: B.name, qty: r.x2 }],
              hpp: r.x1 * A.hpp + r.x2 * B.hpp,
              revenue: r.x1 * A.price + r.x2 * B.price,
            }
          : {
              week: w,
              day,
              group,
              items: [{ pid: C.id, name: C.name, qty: k.x3 }],
              hpp: k.x3 * C.hpp,
              revenue: k.x3 * C.price,
            }
      );
    }
  }

  return {
    status: "Optimal",
    modal: M,
    split: {
      rotiPct: best.pct,
      roti: best.mRoti,
      kering: best.mKering,
      perCycleRoti: best.mRoti / CYCLES_PER_MONTH,
      perCycleKering: best.mKering / CYCLES_PER_MONTH,
    },
    cycle: { roti: r, kering: k },
    monthly,
    usage,
    shopping,
    belanja,
    bahanTerpakai,
    overhead: monthly.hpp - bahanTerpakai,
    sisaModal: M - monthly.hpp,
    roi: monthly.hpp > 0 ? monthly.profit / monthly.hpp : 0,
    margin: monthly.revenue > 0 ? monthly.profit / monthly.revenue : 0,
    belanjaMelebihiModal: belanja > M,
    utilRoti,
    utilKering,
    bottleneck,
    days,
    perProduct: products.map((p, i) => ({
      id: p.id,
      name: p.name,
      perCycle: i === 0 ? r.x1 : i === 1 ? r.x2 : k.x3,
      monthly: xs[i],
      revenue: xs[i] * p.price,
      profit: xs[i] * marginOf(p),
      hpp: xs[i] * p.hpp,
      days: i < 2 ? "Senin & Kamis" : "Selasa & Jumat",
    })),
  };
}

/**
 * Analisis sensitivitas perubahan modal bulanan terhadap omzet, laba, dan ROI.
 */
export function analisisSkenarioModal(
  params = DEFAULT_PARAMS,
  products = DEFAULT_PRODUCTS,
  materials = DEFAULT_MATERIALS,
  factors = [0.5, 0.75, 1, 1.25, 1.5, 2]
) {
  return factors.map((factor) => {
    const modal = Math.round(((params.modalBulanan || 0) * factor) / 100000) * 100000;
    const res = hitungRencanaBulanan({ ...params, modalBulanan: modal }, products, materials);
    return {
      factor,
      modal,
      status: res.status,
      units: res.monthly.units,
      revenue: res.monthly.revenue,
      profit: res.monthly.profit,
      roi: res.roi || 0,
      belanja: res.belanja || 0,
      bottleneck: res.bottleneck ? res.bottleneck.name : "-",
    };
  });
}

// ============================================================================
// Eksekusi langsung via Node CLI: node src/lib/optimasi-lp.js
// ============================================================================
const isCli = typeof process !== "undefined" && process.argv && process.argv[1] && process.argv[1].endsWith("optimasi-lp.js");
if (isCli) {
  const rp = (v) => "Rp " + Math.round(v).toLocaleString("id-ID");
  const harian = solveProduksiHarian(DEFAULT_PARAMS, DEFAULT_MATERIALS, DEFAULT_PRODUCTS);
  const bulanan = hitungRencanaBulanan(DEFAULT_PARAMS, DEFAULT_PRODUCTS, DEFAULT_MATERIALS);
  const cek = verifikasiKendalaLP(harian.x, DEFAULT_PARAMS, DEFAULT_MATERIALS, DEFAULT_PRODUCTS);

  console.log("=== 1. OPTIMASI HARIAN (MILP SADAR STOK GUDANG) ===");
  console.log(`Status       : ${harian.status} (Kendala terpenuhi: ${cek.feasible})`);
  console.log(`Produksi     : Roti Manis=${harian.x1}, Roti Tawar=${harian.x2}, Kue Kering=${harian.x3}`);
  console.log(`Omzet        : ${rp(harian.revenue)} | Modal Terpakai: ${rp(harian.used.modal)} | Laba Maks: ${rp(harian.profit)}`);
  console.log(`Bottleneck   : ${harian.bottleneck} (${harian.bottleneckPct}%)`);

  console.log("\n=== 2. RENCANA BULANAN (8 SIKLUS ROTI + 8 SIKLUS KERING) ===");
  console.log(`Status       : ${bulanan.status}`);
  console.log(`Alokasi Modal: Roti ${bulanan.split.rotiPct}% (${rp(bulanan.split.roti)}) | Kering ${100 - bulanan.split.rotiPct}% (${rp(bulanan.split.kering)})`);
  console.log(`Output Bulan : Manis=${bulanan.monthly.x1}, Tawar=${bulanan.monthly.x2}, Kering=${bulanan.monthly.x3} (Total ${bulanan.monthly.units} unit)`);
  console.log(`Proyeksi     : Omzet ${rp(bulanan.monthly.revenue)} | HPP ${rp(bulanan.monthly.hpp)} | Laba Maks ${rp(bulanan.monthly.profit)}`);
  console.log(`Belanja Bahan: ${rp(bulanan.belanja)} | Sisa Kas Modal: ${rp(bulanan.sisaModal)} | ROI: ${Math.round(bulanan.roi * 100)}%`);
}
