import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import { rp } from "../lib/format.js";

const statusOf = (c) =>
  c.expiredQty > 0
    ? ["err", "Ada kedaluwarsa"]
    : c.soon > 0
      ? ["warn", "Segera jual"]
      : c.fresh > 0
        ? ["ok", "Siap jual"]
        : ["warn", "Stok kosong"];

export default function StokJadiModule({ stokJadi, products, sales, waste, onSale, onDiscard, canFinance, roleId, go }) {
  const isKasir = roleId === "kasir";
  const [saleQty, setSaleQty] = useState({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmSale, setConfirmSale] = useState(null);
  const list = products.map((p) => stokJadi[p.id]);
  const expiredTotal = list.reduce((s, c) => s + c.expiredQty, 0);
  const totalFresh = list.reduce((s, c) => s + c.fresh, 0);
  const all = list.flatMap((c) => c.items.map((i) => ({ ...i, product: c.product })));
  const submitSale = (e, productId) => {
    e.preventDefault();
    const qty = Number(saleQty[productId]);
    if (!(qty > 0)) return;
    const p = products.find((x) => x.id === productId);
    setConfirmSale({ productId, name: p ? p.name : productId, qty });
  };
  const doSale = () => {
    if (!confirmSale) return;
    const { productId, qty } = confirmSale;
    setConfirmSale(null);
    if (onSale({ productId, qty }) !== false) {
      setSaleQty((current) => ({ ...current, [productId]: "" }));
    }
  };
  const wasteMonth = waste.filter((w) => w.date.slice(0, 7) === new Date().toISOString().slice(0, 7));
  const todaySales = sales.filter((s) => s.date === new Date().toISOString().slice(0, 10));
  const todaySold = todaySales.reduce((s, x) => s + x.qty, 0);

  // ---------- Kasir view: ringkas, fokus penjualan & masa simpan ----------
  if (isKasir) {
    return (
      <>
        <div className="module-grid three">
          <div className="card metric-card">
            <div className="metric-label">Total roti siap jual</div>
            <div className="metric-value">{totalFresh}<small> pcs</small></div>
            <div className="metric-note">Tersedia di etalase saat ini</div>
          </div>
          <div className="card metric-card">
            <div className="metric-label">Terjual hari ini</div>
            <div className="metric-value">{todaySold}<small> pcs</small></div>
            <div className="metric-note">Dari transaksi Kasir POS</div>
          </div>
          <div className="card metric-card">
            <div className="metric-label">Roti kedaluwarsa</div>
            <div className="metric-value" style={{ color: expiredTotal ? "var(--red)" : "var(--green-text)" }}>{expiredTotal}<small> pcs</small></div>
            <div className="metric-note">{expiredTotal ? "Segera pisahkan & catat dibuang" : "Tidak ada yang kedaluwarsa"}</div>
          </div>
        </div>

        <div className="pcard-grid">
          {list.map((c) => {
            const [cls, text] = statusOf(c);
            return (
              <div className="card pcard" key={c.product.id}>
                <div className="pcard-top"><b>{c.product.name}</b><span className={"chip-status " + cls}><span className="dot"></span>{text}</span></div>
                <div className="pcard-num">{c.fresh}<small> pcs siap jual</small></div>
                <div className="pcard-meta">Tahan {c.shelf} hari{c.soon > 0 ? ` • ${c.soon} pcs segera dijual` : ""}{c.expiredQty > 0 ? ` • ${c.expiredQty} pcs kedaluwarsa` : ""}</div>
                <div className="pcard-meta">Rata-rata laku: <b>{c.avg.value != null ? Math.round(c.avg.value) : "-"} pcs/hari</b></div>
                <button className="primary-btn" type="button" style={{ width: "100%", justifyContent: "center", marginTop: 12 }} onClick={() => go("Kasir POS")}>
                  <Icon name="wallet" size={14} /> Jual lewat Kasir POS
                </button>
              </div>
            );
          })}
        </div>

        <div className="module-grid two">
          <div className="card">
            <div className="module-card-title"><div><h3>Roti Kedaluwarsa</h3><p>Roti yang sudah lewat masa simpan tidak boleh dijual ke pelanggan.</p></div></div>
            <div className="pcard-num" style={{ color: expiredTotal ? "var(--red)" : "var(--green-text)" }}>{expiredTotal}<small> pcs</small></div>
            <button type="button" className="primary-btn" disabled={!expiredTotal} onClick={() => setConfirmDiscard(true)} style={{ marginTop: 12, width: "100%", justifyContent: "center" }}>
              <Icon name="trash" size={14} /> Catat Sudah Dibuang
            </button>
            <div className="formula">Terbuang bulan ini: <b>{wasteMonth.reduce((s, w) => s + w.qty, 0)} pcs</b></div>
          </div>

          <div className="card">
            <div className="module-card-title"><div><h3>Riwayat Penjualan Terbaru</h3><p>10 catatan penjualan terakhir.</p></div></div>
            <div className="data-table-wrap"><table className="data-table" style={{ minWidth: 0 }}>
              <thead><tr><th>Tanggal</th><th>Produk</th><th>Terjual</th><th>Kasir</th></tr></thead>
              <tbody>{sales.length === 0 && <tr><td colSpan={4} className="empty-cell">Belum ada penjualan.</td></tr>}
                {sales.slice(0, 10).map((s) => (<tr key={s.id}><td>{s.date}</td><td>{(products.find((p) => p.id === s.productId) || {}).name}</td><td><b>{s.qty} pcs</b></td><td>{s.by}</td></tr>))}
              </tbody>
            </table></div>
          </div>
        </div>
      </>
    );
  }

  // ---------- View Admin Utama & Admin Produksi ----------
  return (
    <>
      <div className="guide">
        <b>Panduan cepat:</b> Halaman ini menampilkan sisa roti jadi yang siap jual, roti yang hampir kedaluwarsa, serta saran jumlah produksi berikutnya agar roti tidak terbuang.
      </div>

      <div className="pcard-grid">
        {list.map((c) => {
          const [cls, text] = statusOf(c);
          const rec = c.rec;
          return (
            <div className="card pcard" key={c.product.id}>
              <div className="pcard-top"><b>{c.product.name}</b><span className={"chip-status " + cls}><span className="dot"></span>{text}</span></div>
              <div className="pcard-num">{c.fresh}<small> pcs siap jual</small></div>
              <div className="pcard-meta">Tahan {c.shelf} hari{c.soon > 0 ? ` • ${c.soon} pcs harus segera dijual` : ""}{c.expiredQty > 0 ? ` • ${c.expiredQty} pcs kedaluwarsa` : ""}</div>
              <div className="pcard-meta">Rata-rata terjual: <b>{c.avg.value != null ? Math.round(c.avg.value) : "-"} pcs/hari</b>{c.avg.value != null && !c.avg.real ? " (perkiraan awal)" : ""}</div>
              <form className="gudang-form inline-sale-form" onSubmit={(e) => submitSale(e, c.product.id)}>
                <div><label>Catat terjual manual (pcs)</label><input type="number" min="1" max={c.fresh} value={saleQty[c.product.id] || ""} onChange={(e) => setSaleQty((current) => ({ ...current, [c.product.id]: e.target.value }))} required disabled={c.fresh <= 0} placeholder="Jumlah pcs" /></div>
                <button className="primary-btn" type="submit" style={{ width: "100%", justifyContent: "center" }} disabled={c.fresh <= 0}><Icon name="check" size={14} /> Catat Terjual</button>
              </form>
              {rec ? (
                <div className="pcard-rec">
                  Saran produksi {c.cycle.isToday ? "hari ini" : c.cycle.nextDay}: <b>{rec.rekom} pcs</b>
                  <small>{rec.rekom === 0 ? "Stok masih cukup, tidak perlu produksi." : `Kebutuhan ${rec.target} pcs untuk ${rec.sellDays} hari, sisa layak ${c.stockAt} pcs.`}</small>
                </div>
              ) : (
                <small style={{ color: "var(--muted)", marginTop: 8 }}>Catat penjualan beberapa hari agar saran produksi muncul.</small>
              )}
            </div>
          );
        })}
      </div>

      <div className="module-grid two">
        <div className="card">
          <div className="module-card-title"><div><h3>Roti Kedaluwarsa</h3><p>Roti yang lewat masa simpan tidak boleh dijual.</p></div></div>
          <div className="pcard-num" style={{ color: expiredTotal ? "var(--red)" : "var(--green-text)" }}>{expiredTotal}<small> pcs</small></div>
          <button type="button" className="primary-btn" disabled={!expiredTotal} onClick={() => setConfirmDiscard(true)} style={{ marginTop: 12 }}>
            <Icon name="trash" size={14} /> Catat Sudah Dibuang
          </button>
          <div className="formula">Terbuang bulan ini: <b>{wasteMonth.reduce((s, w) => s + w.qty, 0)} pcs</b>{canFinance ? ` • kerugian ${rp(wasteMonth.reduce((s, w) => s + w.qty * ((products.find((p) => p.id === w.productId) || {}).hpp || 0), 0))}` : ""}</div>
        </div>

        <div className="card">
          <div className="module-card-title"><div><h3>Ringkasan Penjualan Hari Ini</h3><p>Total roti terjual hari ini dari Kasir POS maupun input manual.</p></div></div>
          <div className="pcard-num" style={{ color: "var(--green-text)" }}>{todaySold}<small> pcs</small></div>
          <div className="formula">{todaySales.length} catatan penjualan hari ini. {roleId === "utama" ? "Buka Riwayat Penjualan untuk melihat omzet lengkap." : "Data otomatis berkurang saat Kasir melayani pembeli."}</div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Rincian Stok per Batch</h3><p>Setiap hasil produksi memiliki tanggal produksi dan batas jual masing-masing.</p></div></div>
        <div className="data-table-wrap"><table className="data-table">
          <thead><tr><th>Produk</th><th>Tanggal Produksi</th><th>Sisa</th><th>Umur</th><th>Batas Jual</th><th>Status</th></tr></thead>
          <tbody>{all.length === 0 && <tr><td colSpan={6} className="empty-cell">Belum ada stok jadi. Stok bertambah otomatis setelah batch produksi selesai.</td></tr>}
            {all.map((b) => (<tr key={b.id}><td><b>{b.product.name}</b></td><td>{b.date}</td><td>{b.remaining} pcs</td><td>{b.age} hari</td><td>{b.expired ? "lewat" : b.left === 0 ? "hari ini" : `${b.left} hari lagi`}</td>
              <td><span className={"chip-status " + (b.expired ? "err" : b.left <= 1 ? "warn" : "ok")}><span className="dot"></span>{b.expired ? "Kedaluwarsa" : b.left <= 1 ? "Segera jual" : "Aman"}</span></td></tr>))}
          </tbody>
        </table></div>
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Riwayat Penjualan Terakhir</h3></div></div>
        <div className="data-table-wrap"><table className="data-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Tanggal</th><th>Produk</th><th>Terjual</th><th>Dicatat oleh</th></tr></thead>
          <tbody>{sales.length === 0 && <tr><td colSpan={4} className="empty-cell">Belum ada penjualan.</td></tr>}
            {sales.slice(0, 10).map((s) => (<tr key={s.id}><td>{s.date}</td><td>{(products.find((p) => p.id === s.productId) || {}).name}</td><td><b>{s.qty} pcs</b></td><td>{s.by}</td></tr>))}
          </tbody>
        </table></div>
      </div>

      {confirmSale && (
        <ConfirmModal
          title="Konfirmasi Catat Penjualan"
          message="Stok roti siap jual akan dikurangi sejumlah berikut."
          details={[
            ["Produk", confirmSale.name],
            ["Jumlah terjual", `${confirmSale.qty} pcs`],
          ]}
          confirmLabel="Ya, Catat Terjual"
          onConfirm={doSale}
          onCancel={() => setConfirmSale(null)}
        />
      )}

      {confirmDiscard && (
        <ConfirmModal
          title="Catat Roti Kedaluwarsa Sudah Dibuang?"
          message="Stok roti yang sudah lewat masa simpan akan dikosongkan dan dicatat ke riwayat pembuangan."
          details={[["Total kedaluwarsa", `${expiredTotal} pcs`]]}
          tone="danger"
          icon="trash"
          confirmLabel="Ya, Catat Dibuang"
          onConfirm={() => { setConfirmDiscard(false); onDiscard(); }}
          onCancel={() => setConfirmDiscard(false)}
        />
      )}
    </>
  );
}
