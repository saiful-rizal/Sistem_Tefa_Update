import React, { useState, useEffect } from "react";
import Icon from "./Icon.jsx";
import StepModal from "./StepModal.jsx";
import { fmtQty } from "../lib/format.js";

const PRODUCT_OPTIONS = ["Roti Manis", "Roti Tawar", "Roti Kering 100g", "Roti Kering 180g", "Roti Kering Toples"];
const PAYMENT_OPTIONS = ["QRIS", "Transfer", "Tunai"];
const RECORDING_OPTIONS = ["Google Sheet", "Manual", "Aplikasi Play Store"];

export function OrderStepModal({ onAddOrder, onDone }) {
  const [product, setProduct] = useState(PRODUCT_OPTIONS[0]);
  const [qty, setQty] = useState("");
  const [kind, setKind] = useState("Rutin");
  const [deadline, setDeadline] = useState("");
  const [note, setNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Tunai");
  const [recordingMethod, setRecordingMethod] = useState("Manual");

  const qtyNum = Number(qty);
  const step1Valid = Boolean(product) && Number.isFinite(qtyNum) && qtyNum > 0;

  const steps = [
    {
      title: "Produk & Jumlah",
      subtitle: "Pilih jenis roti yang dipesan pelanggan beserta jumlah dan prioritasnya.",
      valid: step1Valid,
      invalidMsg: "Pilih produk dan isi jumlah pesanan lebih dari nol.",
      content: (
        <>
          <div>
            <label>Pilih Produk</label>
            <select value={product} onChange={(e) => setProduct(e.target.value)}>
              {PRODUCT_OPTIONS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="g-row2">
            <div>
              <label>Jumlah Pesanan (unit)</label>
              <input
                type="number"
                min="1"
                step="1"
                placeholder="Contoh: 50"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <label>Jenis Pesanan</label>
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="Rutin">Rutin (jadwal biasa)</option>
                <option value="Khusus">Khusus (prioritas tinggi)</option>
              </select>
            </div>
          </div>
        </>
      ),
    },
    {
      title: "Pembayaran & Deadline",
      subtitle: "Tentukan metode pembayaran, cara pencatatan, dan batas waktu selesai.",
      valid: true,
      content: (
        <>
          <div className="g-row2">
            <div>
              <label>Metode Pembayaran</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                {PAYMENT_OPTIONS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label>Metode Pencatatan</label>
              <select value={recordingMethod} onChange={(e) => setRecordingMethod(e.target.value)}>
                {RECORDING_OPTIONS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label>Deadline</label>
            <input placeholder="Contoh: Besok jam 09 pagi" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
          <div>
            <label>Catatan (opsional)</label>
            <input placeholder="Contoh: untuk acara kampus" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </>
      ),
    },
    {
      title: "Ringkasan & Simpan",
      subtitle: "Periksa kembali data pesanan sebelum ditampilkan di daftar pesanan.",
      valid: step1Valid,
      content: (
        <div className="confirm-details">
          <div className="confirm-detail-row"><span>Produk</span><b>{product}</b></div>
          <div className="confirm-detail-row"><span>Jumlah Pesanan</span><b>{qty || 0} unit</b></div>
          <div className="confirm-detail-row"><span>Jenis Pesanan</span><b>{kind}</b></div>
          <div className="confirm-detail-row"><span>Pembayaran</span><b>{paymentMethod}</b></div>
          <div className="confirm-detail-row"><span>Pencatatan</span><b>{recordingMethod}</b></div>
          <div className="confirm-detail-row"><span>Deadline</span><b>{deadline || "Segera"}</b></div>
          {note && <div className="confirm-detail-row"><span>Catatan</span><b>{note}</b></div>}
        </div>
      ),
    },
  ];

  return (
    <StepModal
      title="Tambah Pesanan Baru"
      desc="Isi data pesanan dalam 3 langkah singkat."
      icon="receipt"
      steps={steps}
      submitLabel="Simpan & Tampilkan di Daftar"
      onSubmit={() => {
        if (onAddOrder({ product, qty, kind, deadline, note, paymentMethod, recordingMethod })) {
          onDone();
        }
      }}
      onClose={onDone}
    />
  );
}

export function StockStepModal({ materials, arahAwal, fixedType, onAddLog, onDone, title, desc }) {
  const [materialId, setMaterialId] = useState(materials[0] ? materials[0].id : "");
  const [arah, setArah] = useState(fixedType || arahAwal || "Masuk");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (fixedType) setArah(fixedType);
    else if (arahAwal) setArah(arahAwal);
  }, [arahAwal, fixedType]);

  const mat = materials.find((m) => m.id === materialId);
  const qtyNum = Number(qty);
  const currentStock = mat ? Number(mat.stock) || 0 : 0;
  const projectedStock = arah === "Masuk" ? currentStock + (qtyNum || 0) : currentStock - (qtyNum || 0);
  const step1Valid = Boolean(materialId && mat);
  const step2Valid = Number.isFinite(qtyNum) && qtyNum > 0 && (arah !== "Keluar" || qtyNum <= currentStock + 1e-9);
  const step2Msg = !(qtyNum > 0)
    ? "Isi jumlah bahan lebih dari nol."
    : arah === "Keluar" && qtyNum > currentStock
      ? `Stok ${mat ? mat.name : "bahan"} tidak cukup (tersedia ${fmtQty(currentStock)} ${mat ? mat.unit : ""}).`
      : "Periksa jumlah bahan.";

  const steps = [
    {
      title: "Pilih Bahan",
      subtitle: "Tentukan bahan baku dan jenis pergerakan stok (masuk atau keluar).",
      valid: step1Valid,
      invalidMsg: "Pilih bahan baku terlebih dahulu.",
      content: (
        <>
          <div>
            <label>Pilih Bahan Baku</label>
            <select value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>{m.name} (sisa {fmtQty(m.stock)} {m.unit})</option>
              ))}
            </select>
          </div>
          <div>
            <label>Jenis Mutasi</label>
            {fixedType ? (
              <input value={fixedType === "Masuk" ? "Barang Masuk (stok bertambah)" : "Barang Keluar (stok berkurang)"} readOnly />
            ) : (
              <select value={arah} onChange={(e) => setArah(e.target.value)}>
                <option value="Masuk">Barang Masuk (stok bertambah)</option>
                <option value="Keluar">Barang Keluar (stok berkurang)</option>
              </select>
            )}
          </div>
          {mat && (
            <div className="formula" style={{ marginTop: 0 }}>
              Stok <b>{mat.name}</b> saat ini: <b>{fmtQty(mat.stock)} {mat.unit}</b> (minimum {fmtQty(mat.minStock || 0)} {mat.unit}).
            </div>
          )}
        </>
      ),
    },
    {
      title: "Jumlah & Catatan",
      subtitle: `Masukkan jumlah ${mat ? mat.name : "bahan"} yang ${arah === "Masuk" ? "masuk ke gudang" : "keluar ke dapur"}.`,
      valid: step2Valid,
      invalidMsg: step2Msg,
      content: (
        <>
          <div className="g-row2">
            <div>
              <label>Jumlah ({mat ? mat.unit : "unit"})</label>
              <input
                type="number"
                min="0"
                step="0.1"
                placeholder="Contoh: 5"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <label>Keterangan</label>
              <input
                placeholder={arah === "Masuk" ? "Contoh: beli ke supplier" : "Contoh: dipakai produksi"}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>
          {mat && qtyNum > 0 && (
            <div className="formula" style={{ marginTop: 0 }}>
              Perkiraan stok setelah dicatat:{" "}
              <b style={projectedStock < 0 ? { color: "var(--red)" } : undefined}>
                {fmtQty(Math.max(0, Math.round(projectedStock * 100) / 100))} {mat.unit}
              </b>
            </div>
          )}
        </>
      ),
    },
    {
      title: "Pratinjau & Simpan",
      subtitle: "Stok gudang dan riwayat mutasi di layar akan langsung diperbarui.",
      valid: step1Valid && step2Valid,
      content: (
        <div className="confirm-details">
          <div className="confirm-detail-row"><span>Bahan Baku</span><b>{mat ? mat.name : materialId}</b></div>
          <div className="confirm-detail-row"><span>Jenis Mutasi</span><b>{arah === "Masuk" ? "Barang Masuk" : "Barang Keluar"}</b></div>
          <div className="confirm-detail-row"><span>Jumlah</span><b>{qty || 0} {mat ? mat.unit : ""}</b></div>
          <div className="confirm-detail-row"><span>Stok Saat Ini → Sesudah</span><b>{fmtQty(currentStock)} → {fmtQty(Math.max(0, Math.round(projectedStock * 100) / 100))} {mat ? mat.unit : ""}</b></div>
          <div className="confirm-detail-row"><span>Keterangan</span><b>{note || (arah === "Masuk" ? "Pembelian atau restock" : "Pemakaian produksi")}</b></div>
        </div>
      ),
    },
  ];

  return (
    <StepModal
      title={title}
      desc={desc}
      icon={arah === "Masuk" ? "in" : "out"}
      steps={steps}
      submitLabel="Simpan & Update Stok"
      onSubmit={() => {
        if (onAddLog({ materialId, type: arah, qty, note })) {
          onDone();
        }
      }}
      onClose={onDone}
    />
  );
}

export default function QuickAdd({ materials = [], onAddLog, onAddOrder, preset = "semua", canIn = true }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState(null);
  const [arahAwal, setArahAwal] = useState("Masuk");

  const openOrder = () => {
    setMenuOpen(false);
    setModal("pesanan");
  };
  const openStock = (arah) => {
    setMenuOpen(false);
    setArahAwal(arah || "Masuk");
    setModal("stok");
  };
  const close = () => setModal(null);

  if (preset === "pesanan") {
    return (
      <>
        <button type="button" className="primary-btn" onClick={openOrder}>
          <Icon name="arrowR" size={14} /> Tambah Pesanan
        </button>
        {modal === "pesanan" && <OrderStepModal onAddOrder={onAddOrder} onDone={close} />}
      </>
    );
  }

  if (preset === "gudang") {
    if (!canIn) return null;
    return (
      <>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="primary-btn" onClick={() => openStock("Masuk")}>
            <Icon name="arrowR" size={14} /> Barang Masuk
          </button>
        </div>
        {modal === "stok" && (
          <StockStepModal
            materials={materials}
            arahAwal={arahAwal}
            fixedType="Masuk"
            onAddLog={onAddLog}
            onDone={close}
            title="Catat Barang Masuk"
            desc="Tambah stok gudang dalam 3 langkah."
          />
        )}
      </>
    );
  }

  if (preset === "distribusi") {
    return (
      <>
        <button type="button" className="primary-btn" onClick={() => openStock("Keluar")}>
          <Icon name="arrowR" size={14} /> Catat Distribusi
        </button>
        {modal === "stok" && (
          <StockStepModal
            materials={materials}
            arahAwal="Keluar"
            fixedType="Keluar"
            onAddLog={onAddLog}
            onDone={close}
            title="Catat Distribusi Bahan Baku"
            desc="Catat bahan yang disalurkan untuk produksi dalam 3 langkah."
          />
        )}
      </>
    );
  }

  return (
    <>
      <div className="quickadd-wrap">
        <button type="button" className="primary-btn" onClick={() => setMenuOpen((v) => !v)} aria-haspopup="menu" aria-expanded={menuOpen}>
          Tambah <Icon name="chevD" size={13} />
        </button>
        {menuOpen && (
          <>
            <div className="quickadd-backdrop" onClick={() => setMenuOpen(false)} />
            <div className="quickadd-menu" role="menu">
              <button type="button" onClick={openOrder}>
                <span className="qa-icon"><Icon name="receipt" size={15} /></span>
                <span><strong>Tambah Pesanan</strong><small>Pesanan rutin atau khusus baru</small></span>
              </button>
              {canIn && (
                <button type="button" onClick={() => openStock("Masuk")}>
                  <span className="qa-icon in"><Icon name="in" size={15} /></span>
                  <span><strong>Barang Masuk</strong><small>Stok bertambah, contoh beli bahan</small></span>
                </button>
              )}
              <button type="button" onClick={() => openStock("Keluar")}>
                <span className="qa-icon out"><Icon name="out" size={15} /></span>
                <span><strong>Barang Keluar</strong><small>Stok berkurang, contoh dipakai produksi</small></span>
              </button>
            </div>
          </>
        )}
      </div>
      {modal === "pesanan" && <OrderStepModal onAddOrder={onAddOrder} onDone={close} />}
      {modal === "stok" && (
        <StockStepModal
          materials={materials}
          arahAwal={arahAwal}
          onAddLog={onAddLog}
          onDone={close}
          title="Catat Barang Masuk atau Keluar"
          desc="Formulir 3 langkah untuk tambah dan kurang stok."
        />
      )}
    </>
  );
}
