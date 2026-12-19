import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import OrdersCard from "../components/OrdersCard.jsx";
import QuickAdd, { OrderStepModal } from "../components/QuickAdd.jsx";

export default function PesananModule({ go, roleId, orders, materials, onAddOrder, onAddLog, onUpdateOrderStatus, canOptimasi = false, canDeleteData = false, canValidateDelete = false, pendingDeleteKeys = {}, onRequestDelete, inputSignal = 0 }) {
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const lastSignal = useRef(0);
  const list = orders || [];
  const menunggu = list.filter((o) => o.status === "Menunggu" || o.status === "Diproses").length;
  const selesai = list.filter((o) => o.status === "Selesai").length;
  const totalUnit = list.filter((o) => o.status !== "Dibatalkan").reduce((s, o) => s + (Number(o.qty) || 0), 0);

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current && roleId !== "kasir") {
      lastSignal.current = inputSignal;
      setOrderModalOpen(true);
    }
  }, [inputSignal, roleId]);

  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card"><div className="metric-label">Total pesanan</div><div className="metric-value">{list.length}</div><div className="metric-note">Periode berjalan</div></div>
        <div className="card metric-card"><div className="metric-label">Perlu diproses</div><div className="metric-value">{menunggu}</div><div className="metric-note">Prioritas hari ini</div></div>
        <div className="card metric-card"><div className="metric-label">Selesai</div><div className="metric-value">{selesai}</div><div className="metric-note trend-up">Pesanan selesai</div></div>
        <div className="card metric-card"><div className="metric-label">Total unit dipesan</div><div className="metric-value">{totalUnit}</div><div className="metric-note">Semua produk aktif</div></div>
      </div>

      {roleId === "kasir" && (
        <div className="card">
          <div className="module-card-title">
            <div>
              <h3>Pesanan pelanggan</h3>
              <p>Tambahkan pesanan, lalu lihat status dan detailnya di daftar pesanan di bawah.</p>
            </div>
            <QuickAdd materials={materials || []} onAddLog={onAddLog} onAddOrder={onAddOrder} preset="pesanan" />
          </div>
        </div>
      )}

      {orderModalOpen && <OrderStepModal onAddOrder={onAddOrder} onDone={() => setOrderModalOpen(false)} />}

      <OrdersCard
        orders={list}
        materials={materials}
        onAddLog={onAddLog}
        onAddOrder={onAddOrder}
        onUpdateOrderStatus={onUpdateOrderStatus}
        showAdd={false}
        canDelete={canDeleteData}
        canValidateDelete={canValidateDelete}
        pendingDeleteKeys={pendingDeleteKeys}
        onRequestDelete={onRequestDelete}
      />
      {canOptimasi && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" className="primary-btn" onClick={() => go("Optimasi")}>
            Lihat Pengaruh ke Simulasi Produksi <Icon name="arrowR" size={14} />
          </button>
        </div>
      )}
    </>
  );
}
