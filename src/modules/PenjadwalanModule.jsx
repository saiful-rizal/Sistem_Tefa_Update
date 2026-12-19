import React, { useMemo } from "react";

const SLOTS = [
  ["07.00-09.00", "Roti Manis", "Roti Manis", "Roti Tawar", "Roti Tawar", "Bagelan"],
  ["09.00-11.00", "Roti Tawar", "Bagelan", "Roti Manis", "Bagelan", "Roti Manis"],
  ["13.00-15.00", "Bagelan", "Roti Manis", "Roti Tawar", "Roti Manis", "Bagelan"],
];

const PRODUCT_COLORS = {
  "Roti Manis": "#157347",
  "Roti Tawar": "#1D4ED8",
  Bagelan: "#B45309",
};

function matchSlotName(productName = "") {
  const n = productName.toLowerCase();
  if (n.includes("manis")) return "Roti Manis";
  if (n.includes("tawar")) return "Roti Tawar";
  if (n.includes("bagelan") || n.includes("kering")) return "Bagelan";
  return productName;
}

export default function PenjadwalanModule({ products = [], sales = [], trx = [] }) {
  const share = useMemo(() => {
    const tally = { "Roti Manis": 0, "Roti Tawar": 0, Bagelan: 0 };
    const prodMap = Object.fromEntries(products.map((p) => [p.id, p.name]));

    let hasSales = false;
    (sales || []).forEach((s) => {
      const name = matchSlotName(prodMap[s.productId] || s.productName || "");
      const qty = Number(s.qty) || 0;
      if (qty > 0 && name in tally) {
        tally[name] += qty;
        hasSales = true;
      }
    });
    (trx || []).forEach((t) => {
      (t.items || []).forEach((it) => {
        const name = matchSlotName(it.name || prodMap[it.productId || it.pid] || "");
        const qty = Number(it.qty) || 0;
        if (qty > 0 && name in tally) {
          tally[name] += qty;
          hasSales = true;
        }
      });
    });

    if (!hasSales) {
      SLOTS.forEach((row) => {
        row.slice(1).forEach((name) => {
          tally[name] = (tally[name] || 0) + 1;
        });
      });
    }

    const total = Object.values(tally).reduce((a, b) => a + b, 0) || 1;
    const rows = Object.entries(tally)
      .map(([name, qty]) => ({
        name,
        qty,
        pct: Math.round((qty / total) * 100),
        color: PRODUCT_COLORS[name] || "#157347",
      }))
      .sort((a, b) => b.pct - a.pct || b.qty - a.qty);

    return {
      sourceLabel: hasSales ? "Berdasarkan penjualan tercatat" : "Berdasarkan porsi slot jadwal",
      unitLabel: hasSales ? "unit terjual" : "slot/minggu",
      byName: Object.fromEntries(rows.map((r) => [r.name, r])),
      rows,
    };
  }, [products, sales, trx]);

  const topName = share.rows[0]?.name;

  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Shift aktif</div><div className="metric-value">2</div><div className="metric-note">Pagi dan siang</div></div>
        <div className="card metric-card"><div className="metric-label">Beban oven</div><div className="metric-value">84%</div><div className="metric-note">Kapasitas tertinggi</div></div>
        <div className="card metric-card"><div className="metric-label">Beban SDM</div><div className="metric-value">71%</div><div className="metric-note">16 jam tersedia</div></div>
        <div className="card metric-card"><div className="metric-label">Deadline aman</div><div className="metric-value">5/5</div><div className="metric-note trend-up">Tidak ada keterlambatan</div></div>
      </div>

      <div className="card">
        <div className="module-card-title" style={{ marginBottom: 12 }}>
          <div>
            <h3>Persentase Produk Paling Laku</h3>
            <p>{share.sourceLabel} — digunakan sebagai prioritas slot produksi mingguan.</p>
          </div>
          {topName && (
            <span className="chip-status ok">
              <span className="dot"></span>Terlaris: {topName} ({share.byName[topName]?.pct}%)
            </span>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
          {share.rows.map((item) => {
            const r = 20;
            const circ = 2 * Math.PI * r;
            const dash = (item.pct / 100) * circ;
            const isTop = item.name === topName;
            return (
              <div
                key={item.name}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  border: isTop ? "1.5px solid var(--green)" : "1px solid var(--line)",
                  borderRadius: 12,
                  background: "#FAFCFB",
                }}
              >
                <svg width="48" height="48" viewBox="0 0 48 48" style={{ flexShrink: 0 }} role="img" aria-label={`${item.name} ${item.pct}%`}>
                  <circle cx="24" cy="24" r={r} fill="none" stroke="#E2E8F0" strokeWidth="5" />
                  {item.pct > 0 && (
                    <circle
                      cx="24"
                      cy="24"
                      r={r}
                      fill="none"
                      stroke={item.color}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={`${dash} ${circ}`}
                      transform="rotate(-90 24 24)"
                    />
                  )}
                  <text x="24" y="28" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#0F172A">
                    {item.pct}%
                  </text>
                </svg>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)", lineHeight: 1.25 }}>
                    {item.name}
                    {isTop && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: "var(--green-text)" }}>★ Terlaris</span>}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                    {item.qty.toLocaleString("id-ID")} {share.unitLabel}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div><h3>Jadwal produksi mingguan</h3><p>Urutan dibuat dari deadline pesanan dan efisiensi kapasitas mesin.</p></div>
          <span className="chip-status ok"><span className="dot"></span>Sinkron</span>
        </div>
        <div className="schedule-grid">
          <div className="schedule-cell head">Jam</div>
          {["Sen", "Sel", "Rab", "Kam", "Jum"].map((x) => (
            <div className="schedule-cell head" key={x}>{x}<small style={{ display: "block", fontWeight: 500, marginTop: 3 }}>18 Okt</small></div>
          ))}
          {SLOTS.map((r) => (
            <React.Fragment key={r[0]}>
              <div className="schedule-cell time">{r[0]}</div>
              {r.slice(1).map((x, j) => {
                const info = share.byName[x];
                return (
                  <div key={j} className={"schedule-cell schedule-block " + (x === "Roti Tawar" ? "blue" : x === "Bagelan" ? "amber" : "")}>
                    {x}
                    <small style={{ display: "block", fontWeight: 500, marginTop: 5 }}>
                      Rutin{info ? ` • ${info.pct}%${x === topName ? " (Terlaris)" : ""}` : ""}
                    </small>
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
    </>
  );
}
