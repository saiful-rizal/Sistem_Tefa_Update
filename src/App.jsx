import React, { useState, useMemo, useRef } from "react";
import Sidebar from "./components/Sidebar.jsx";
import Topbar from "./components/Topbar.jsx";
import HelpModal from "./components/HelpModal.jsx";
import ConfirmModal from "./components/ConfirmModal.jsx";
import Icon from "./components/Icon.jsx";
import Login from "./components/Login.jsx";
import Dashboard from "./modules/Dashboard.jsx";
import DashboardProduksi from "./modules/DashboardProduksi.jsx";
import ModulePage from "./modules/ModulePage.jsx";
import { useTefaStore } from "./hooks/useTefaStore.js";
import { useInventoryActions } from "./hooks/useInventoryActions.js";
import { useProductionActions } from "./hooks/useProductionActions.js";
import { useSalesActions } from "./hooks/useSalesActions.js";
import { rp, fmtDelta, fmtJam, fmtJamKerja, fmtPersen } from "./lib/format.js";
import { can } from "./lib/roles.js";
import { calculateSystem, LABA_KEMARIN, DAILY, WEEKLY } from "./lib/optimasi-lp.js";

const PRODUCT_CHOICES = [
  { name: "Roti Manis", tint: "#FDE8E8" },
  { name: "Roti Tawar", tint: "#EAF1FE" },
  { name: "Roti Kering (Bagelan)", tint: "#FEF3E2" },
  { name: "Snack Box Kampus", tint: "#E7F6EE" },
];

const SLIDERS = [
  { k: "modal", label: "Modal Bahan Baku", min: 250000, max: 2000000, step: 50000, fmt: rp },
  { k: "ovenJam", label: "Kapasitas Oven", min: 2, max: 12, step: 0.5, fmt: fmtJam },
  { k: "mixerJam", label: "Kapasitas Mixer", min: 1, max: 8, step: 0.5, fmt: fmtJam },
  { k: "sdmJam", label: "Kapasitas SDM", min: 4, max: 24, step: 1, fmt: fmtJamKerja },
  { k: "orderMin", label: "Pesanan Khusus Roti Manis", min: 0, max: 250, step: 5, fmt: (v) => `${v} unit minimum` },
];

export default function App() {
  const store = useTefaStore();
  const [mode, setMode] = useState("harian");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminPasswordModalOpen, setAdminPasswordModalOpen] = useState(false);
  const adminPasswordResolver = useRef(null);

  const {
    page, setPage, session, roleId, role, who, users, createUser, deleteUser, verifyAdminPassword,
    params, setParam, products, materials, logs, orders, approved,
    realisasi, requests, batches, sales, waste, trx, runs, audit,
    deleteRequests, deletedRecords, notifPrefs, updateNotifPrefs,
    frekuensiOvr, updateFrekuensiOvr, peramalanCfg, updatePeramalanCfg,
    apiStatus, toast, setToast, notify, guard, logAudit, login, logout, reset,
  } = store;

  const system = useMemo(
    () => calculateSystem({ params, products, materials, batches, sales, approved, transactions: trx }),
    [params, products, materials, batches, sales, approved, trx]
  );
  const { res, stokJadi, demandCaps, plan, coverage, lowStockCount, stockValue, posSummary } = system;

  const inv = useInventoryActions(store);
  const prod = useProductionActions(store, plan);
  const salesAct = useSalesActions(store);
  const askAdminPassword = () =>
    new Promise((resolve) => {
      adminPasswordResolver.current = resolve;
      setAdminPasswordModalOpen(true);
    });
  const finishAdminPassword = (password) => {
    setAdminPasswordModalOpen(false);
    const resolve = adminPasswordResolver.current;
    adminPasswordResolver.current = null;
    if (resolve) resolve(password);
  };
  const withAdminPassword = async (action) => {
    const password = await askAdminPassword();
    if (password === null) return false;
    if (!String(password).trim()) {
      notify("Kata sandi Admin Utama wajib diisi.", "error");
      return false;
    }
    if (!verifyAdminPassword(password)) {
      notify("Kata sandi Admin Utama salah.", "error");
      return false;
    }
    return action(password);
  };
  const requestOrDelete = (details) => {
    if (!canValidateDelete) return salesAct.requestOrDelete(details);
    return withAdminPassword((adminPassword) =>
      salesAct.requestOrDelete({ ...details, adminPassword })
    );
  };
  const validateDeleteRequest = (id, approve) =>
    withAdminPassword((adminPassword) =>
      salesAct.validateDeleteRequest(id, approve, adminPassword)
    );
  const restoreDeletedRecord = (id) =>
    withAdminPassword((adminPassword) =>
      salesAct.restoreDeletedRecord(id, adminPassword)
    );

  const set = (k) => (e) => setParam(k, Number(e.target.value));
  const navigate = (target) => {
    if (!role.pages.includes(target)) {
      notify(`Menu ${target} tidak tersedia untuk ${role.label}.`, "error");
      logAudit("Akses ditolak", "Menu " + target, true);
      return;
    }
    setPage(target);
  };
  const requestLogout = () => setLogoutConfirmOpen(true);
  const confirmLogout = () => {
    setLogoutConfirmOpen(false);
    logout();
  };
  const goParams = () => {
    navigate("Dashboard");
    setTimeout(() => {
      const el = document.getElementById("parameter");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };
  const goGudang = () => navigate("Bahan Baku");

  const chartData = useMemo(() => {
    const base = mode === "harian" ? DAILY : WEEKLY;
    const live =
      mode === "harian"
        ? { label: "Min", title: "Minggu, 18 Okt 2026, hasil optimasi", laba: res.profit, pendapatan: res.revenue }
        : { label: "P4", title: "Minggu keempat, berjalan live", laba: res.profit, pendapatan: res.revenue };
    return [...base, live];
  }, [mode, res]);

  const totalUnit = (res.x || []).reduce((sum, quantity) => sum + quantity, 0);
  const deltaStr = fmtDelta(res.profit, LABA_KEMARIN);
  const modalPct = Math.round((res.used.modal / params.modal) * 100);

  const tiles = [
    ...products.map((product, index) => ({
      icon: index > 1 ? "cookie" : "bread",
      tint: PRODUCT_CHOICES[index % PRODUCT_CHOICES.length].tint,
      name: product.name,
      qty: (res.x || [])[index] || 0,
      sub: "Margin " + rp(product.margin) + " per unit",
      st: index === 0 && params.orderMin > 0 ? ["warn", "Pesanan Khusus"] : ["ok", "Rutin"],
    })),
    {
      icon: "coins",
      tint: "#E7F6EE",
      name: "Sisa Modal",
      val: rp(params.modal - res.used.modal),
      sub: "Kas belum teralokasi",
      st: ["ok", "Optimal"],
    },
  ];

  const barRow = (label, used, cap, isModal) => {
    const pct = Math.min(100, (used / cap) * 100);
    return (
      <div className="brow" key={label}>
        <div className="btop">
          <span>{label}</span>
          <em>{isModal ? `${rp(used)} dari ${rp(cap)}, ${fmtPersen(pct)}` : `${Math.round(used)} dari ${cap} menit, ${fmtPersen(pct)}`}</em>
        </div>
        <div className="track">
          <div className={"fill" + (!isModal && pct > 85 ? " warn" : "")} style={{ width: pct + "%" }} />
        </div>
      </div>
    );
  };

  const canFinance = can(roleId, "finance.view");
  const canDeleteData = can(roleId, "data.delete.request");
  const canValidateDelete = can(roleId, "data.delete.validate");
  const pendingDeleteCount = deleteRequests.filter((d) => d.status === "Menunggu").length;
  const pendingDeleteKeys = useMemo(() => {
    const map = {};
    deleteRequests.forEach((d) => {
      if (d.status === "Menunggu") map[`${d.targetType}:${d.targetId}`] = d;
    });
    return map;
  }, [deleteRequests]);
  const pendingReqCount = requests.filter((r) => r.status === (roleId === "utama" ? "Menunggu" : "Disetujui")).length;
  const activeOrdersCount = orders.filter((o) => !["Selesai", "Dibatalkan"].includes(o.status)).length;
  const soonOrExpiredCount = Object.values(stokJadi || {}).filter((c) => c && (c.expiredQty > 0 || c.soon > 0)).length;
  const badges = {
    "Pengajuan Bahan": pendingReqCount || null,
    "Validasi Hapus": pendingDeleteCount || null,
    Pesanan: activeOrdersCount ? activeOrdersCount + " aktif" : null,
  };
  const notifCount =
    (lowStockCount > 0 ? 1 : 0) +
    (roleId === "utama" && pendingReqCount > 0 ? 1 : 0) +
    (roleId === "utama" && pendingDeleteCount > 0 ? 1 : 0) +
    (roleId === "produksi" && pendingReqCount > 0 ? 1 : 0) +
    ((roleId === "kasir" || roleId === "produksi") && soonOrExpiredCount > 0 ? 1 : 0) +
    (activeOrdersCount > 0 ? 1 : 0) +
    (roleId === "utama" ? 1 : 0);
  badges.Notifikasi = notifCount || null;

  if (apiStatus === "loading") {
    return session
      ? <div role="status" className="session-loading">Memuat sesi dan data...</div>
      : <Login onLogin={login} />;
  }
  if (!session) return <Login onLogin={login} />;

  const sharedDashboardProps = {
    params, set, setParam, products, notify, reset, goParams, goGudang,
    res, coverage, materials, orders, requests, lowStockCount, stockValue,
    chartData, mode, setMode, tiles, SLIDERS, barRow, totalUnit, deltaStr, modalPct,
    onAddLog: inv.addStockLog, onAddOrder: salesAct.addOrder,
    canResetData: can(roleId, "settings.manage"), canManageSettings: can(roleId, "plan.simulate"),
    plan, approved, go: navigate, roleId, trx, onUpdateOrderStatus: salesAct.updateOrderStatus,
    canDeleteData, canValidateDelete, pendingDeleteKeys, pendingDeleteCount,
    onRequestDelete: requestOrDelete,
  };

  return (
    <div className={"shell role-" + roleId}>
      <Sidebar
        page={page} setPage={navigate} lowStockCount={lowStockCount} allowedPages={role.pages}
        role={role} badges={badges} mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)} onRequestLogout={requestLogout}
      />
      <main className="main">
        <Topbar
          page={page} notify={notify} notificationsOpen={notificationsOpen}
          setNotificationsOpen={setNotificationsOpen} setHelpOpen={setHelpOpen}
          setPage={navigate} notifCount={notifCount}
          notificationProps={{ res, lowStockCount, materials, coverage, requests, orders, stokJadi, pendingDeleteCount }}
          role={role} user={session} onLogout={requestLogout}
          onOpenMobileMenu={() => setMobileMenuOpen((v) => !v)} apiStatus={apiStatus}
        />
        {page === "Dashboard" && roleId === "produksi" ? (
          <DashboardProduksi
            stokJadi={stokJadi} approved={approved} materials={materials} coverage={coverage}
            orders={orders} requests={requests} realisasi={realisasi} runs={runs} params={params}
            go={navigate} onAddLog={inv.addStockLog} onAddOrder={salesAct.addOrder}
            onUpdateOrderStatus={salesAct.updateOrderStatus} canDeleteData={canDeleteData}
            canValidateDelete={canValidateDelete} pendingDeleteKeys={pendingDeleteKeys}
            pendingDeleteCount={pendingDeleteCount} onRequestDelete={requestOrDelete}
          />
        ) : page === "Dashboard" && roleId === "kasir" ? (
          <Dashboard {...sharedDashboardProps} kasirView={true} sales={sales} stokJadi={stokJadi} onSale={salesAct.recordSale} />
        ) : page !== "Dashboard" ? (
          <ModulePage
            page={page} res={res} setPage={navigate} materials={materials} logs={logs}
            orders={orders} coverage={coverage} stockValue={stockValue}
            onAddLog={inv.addStockLog} onSetStock={inv.setStockDirect}
            onAddOrder={salesAct.addOrder} onUpdateOrderStatus={salesAct.updateOrderStatus}
            roleId={roleId} role={role} canFinance={canFinance} plan={plan}
            params={params} setParam={setParam} products={products} approved={approved}
            onApprove={prod.approvePlan} onRevoke={prod.revokePlan}
            realisasi={realisasi} onReport={prod.reportProduction}
            requests={requests} onCreateRequest={inv.createRequest}
            onDecideRequest={inv.decideRequest} onReceiveRequest={inv.receiveRequest}
            onProduct={prod.updateProduct} onAddProduct={prod.addProduct} onBom={prod.updateBom}
            onAddMaterial={inv.addMaterial} onEditMaterial={inv.editMaterial} onDeleteMaterial={inv.deleteMaterial}
            audit={audit} onLogout={logout} stokJadi={stokJadi} sales={sales} waste={waste}
            onSale={salesAct.recordSale} onDiscard={salesAct.discardExpired}
            demandCaps={demandCaps} posSummary={posSummary} trx={trx} onCheckout={salesAct.checkout}
            runs={runs} onStartRun={prod.startRun} onAdvanceRun={prod.advanceRun} onCancelRun={prod.cancelRun}
            notify={notify} notifPrefs={notifPrefs} setNotifPrefs={updateNotifPrefs}
            frekuensiOvr={frekuensiOvr} onChangeFrekuensiOvr={updateFrekuensiOvr}
            peramalanCfg={peramalanCfg} onChangePeramalanCfg={updatePeramalanCfg}
            currentUser={who}
            currentUsername={session.username}
            users={users} onCreateUser={createUser} onDeleteUser={deleteUser}
            deleteRequests={deleteRequests} pendingDeleteKeys={pendingDeleteKeys}
            deletedRecords={deletedRecords} onRestoreDelete={restoreDeletedRecord}
            canDeleteData={canDeleteData} canValidateDelete={canValidateDelete}
            onRequestDelete={requestOrDelete} onValidateDelete={validateDeleteRequest}
          />
        ) : (
          <Dashboard {...sharedDashboardProps} />
        )}
      </main>
      {helpOpen && (
        <HelpModal
          roleId={roleId}
          onClose={() => setHelpOpen(false)}
          onNavigate={(target) => {
            setHelpOpen(false);
            navigate(target);
          }}
        />
      )}
      {logoutConfirmOpen && (
        <ConfirmModal
          title={`Keluar dari akun ${role.label}?`}
          message="Pastikan seluruh transaksi dan input data yang sedang dikerjakan sudah tersimpan."
          details={[["Pengguna aktif", who], ["Peran", role.label]]}
          note={apiStatus === "connected" ? "Semua data tersimpan otomatis." : "Semua data tersimpan otomatis di browser perangkat ini."}
          tone="warn" icon="logout" confirmLabel="Ya, Keluar Akun" cancelLabel="Tetap di Sini"
          onConfirm={confirmLogout} onCancel={() => setLogoutConfirmOpen(false)}
        />
      )}
      {adminPasswordModalOpen && (
        <ConfirmModal
          title="Konfirmasi Admin Utama"
          message="Masukkan kata sandi akun Admin Utama Anda untuk melanjutkan tindakan ini."
          tone="warn"
          icon="shield"
          confirmLabel="Konfirmasi"
          requirePassword
          onConfirm={(_reason, password) => finishAdminPassword(password)}
          onCancel={() => finishAdminPassword(null)}
        />
      )}
      {toast && (
        <div className={"toast " + toast.type} role="status">
          <Icon name={toast.type === "error" ? "help" : "check"} size={16} />
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} aria-label="Tutup notifikasi">×</button>
        </div>
      )}
    </div>
  );
}
