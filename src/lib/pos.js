import { MATERIAL_MIX_RATIO, CAPACITY_RULES } from "./roles.js";

export const PAY_METHODS = [
  { id: "Tunai", label: "Tunai", hint: "Terima uang, hitung kembalian otomatis" },
  { id: "QRIS", label: "QRIS", hint: "Pelanggan scan kode, lalu konfirmasi" },
  { id: "Transfer", label: "Transfer", hint: "Pelanggan transfer bank, isi nomor referensi" },
];

export const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const dayName = (d = new Date()) => DAY_NAMES[d.getDay()];
export const pad2 = (n) => String(n).padStart(2, "0");
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const hhmm = (iso) => { const d = new Date(iso); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

export function capacityOf(params) {
  const R = CAPACITY_RULES;
  const mode = params && params.kapasitasMode === "penuh" ? "penuh" : "rutin";
  if (mode === "penuh") return { mode, min: 1, max: R.fullKg, label: `Penuh ${R.fullKg} kg` };
  return { mode, min: R.routineKgMin, max: R.routineKgMax, label: `Rutin ${R.routineKgMin}–${R.routineKgMax} kg` };
}

export function productionDaysOfMonth(date = new Date()) {
  const y = date.getFullYear(), m = date.getMonth();
  const out = [];
  for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
    const dt = new Date(y, m, d);
    if (CAPACITY_RULES.routineDays.includes(dayName(dt))) out.push(dt);
  }
  return out;
}

export const COST_SPLIT = [
  { key: "utama", label: "Bahan utama", pct: MATERIAL_MIX_RATIO.utama ?? 60, note: "Tepung, air, ragi, garam" },
  { key: "penunjang", label: "Bahan penunjang", pct: MATERIAL_MIX_RATIO.penunjang ?? 20, note: "Margarin, gula, telur, improver" },
  { key: "isian", label: "Isian", pct: MATERIAL_MIX_RATIO.isian ?? 10, note: "Coklat, meses, kacang, susu" },
  { key: "overhead", label: "Overhead", pct: MATERIAL_MIX_RATIO.lain ?? 10, note: "Listrik, gas, gaji, kemasan" },
];

export function summarize(trx) {
  const out = { count: 0, total: 0, items: 0, byMethod: { Tunai: 0, QRIS: 0, Transfer: 0 }, byMethodCount: { Tunai: 0, QRIS: 0, Transfer: 0 }, byProduct: {} };
  (trx || []).forEach((t) => {
    if (!t) return;
    const total = Number(t.total) || 0;
    const method = t.method || "Tunai";
    out.count += 1;
    out.total += total;
    out.byMethod[method] = (out.byMethod[method] || 0) + total;
    out.byMethodCount[method] = (out.byMethodCount[method] || 0) + 1;
    (t.items || []).forEach((i) => {
      if (!i) return;
      const qty = Number(i.qty) || 0;
      const price = Number(i.price) || 0;
      out.items += qty;
      const b = out.byProduct[i.productId] || { name: i.name, qty: 0, total: 0 };
      b.qty += qty; b.total += qty * price;
      out.byProduct[i.productId] = b;
    });
  });
  return out;
}
