import { useState, useEffect, useRef } from "react";
import { api } from "../lib/api.js";
import { DEFAULT_ROLE, ROLES, getRole, can } from "../lib/roles.js";
import { createDemoData, initializeDemoData } from "../lib/demo-data.js";
import {
  PRODUCTS_DEFAULT as PRODUCTS,
  MATERIALS_DEFAULT,
  DEFAULTS,
  ORDERS as ORDERS_DEFAULT,
  STOCK_LOGS_DEFAULT,
  loadLocal,
  saveLocal,
} from "../lib/optimasi-lp.js";

const DEFAULT_NOTIF_PREFS = { deadline: true, lowStock: true, solver: true };
const DEFAULT_PERAMALAN_CFG = {
  focusProductId: "ALL",
  trendPct: 0,
  horizonDays: 7,
  safetyPct: 10,
  customDailyTotal: "",
};

export function useTefaStore() {
  const [page, setPage] = useState("Dashboard");
  const [session, setSession] = useState(() => loadLocal("tefa-session", null));
  const roleId = session && ROLES[session.role] ? session.role : DEFAULT_ROLE;
  const [params, setParams] = useState(() => ({ ...DEFAULTS, ...loadLocal("tefa-params", {}) }));
  const [products, setProducts] = useState(() => loadLocal("tefa-products", PRODUCTS));
  const [materials, setMaterials] = useState(() => loadLocal("tefa-materials", MATERIALS_DEFAULT));
  const [demoData] = useState(() =>
    initializeDemoData(
      loadLocal("tefa-products", PRODUCTS),
      loadLocal("tefa-materials", MATERIALS_DEFAULT),
      { ...DEFAULTS, ...loadLocal("tefa-params", {}) },
      ORDERS_DEFAULT
    )
  );
  const [resetDemoData] = useState(() => createDemoData(PRODUCTS, MATERIALS_DEFAULT, DEFAULTS));
  const [logs, setLogs] = useState(() => loadLocal("tefa-logs", STOCK_LOGS_DEFAULT));
  const [orders, setOrders] = useState(() => loadLocal("tefa-orders", [...ORDERS_DEFAULT, ...demoData.orders]));
  const [approved, setApproved] = useState(() => loadLocal("tefa-approved", demoData.approved));
  const [realisasi, setRealisasi] = useState(() => loadLocal("tefa-realisasi", demoData.realisasi));
  const [requests, setRequests] = useState(() => loadLocal("tefa-requests", demoData.requests));
  const [batches, setBatches] = useState(() => loadLocal("tefa-batches", demoData.batches));
  const [sales, setSales] = useState(() => loadLocal("tefa-sales", demoData.sales));
  const [waste, setWaste] = useState(() => loadLocal("tefa-waste", demoData.waste));
  const [trx, setTrx] = useState(() => loadLocal("tefa-trx", demoData.transactions));
  const [runs, setRuns] = useState(() => loadLocal("tefa-runs", []));
  const [audit, setAudit] = useState(() => loadLocal("tefa-audit", []));
  const [deleteRequests, setDeleteRequests] = useState(() => loadLocal("tefa-delete-requests", []));
  const [notifPrefs, setNotifPrefs] = useState(() => loadLocal("tefa-notif-prefs", DEFAULT_NOTIF_PREFS));
  const [frekuensiOvr, setFrekuensiOvr] = useState(() => loadLocal("tefa-frekuensi-ovr", {}));
  const [peramalanCfg, setPeramalanCfg] = useState(() => loadLocal("tefa-peramalan-cfg", DEFAULT_PERAMALAN_CFG));
  const [apiStatus, setApiStatus] = useState("loading");
  const hydratedRef = useRef(false);
  const [toast, setToast] = useState(null);

  const notify = (message, type = "success") => setToast({ message, type });

  const syncApi = (promiseFactory, label = "Menyimpan data ke MySQL") => {
    if (apiStatus !== "connected") return;
    Promise.resolve()
      .then(promiseFactory)
      .catch((err) => notify(`${label} gagal: ${err.message}`, "error"));
  };

  useEffect(() => {
    let active = true;
    api
      .bootstrap()
      .then((data) => {
        if (!active || !data) return;
        if (data.params && Object.keys(data.params).length) setParams({ ...DEFAULTS, ...data.params });
        if (Array.isArray(data.products) && data.products.length) setProducts(data.products);
        if (Array.isArray(data.materials) && data.materials.length) setMaterials(data.materials);
        if (Array.isArray(data.logs)) setLogs(data.logs);
        if (Array.isArray(data.orders)) setOrders(data.orders);
        if (data.approved !== undefined) setApproved(data.approved);
        if (Array.isArray(data.realisasi)) setRealisasi(data.realisasi);
        if (Array.isArray(data.requests)) setRequests(data.requests);
        if (Array.isArray(data.batches)) setBatches(data.batches);
        if (Array.isArray(data.sales)) setSales(data.sales);
        if (Array.isArray(data.waste)) setWaste(data.waste);
        if (Array.isArray(data.trx)) setTrx(data.trx);
        if (Array.isArray(data.runs)) setRuns(data.runs);
        if (Array.isArray(data.audit)) setAudit(data.audit);
        if (Array.isArray(data.deleteRequests)) setDeleteRequests(data.deleteRequests);
        if (data.notifPrefs) setNotifPrefs(data.notifPrefs);
        if (data.frekuensiOvr) setFrekuensiOvr(data.frekuensiOvr);
        if (data.peramalanCfg) setPeramalanCfg(data.peramalanCfg);
        hydratedRef.current = true;
        setApiStatus("connected");
      })
      .catch(() => {
        if (active) setApiStatus("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    saveLocal("tefa-params", params);
    if (!hydratedRef.current || apiStatus !== "connected") return undefined;
    const timer = setTimeout(() => {
      api.saveSetting("params", params).catch((err) => notify("Gagal menyimpan parameter ke MySQL: " + err.message, "error"));
    }, 300);
    return () => clearTimeout(timer);
  }, [params, apiStatus]);

  useEffect(() => saveLocal("tefa-materials", materials), [materials]);
  useEffect(() => saveLocal("tefa-logs", logs), [logs]);
  useEffect(() => saveLocal("tefa-orders", orders), [orders]);
  useEffect(() => saveLocal("tefa-products", products), [products]);
  useEffect(() => saveLocal("tefa-approved", approved), [approved]);
  useEffect(() => saveLocal("tefa-realisasi", realisasi), [realisasi]);
  useEffect(() => saveLocal("tefa-requests", requests), [requests]);
  useEffect(() => saveLocal("tefa-audit", audit), [audit]);
  useEffect(() => saveLocal("tefa-batches", batches), [batches]);
  useEffect(() => saveLocal("tefa-sales", sales), [sales]);
  useEffect(() => saveLocal("tefa-waste", waste), [waste]);
  useEffect(() => saveLocal("tefa-trx", trx), [trx]);
  useEffect(() => saveLocal("tefa-runs", runs), [runs]);
  useEffect(() => saveLocal("tefa-delete-requests", deleteRequests), [deleteRequests]);
  useEffect(() => saveLocal("tefa-session", session), [session]);
  useEffect(() => saveLocal("tefa-notif-prefs", notifPrefs), [notifPrefs]);
  useEffect(() => saveLocal("tefa-frekuensi-ovr", frekuensiOvr), [frekuensiOvr]);
  useEffect(() => saveLocal("tefa-peramalan-cfg", peramalanCfg), [peramalanCfg]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const role = getRole(roleId);
  const who = session ? session.name : "-";

  const logAudit = (action, detail = "", denied = false) => {
    const entry = {
      id: "AUD" + Date.now() + Math.floor(Math.random() * 99),
      ts: new Date().toISOString(),
      user: who,
      role: role.label,
      action,
      detail,
      denied,
    };
    setAudit((prev) => [entry, ...prev].slice(0, 200));
    syncApi(() => api.createAuditLog(entry), "Log aktivitas");
  };

  const guard = (perm, msg) => {
    if (can(roleId, perm)) return true;
    notify(msg || "Anda tidak memiliki izin untuk tindakan ini.", "error");
    logAudit("Akses ditolak", perm, true);
    return false;
  };

  const setParam = (k, v) => {
    if (!guard("plan.simulate", "Parameter hanya dapat diubah Admin Utama.")) return;
    setParams((p) => ({ ...p, [k]: v }));
  };

  const updateNotifPrefs = (updater) => {
    setNotifPrefs((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      syncApi(() => api.saveSetting("notif_prefs", next), "Preferensi notifikasi");
      return next;
    });
  };

  const updateFrekuensiOvr = (next) => {
    setFrekuensiOvr(next);
    syncApi(() => api.saveSetting("frekuensi_ovr", next), "Simulasi frekuensi");
  };

  const updatePeramalanCfg = (next) => {
    setPeramalanCfg(next);
    syncApi(() => api.saveSetting("peramalan_cfg", next), "Konfigurasi peramalan");
  };

  const login = (u) => {
    const applyLogin = (userObj) => {
      setSession({ username: userObj.username, role: userObj.role, name: userObj.name });
      setPage(userObj.role === "kasir" ? "Kasir POS" : "Dashboard");
      const entry = {
        id: "AUD" + Date.now(),
        ts: new Date().toISOString(),
        user: userObj.name,
        role: ROLES[userObj.role].label,
        action: "Login",
        detail: userObj.username,
        denied: false,
      };
      setAudit((prev) => [entry, ...prev].slice(0, 200));
      syncApi(() => api.createAuditLog(entry), "Audit login");
    };

    if (apiStatus === "connected") {
      api
        .login({ username: u.username, demoMode: true })
        .then((res) => applyLogin(res.user || u))
        .catch((err) => notify("Gagal login ke server: " + err.message, "error"));
      return;
    }
    applyLogin(u);
  };

  const logout = () => {
    logAudit("Logout", session ? session.username : "");
    setSession(null);
    setPage("Dashboard");
  };

  const reset = () => {
    if (!guard("settings.manage", "Reset data hanya untuk Admin Utama.")) return;
    if (apiStatus === "connected") {
      api
        .resetAll()
        .then((data) => {
          setParams({ ...DEFAULTS, ...(data.params || {}) });
          setProducts(data.products || PRODUCTS);
          setMaterials(data.materials || MATERIALS_DEFAULT);
          setLogs(data.logs || STOCK_LOGS_DEFAULT);
          setOrders(data.orders || []);
          setApproved(data.approved ?? null);
          setRealisasi(data.realisasi || []);
          setRequests(data.requests || []);
          setBatches(data.batches || []);
          setSales(data.sales || []);
          setWaste(data.waste || []);
          setTrx(data.trx || []);
          setRuns(data.runs || []);
          setAudit(data.audit || []);
          setDeleteRequests(data.deleteRequests || []);
          notify("Data simulasi, stok, produksi, penjualan, dan pesanan dikembalikan ke awal (MySQL).");
        })
        .catch((err) => notify("Gagal reset data MySQL: " + err.message, "error"));
      return;
    }
    logAudit("Reset data", "Semua data dikembalikan ke awal");
    setProducts(PRODUCTS);
    setApproved(resetDemoData.approved);
    setRealisasi(resetDemoData.realisasi);
    setBatches(resetDemoData.batches);
    setSales(resetDemoData.sales);
    setWaste(resetDemoData.waste);
    setTrx(resetDemoData.transactions);
    setRuns([]);
    setDeleteRequests([]);
    setRequests(resetDemoData.requests);
    setParams(DEFAULTS);
    setMaterials(MATERIALS_DEFAULT);
    setLogs(STOCK_LOGS_DEFAULT);
    setOrders([...ORDERS_DEFAULT, ...resetDemoData.orders]);
    notify("Data simulasi, stok, produksi, penjualan, dan pesanan dikembalikan ke awal.");
  };

  return {
    page, setPage,
    session, roleId, role, who,
    params, setParam,
    products, setProducts,
    materials, setMaterials,
    logs, setLogs,
    orders, setOrders,
    approved, setApproved,
    realisasi, setRealisasi,
    requests, setRequests,
    batches, setBatches,
    sales, setSales,
    waste, setWaste,
    trx, setTrx,
    runs, setRuns,
    audit,
    deleteRequests, setDeleteRequests,
    notifPrefs, updateNotifPrefs,
    frekuensiOvr, updateFrekuensiOvr,
    peramalanCfg, updatePeramalanCfg,
    apiStatus,
    toast, setToast, notify,
    syncApi, guard, logAudit,
    login, logout, reset,
  };
}
