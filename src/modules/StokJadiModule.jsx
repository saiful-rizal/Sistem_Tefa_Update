import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import StepModal from "../components/StepModal.jsx";
import TableToolbar from "../components/TableToolbar.jsx";
import TablePagination, { usePagination, PaginatedTable } from "../components/TablePagination.jsx";
import { rp } from "../lib/format.js";
import { localYmd } from "../lib/stokjadi.js";

const statusOf = (c) =>
  c.expiredQty > 0
    ? ["err", "Ada kedaluwarsa"]
    : c.soon > 0
      ? ["warn", "Segera jual"]
      : c.fresh > 0
        ? ["ok", "Siap jual"]
        : ["warn", "Stok kosong"];

export default function StokJadiModule({ stokJadi, products, sales, waste, onSale, onDiscard, canFinance, roleId, go, inputSignal = 0 }) {
  const isKasir = roleId === "kasir";
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [saleProdId, setSaleProdId] = useState(products[0] ? products[0].id : "");
  const [saleQty, setSaleQty] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const [batchSearch, setBatchSearch] = useState("");
  const [batchStatus, setBatchStatus] = useState("all");
  const [batchDateFrom, setBatchDateFrom] = useState("");
  const [batchDateTo, setBatchDateTo] = useState("");
  const [salesSearch, setSalesSearch] = useState("");
  const [salesProdFilter, setSalesProdFilter] = useState("all");
  const [salesDateFrom, setSalesDateFrom] = useState("");
  const [salesDateTo, setSalesDateTo] = useState("");
  const lastSignal = useRef(0);

  const list = products.map((p) => stokJadi[p.id]);
  const expiredTotal = list.reduce((s, c) => s + c.expiredQty, 0);
  const totalFresh = list.reduce((s, c) => s + c.fresh, 0);
  const all = list.flatMap((c) => c.items.map((i) => ({ ...i, product: c.product })));
  const filteredBatches = all.filter((b) => {
    const q = batchSearch.trim().toLowerCase();
    const matchQ = !q || `${b.product.name} ${b.date}`.toLowerCase().includes(q);
    const statusKey = b.expired ? "expired" : b.left <= 1 ? "soon" : "ok";
    const matchF = batchStatus === "all" || statusKey === batchStatus;
    const matchFrom = !batchDateFrom || b.date >= batchDateFrom;
    const matchTo = !batchDateTo || b.date <= batchDateTo;
    return matchQ && matchF && matchFrom && matchTo;
  });
  const batchPg = usePagination(filteredBatches, 100);
  const filteredSales = sales.filter((s) => {
    const q = salesSearch.trim().toLowerCase();
    const pName = (products.find((p) => p.id === s.productId) || {}).name || "";
    const matchF = salesProdFilter === "all" || s.productId === salesProdFilter;
    const matchFrom = !salesDateFrom || s.date >= salesDateFrom;
    const matchTo = !salesDateTo || s.date <= salesDateTo;
    const matchQ = !q || `${s.date} ${pName} ${s.by || ""}`.toLowerCase().includes(q);
    return matchF && matchFrom && matchTo && matchQ;
  });
  const salesPg = usePagination(filteredSales, 100);
  const today = localYmd();
  const wasteMonth = waste.filter((w) => (w.date || "").slice(0, 7) === today.slice(0, 7));
  const todaySales = sales.filter((s) => s.date === today);
  const todaySold = todaySales.reduce((s, x) => s + x.qty, 0);

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current && !isKasir && totalFresh > 0) {
      lastSignal.current = inputSignal;
      const fallbackProd = list.find((c) => c.fresh > 0)?.product.id || (products[0] ? products[0].id : "");
      setSaleProdId(fallbackProd);
      setSaleQty("");
      setSaleModalOpen(true);
    }
  }, [inputSignal, isKasir, totalFresh]);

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
            <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
              <thead><tr><th>Tanggal</th><th>Produk</th><th>Terjual</th><th>Kasir</th></tr></thead>
              <tbody>{sales.length === 0 && <tr><td colSpan={4} className="empty-cell">Belum ada penjualan.</td></tr>}
                {sales.slice(0, 10).map((s) => (<tr key={s.id}><td>{s.date}</td><td>{(products.find((p) => p.id === s.productId) || {}).name}</td><td><b>{s.qty} pcs</b></td><td>{s.by}</td></tr>))}
              </tbody>
            </table></PaginatedTable>
          </div>
        </div>
      </>
    );
  }

  const openSalePopup = (productId) => {
    const fallbackProd = list.find((c) => c.fresh > 0)?.product.id || (products[0] ? products[0].id : "");
    setSaleProdId(productId || fallbackProd);
    setSaleQty("");
    setSaleModalOpen(true);
  };

  const selectedCard = stokJadi[saleProdId];
  const selectedProd = products.find((p) => p.id === saleProdId);
  const availFresh = selectedCard ? selectedCard.fresh : 0;
  const qtyNum = Math.floor(Number(saleQty) || 0);
  const step1Valid = Boolean(selectedProd) && availFresh > 0;
  const step2Valid = qtyNum > 0 && qtyNum <= availFresh;

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}

      <div className="guide">
        <b>Panduan cepat:</b> Halaman ini menampilkan sisa roti jadi yang siap jual, roti yang hampir kedaluwarsa, serta saran jumlah produksi berikutnya agar roti tidak terbuang. Gunakan tombol <b>Catat Terjual</b> di pojok kanan atas untuk mencatat penjualan manual.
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
        <TableToolbar
          search={batchSearch}
          onSearch={(v) => { setBatchSearch(v); batchPg.resetPage(); }}
          placeholder="Cari nama produk atau tanggal produksi..."
          dateFrom={batchDateFrom}
          onDateFrom={(v) => { setBatchDateFrom(v); batchPg.resetPage(); }}
          dateTo={batchDateTo}
          onDateTo={(v) => { setBatchDateTo(v); batchPg.resetPage(); }}
          filter={batchStatus}
          onFilter={(v) => { setBatchStatus(v); batchPg.resetPage(); }}
          filterLabel="Status"
          filters={[
            { value: "all", label: "Semua" },
            { value: "ok", label: "Aman" },
            { value: "soon", label: "Segera jual" },
            { value: "expired", label: "Kedaluwarsa" },
          ]}
          total={all.length}
          shown={filteredBatches.length}
        />
        <PaginatedTable><table className="data-table">
          <thead><tr><th>Produk</th><th>Tanggal Produksi</th><th>Sisa</th><th>Umur</th><th>Batas Jual</th><th>Status</th></tr></thead>
          <tbody>{batchPg.paged.length === 0 && <tr><td colSpan={6} className="empty-cell">{all.length === 0 ? "Belum ada stok jadi. Stok bertambah otomatis setelah batch produksi selesai." : "Tidak ada batch yang cocok."}</td></tr>}
            {batchPg.paged.map((b) => (<tr key={b.id}><td><b>{b.product.name}</b></td><td>{b.date}</td><td>{b.remaining} pcs</td><td>{b.age} hari</td><td>{b.expired ? "lewat" : b.left === 0 ? "hari ini" : `${b.left} hari lagi`}</td>
              <td><span className={"chip-status " + (b.expired ? "err" : b.left <= 1 ? "warn" : "ok")}><span className="dot"></span>{b.expired ? "Kedaluwarsa" : b.left <= 1 ? "Segera jual" : "Aman"}</span></td></tr>))}
          </tbody>
        </table></PaginatedTable>
        <TablePagination
          page={batchPg.page}
          totalPages={batchPg.totalPages}
          total={batchPg.total}
          pageSize={batchPg.pageSize}
          onPageChange={batchPg.setPage}
          onPageSizeChange={batchPg.setPageSize}
        />
      </div>

      <div className="card">
        <div className="module-card-title"><div><h3>Riwayat Penjualan Terakhir</h3></div></div>
        <TableToolbar
          search={salesSearch}
          onSearch={(v) => { setSalesSearch(v); salesPg.resetPage(); }}
          placeholder="Cari tanggal, produk, atau petugas..."
          dateFrom={salesDateFrom}
          onDateFrom={(v) => { setSalesDateFrom(v); salesPg.resetPage(); }}
          dateTo={salesDateTo}
          onDateTo={(v) => { setSalesDateTo(v); salesPg.resetPage(); }}
          filter={salesProdFilter}
          onFilter={(v) => { setSalesProdFilter(v); salesPg.resetPage(); }}
          filterLabel="Produk"
          filters={[{ value: "all", label: "Semua produk" }, ...products.map((p) => ({ value: p.id, label: p.name }))]}
          total={sales.length}
          shown={filteredSales.length}
        />
        <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Tanggal</th><th>Produk</th><th>Terjual</th><th>Dicatat oleh</th></tr></thead>
          <tbody>{salesPg.paged.length === 0 && <tr><td colSpan={4} className="empty-cell">{sales.length === 0 ? "Belum ada penjualan." : "Tidak ada data yang cocok."}</td></tr>}
            {salesPg.paged.map((s) => (<tr key={s.id}><td>{s.date}</td><td>{(products.find((p) => p.id === s.productId) || {}).name}</td><td><b>{s.qty} pcs</b></td><td>{s.by}</td></tr>))}
          </tbody>
        </table></PaginatedTable>
        <TablePagination
          page={salesPg.page}
          totalPages={salesPg.totalPages}
          total={salesPg.total}
          pageSize={salesPg.pageSize}
          onPageChange={salesPg.setPage}
          onPageSizeChange={salesPg.setPageSize}
        />
      </div>

      {saleModalOpen && (
        <StepModal
          title="Catat Penjualan Roti Manual"
          desc="Kurangi stok roti siap jual dan perbarui riwayat penjualan dalam 3 langkah."
          icon="bread"
          submitLabel="Simpan & Update Stok Jadi"
          onSubmit={() => {
            if (onSale({ productId: saleProdId, qty: qtyNum }) !== false) {
              setUpdatedBanner(`Penjualan manual ${qtyNum} pcs ${selectedProd ? selectedProd.name : ""} berhasil dicatat.`);
              setSaleModalOpen(false);
            }
          }}
          onClose={() => setSaleModalOpen(false)}
          steps={[
            {
              title: "Pilih Produk",
              subtitle: "Pilih produk yang stok siap jualnya akan dicatat terjual.",
              valid: step1Valid,
              invalidMsg: "Stok siap jual untuk produk ini sedang kosong.",
              content: (
                <>
                  <div>
                    <label>Produk</label>
                    <select value={saleProdId} onChange={(e) => setSaleProdId(e.target.value)}>
                      {list.map((c) => (
                        <option key={c.product.id} value={c.product.id}>
                          {c.product.name} (siap jual {c.fresh} pcs)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="formula" style={{ marginTop: 0 }}>
                    Stok siap jual tersedia: <b>{availFresh} pcs</b>.
                  </div>
                </>
              ),
            },
            {
              title: "Jumlah Terjual",
              subtitle: `Masukkan jumlah ${selectedProd ? selectedProd.name : "roti"} yang terjual (maksimal ${availFresh} pcs).`,
              valid: step2Valid,
              invalidMsg: qtyNum <= 0 ? "Isi jumlah terjual lebih dari nol." : `Jumlah melebihi stok siap jual (${availFresh} pcs).`,
              content: (
                <div>
                  <label>Jumlah Terjual (pcs)</label>
                  <input
                    type="number"
                    min="1"
                    max={availFresh}
                    value={saleQty}
                    onChange={(e) => setSaleQty(e.target.value)}
                    placeholder={`Maksimal ${availFresh} pcs`}
                    autoFocus
                  />
                </div>
              ),
            },
            {
              title: "Pratinjau & Simpan",
              subtitle: "Stok roti siap jual dan saran produksi di layar akan langsung diperbarui.",
              valid: step1Valid && step2Valid,
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Produk</span><b>{selectedProd ? selectedProd.name : "-"}</b></div>
                  <div className="confirm-detail-row"><span>Jumlah Terjual</span><b>{qtyNum} pcs</b></div>
                  <div className="confirm-detail-row"><span>Sisa Stok Siap Jual</span><b>{availFresh} → {Math.max(0, availFresh - qtyNum)} pcs</b></div>
                </div>
              ),
            },
          ]}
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
