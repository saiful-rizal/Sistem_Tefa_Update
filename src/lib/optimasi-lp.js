import staticData from "../data/tefa-data.json" with { type: "json" };
import { summarize } from "./pos.js";
import { overview, shelfOf } from "./stokjadi.js";

export const WEEKS = 4;
export const DAYS_ROTI = ["Senin", "Kamis"];
export const DAYS_KERING = ["Selasa", "Jumat"];
export const CYCLES_PER_MONTH = WEEKS * 2;
export const CYCLES = CYCLES_PER_MONTH;

export const PRODUCTS_DEFAULT = staticData.products;
export const MATERIALS_DEFAULT = staticData.materials;
export const DEFAULTS = staticData.defaults;
export const DEFAULT_PARAMS = DEFAULTS;
export const DEFAULT_PRODUCTS = PRODUCTS_DEFAULT;
export const DEFAULT_MATERIALS = MATERIALS_DEFAULT;
export const LABA_KEMARIN = staticData.labaKemarin;
export const DAILY = staticData.daily;
export const WEEKLY = staticData.weekly;
export const ORDERS = staticData.orders;
export const STOCK_LOGS_DEFAULT = staticData.stockLogs || [];
export const PRODUCTION_PROCESS = staticData.productionProcess || [];
export const CAPACITY_RULES = staticData.capacityRules || {};
export const PAYMENT_METHODS = staticData.paymentMethods || [];
export const RECORDING_METHODS = staticData.recordingMethods || [];
export const COST_CATEGORIES = staticData.costCategories || [];
export const MATERIAL_MIX_RATIO = staticData.materialMixRatio || {};

const floorDiv = (avail, perUnit) => (perUnit > 0 ? Math.floor(avail / perUnit + 1e-9) : Infinity);
const marginOf = (p) => (p.margin != null ? p.margin : (p.price || 0) - (p.hpp || 0));

export function hitungBiayaResepPerUnit(product, materials = DEFAULT_MATERIALS) {
  const bom = product?.bom || {};
  return materials.reduce((sum, m) => sum + (bom[m.id] || 0) * (m.price || 0), 0);
}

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


  let bestProfit = -1;
  let bestX = null;
  let nodes = 0;
  let nodeLimitReached = false;
  const MAX_NODES = 120000;
  const currentX = new Array(n).fill(0);
  const searchOrder = products.map((_, index) => index).sort((a, b) => margins[b] - margins[a]);

  const upperBound = (startIdx, curProfit, remModal, remOven, remMixer, remSdm, remStocks) => {
    let ub = curProfit;
    for (let position = startIdx; position < n; position++) {
      const i = searchOrder[position];
      if (margins[i] <= 0) continue;
      const hi = maxPossible(i, remModal, remOven, remMixer, remSdm, remStocks);
      ub += hi * margins[i];
    }
    return ub;
  };

  const dfs = (idx, curProfit, remModal, remOven, remMixer, remSdm, remStocks) => {
    if (nodes >= MAX_NODES) {
      nodeLimitReached = true;
      return;
    }
    nodes++;
    if (idx === n) {
      if (curProfit > bestProfit) {
        bestProfit = curProfit;
        bestX = [...currentX];
      }
      return;
    }

    if (upperBound(idx, curProfit, remModal, remOven, remMixer, remSdm, remStocks) <= bestProfit) return;

    const productIndex = searchOrder[idx];
    const p = products[productIndex];
    const lo = dmins[productIndex];
    const hi = maxPossible(productIndex, remModal, remOven, remMixer, remSdm, remStocks);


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

      currentX[productIndex] = v;
      dfs(idx + 1, curProfit + v * margins[productIndex], nm, no, nx, ns, nextStocks);
      if (nodeLimitReached) break;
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
    status: nodeLimitReached ? "Feasible" : "Optimal",
    reason: nodeLimitReached ? "Batas pencarian solver tercapai; solusi layak ditemukan tetapi belum terbukti optimal." : undefined,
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

export function hitungRencanaBulanan(
  params = DEFAULT_PARAMS,
  products = DEFAULT_PRODUCTS,
  materials = DEFAULT_MATERIALS
) {
  const M = Math.max(0, Number(params.modalBulanan) || 0);
  const caps = {
    oven: (Number(params.ovenJam) || 0) * 60,
    mixer: (Number(params.mixerJam) || 0) * 60,
    sdm: (Number(params.sdmJam) || 0) * 60,
  };
  const dmins = products.map((product, index) =>
    Math.max(Number(product.dmin) || 0, index === 0 ? Number(params.orderMin) || 0 : 0)
  );
  const dmaxs = products.map((product) =>
    product.dmax != null && Number.isFinite(Number(product.dmax))
      ? Math.max(0, Math.floor(Number(product.dmax)))
      : Infinity
  );
  const margins = products.map(marginOf);
  const groupOf = (index) => (index < 2 ? "roti" : "kering");
  const constraints = [
    { name: "Modal", limit: M, coefficients: products.map((product) => (Number(product.hpp) || 0) * CYCLES_PER_MONTH) },
    ...["oven", "mixer", "sdm"].map((resource) => ({
      name: `${resource}:roti`,
      limit: caps[resource],
      coefficients: products.map((product, index) =>
        groupOf(index) === "roti" ? Number(product[resource]) || 0 : 0
      ),
    })),
    ...["oven", "mixer", "sdm"].map((resource) => ({
      name: `${resource}:kering`,
      limit: caps[resource],
      coefficients: products.map((product, index) =>
        groupOf(index) === "kering" ? Number(product[resource]) || 0 : 0
      ),
    })),
    ...materials.map((material) => ({
      name: `stok:${material.id}`,
      limit: Math.max(0, Number(material.stock) || 0),
      coefficients: products.map(
        (product) => (Number(product.bom && product.bom[material.id]) || 0) * CYCLES_PER_MONTH
      ),
    })),
  ];

  const infeasible = (reason) => ({
    status: "Infeasible",
    reason,
    modal: M,
    monthly: Object.assign(
      { units: 0, revenue: 0, hpp: 0, profit: 0 },
      ...products.map((_, index) => ({ [`x${index + 1}`]: 0 }))
    ),
    shopping: [],
    days: [],
    usage: {},
  });

  if (!products.length) return infeasible("Belum ada produk yang dapat dioptimalkan.");
  const invalidMinimum = products.find((_, index) => dmins[index] > dmaxs[index]);
  if (invalidMinimum) {
    return infeasible(`Pesanan minimum ${invalidMinimum.name} melebihi batas permintaan maksimum.`);
  }

  const remaining = constraints.map((constraint) => {
    const minUsed = dmins.reduce(
      (sum, quantity, index) => sum + quantity * constraint.coefficients[index],
      0
    );
    return constraint.limit - minUsed;
  });
  const violatedMin = constraints.find((constraint, index) => remaining[index] < -1e-8);
  if (violatedMin) {
    const reason = violatedMin.name.startsWith("stok:")
      ? `Stok ${materials.find((material) => violatedMin.name === `stok:${material.id}`)?.name || "bahan baku"} tidak cukup untuk memenuhi pesanan minimum.`
      : violatedMin.name === "Modal"
        ? "Modal bulanan belum cukup untuk memenuhi pesanan minimum."
        : "Kapasitas mesin atau SDM belum cukup untuk memenuhi pesanan minimum.";
    return infeasible(reason);
  }

  const order = products.map((_, index) => index).sort((a, b) => margins[b] - margins[a]);
  const quantity = [...dmins];
  const maxNodes = 500000;
  let nodes = 0;
  let stoppedAtLimit = false;
  let bestProfit = dmins.reduce((sum, value, index) => sum + value * margins[index], 0);
  let bestQuantities = [...dmins];

  const maxAdditional = (index) => {
    let high = dmaxs[index] - dmins[index];
    for (let c = 0; c < constraints.length; c++) {
      const coefficient = constraints[c].coefficients[index];
      if (coefficient > 0) high = Math.min(high, Math.floor((remaining[c] + 1e-9) / coefficient));
    }
    return Math.max(0, Number.isFinite(high) ? high : 0);
  };

  const upperBound = (depth, profit) => {
    let bound = profit;
    for (let position = depth; position < order.length; position++) {
      const index = order[position];
      if (margins[index] > 0) bound += maxAdditional(index) * margins[index];
    }
    return bound;
  };

  const search = (depth, profit) => {
    if (nodes >= maxNodes) {
      stoppedAtLimit = true;
      return;
    }
    nodes++;
    if (depth === order.length) {
      if (profit > bestProfit) {
        bestProfit = profit;
        bestQuantities = [...quantity];
      }
      return;
    }
    if (upperBound(depth, profit) <= bestProfit + 1e-9) return;

    const index = order[depth];
    const high = margins[index] > 0 ? maxAdditional(index) : 0;
    for (let additional = high; additional >= 0; additional--) {
      quantity[index] = dmins[index] + additional;
      for (let c = 0; c < constraints.length; c++) {
        remaining[c] -= additional * constraints[c].coefficients[index];
      }
      search(depth + 1, profit + additional * margins[index]);
      for (let c = 0; c < constraints.length; c++) {
        remaining[c] += additional * constraints[c].coefficients[index];
      }
      if (stoppedAtLimit) break;
    }
    quantity[index] = dmins[index];
  };
  search(0, bestProfit);

  const xs = bestQuantities.map((quantity) => quantity * CYCLES_PER_MONTH);
  const monthly = Object.assign(
    { units: xs.reduce((sum, value) => sum + value, 0) },
    ...xs.map((value, index) => ({ [`x${index + 1}`]: value }))
  );
  monthly.units = xs.reduce((s, x) => s + x, 0);
  monthly.revenue = xs.reduce((s, x, i) => s + x * products[i].price, 0);
  monthly.hpp = xs.reduce((s, x, i) => s + x * products[i].hpp, 0);
  monthly.profit = bestProfit * CYCLES_PER_MONTH;


  const usage = {};
  for (const m of materials) {
    usage[m.id] = xs.reduce((s, x, i) => s + x * ((products[i].bom || {})[m.id] || 0), 0);
  }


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


  const util = (used, cap) => (cap > 0 ? used / cap : 0);
  const rotiIndices = products.map((_, index) => index).filter((index) => groupOf(index) === "roti");
  const keringIndices = products.map((_, index) => index).filter((index) => groupOf(index) === "kering");
  const usedByGroup = (indices) => Object.fromEntries(
    ["oven", "mixer", "sdm", "hpp"].map((resource) => [
      resource,
      indices.reduce((sum, index) => sum + bestQuantities[index] * (Number(products[index][resource]) || 0), 0),
    ])
  );
  const rotiUsed = usedByGroup(rotiIndices);
  const kerUsed = usedByGroup(keringIndices);
  const utilRoti = {
    Oven: util(rotiUsed.oven, caps.oven),
    Mixer: util(rotiUsed.mixer, caps.mixer),
    SDM: util(rotiUsed.sdm, caps.sdm),
    Modal: util(rotiUsed.hpp, M / CYCLES_PER_MONTH),
  };
  const utilKering = {
    Oven: util(kerUsed.oven, caps.oven),
    Mixer: util(kerUsed.mixer, caps.mixer),
    SDM: util(kerUsed.sdm, caps.sdm),
    Modal: util(kerUsed.hpp, M / CYCLES_PER_MONTH),
  };
  const topRoti = Object.entries(utilRoti).sort((a, b) => b[1] - a[1])[0];
  const topKering = Object.entries(utilKering).sort((a, b) => b[1] - a[1])[0];
  const atDemand = products.some((product, index) => Number.isFinite(dmaxs[index]) && bestQuantities[index] >= dmaxs[index]);
  const bottleneck =
    atDemand && topRoti[1] < 0.95 && topKering[1] < 0.95
      ? { name: "Permintaan pasar (Dmax)", pct: 100 }
      : topRoti[1] >= topKering[1]
        ? { name: `${topRoti[0]} (siklus roti)`, pct: Math.round(topRoti[1] * 100) }
        : { name: `${topKering[0]} (siklus kering)`, pct: Math.round(topKering[1] * 100) };


  const days = [];
  for (let w = 1; w <= WEEKS; w++) {
    for (const [day, group] of [["Senin", "roti"], ["Selasa", "kering"], ["Kamis", "roti"], ["Jumat", "kering"]]) {
      const indices = group === "roti" ? rotiIndices : keringIndices;
      const items = indices.map((index) => ({
        pid: products[index].id,
        name: products[index].name,
        qty: bestQuantities[index],
      }));
      days.push({
        week: w,
        day,
        group,
        items,
        hpp: indices.reduce((sum, index) => sum + bestQuantities[index] * products[index].hpp, 0),
        revenue: indices.reduce((sum, index) => sum + bestQuantities[index] * products[index].price, 0),
      });
    }
  }

  return {
    status: stoppedAtLimit ? "Feasible" : "Optimal",
    reason: stoppedAtLimit ? "Batas pencarian solver tercapai; solusi layak ditemukan tetapi belum terbukti optimal." : undefined,
    modal: M,
    split: {
      rotiPct: monthly.hpp > 0 ? Math.round((rotiUsed.hpp / monthly.hpp) * 100) : 0,
      roti: rotiUsed.hpp * CYCLES_PER_MONTH,
      kering: kerUsed.hpp * CYCLES_PER_MONTH,
      perCycleRoti: rotiUsed.hpp,
      perCycleKering: kerUsed.hpp,
    },
    cycle: {
      roti: { x1: bestQuantities[0] || 0, x2: bestQuantities[1] || 0 },
      kering: {
        x3: bestQuantities[2] || 0,
        ...Object.fromEntries(bestQuantities.slice(2).map((value, index) => [`x${index + 3}`, value])),
      },
    },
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
      perCycle: bestQuantities[i],
      monthly: xs[i],
      revenue: xs[i] * p.price,
      profit: xs[i] * marginOf(p),
      hpp: xs[i] * p.hpp,
      days: i < 2 ? "Senin & Kamis" : "Selasa & Jumat",
    })),
  };
}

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

export const solveMILP = (params, materials = MATERIALS_DEFAULT, products = PRODUCTS_DEFAULT) =>
  solveProduksiHarian(params, materials, products);
export const planMonthly = (params, products = PRODUCTS_DEFAULT, materials = MATERIALS_DEFAULT) =>
  hitungRencanaBulanan(params, products, materials);
export const scenarios = analisisSkenarioModal;
export const predictCoverage = prediksiKetahananStok;
export const maxByStock = batasStokProduk;

export function calculateSystem({
  params = DEFAULT_PARAMS,
  products = PRODUCTS_DEFAULT,
  materials = MATERIALS_DEFAULT,
  batches = [],
  sales = [],
  approved = null,
  transactions = [],
  now = new Date(),
} = {}) {
  const res = solveMILP(params, materials, products);
  const stokJadi = overview({ products, batches, sales, approved, now });
  const demandCaps = Object.fromEntries(products.map((product) => {
    const stockInfo = stokJadi[product.id];
    if (!stockInfo || !stockInfo.avg.real) return [product.id, null];
    const maxDemand = Number.isFinite(Number(product.dmax)) ? Number(product.dmax) : Infinity;
    const cap = Math.max(1, Math.min(
      maxDemand,
      Math.ceil(stockInfo.avg.value * Math.min(3.5, shelfOf(product)))
    ));
    return [product.id, { name: product.name, real: true, cap }];
  }));
  const planProducts = params.useDemand
    ? products.map((product) => demandCaps[product.id]
      ? { ...product, dmax: demandCaps[product.id].cap }
      : product)
    : products;
  const plan = planMonthly(params, planProducts, materials);
  const coverage = res.coverage || predictCoverage(materials, res.usage || {}, res.remain || {});
  const lowStockCount = materials.filter((material) => {
    const status = coverage[material.id] && coverage[material.id].status;
    return status === "Kritis" || status === "Habis";
  }).length;
  const stockValue = materials.reduce((sum, material) =>
    sum + (material.stock || 0) * (material.price || 0), 0);

  return {
    res,
    stokJadi,
    demandCaps,
    plan,
    coverage,
    lowStockCount,
    stockValue,
    posSummary: summarize(transactions),
  };
}

export function stockStatusClass(status) {
  if (status === "Aman") return "done";
  if (status === "Waspada") return "process";
  return "wait";
}

export function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function saveLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {

  }
}

export function dayNameID(date = new Date()) {
  return ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"][date.getDay()];
}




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
