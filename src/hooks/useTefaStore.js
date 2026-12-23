import { useState, useEffect, useRef } from "react";
import { api, getActor, runAsActor, setActor, setSessionToken } from "../lib/api.js";
import { DEFAULT_ROLE, ROLES, USERS, getRole, can } from "../lib/roles.js";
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
const DEFAULT_USERS = USERS.map(({ username, name, role, password }) => ({
  username,
  name,
  role,
  password,
  email: "",
  isPermanent: username === "admin.utama",
}));

const normalizeUsers = (raw) => {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_USERS;
  const normalized = raw
    .filter((user) => user && typeof user === "object" && user.username)
    .map((user) => {
      return {
        ...user,
        password: user.password || "",
        email: user.email || "",
        isPermanent: user.username === "admin.utama" || Boolean(user.isPermanent),
      };
    });
  return normalized.length ? normalized : DEFAULT_USERS;
};

export function useTefaStore() {
  const [page, setPage] = useState("Dashboard");
  const [session, setSession] = useState(() => loadLocal("tefa-session", null));
  const [users, setUsers] = useState(() => normalizeUsers(loadLocal("tefa-users", DEFAULT_USERS)));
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
  const [deletedRecords, setDeletedRecords] = useState(() => loadLocal("tefa-deleted-records", []));
  const [notifPrefs, setNotifPrefs] = useState(() => loadLocal("tefa-notif-prefs", DEFAULT_NOTIF_PREFS));
  const [frekuensiOvr, setFrekuensiOvr] = useState(() => loadLocal("tefa-frekuensi-ovr", {}));
  const [peramalanCfg, setPeramalanCfg] = useState(() => loadLocal("tefa-peramalan-cfg", DEFAULT_PERAMALAN_CFG));
  const [apiStatus, setApiStatus] = useState("loading");
  const hydratedRef = useRef(false);
  const syncQueueRef = useRef(Promise.resolve());
  const [toast, setToast] = useState(null);

  const notify = (message, type = "success") => setToast({ message, type });

  // Semua penulisan ke Supabase dijalankan berurutan agar perubahan yang saling
  // bergantung (mis. buat produk lalu ubah BOM, setujui lalu tarik rencana)
  // tidak saling mendahului di server.
  const syncApi = (promiseFactory, label = "Menyimpan data ke Supabase") => {
    if (apiStatus !== "connected") return Promise.resolve();
    const actorAtEnqueue = getActor();
    const tokenAtEnqueue = session?.token || "";
    syncQueueRef.current = syncQueueRef.current
      .then(() => runAsActor(actorAtEnqueue, tokenAtEnqueue, promiseFactory))
      .catch(async (err) => {
        notify(`${label} gagal: ${err.message}`, "error");
        if (session?.token) {
          try {
            applyBootstrapState(await api.bootstrap());
          } catch (refreshError) {
            notify(`Gagal memuat ulang data dari server: ${refreshError.message}`, "error");
          }
        }
      });
    return syncQueueRef.current;
  };

  // Tunggu seluruh penulisan yang masih mengantre selesai. Dipakai sebelum aksi
  // langsung (mis. validasi/pemulihan hapus) yang bergantung pada data antrean.
  const flushSync = () => syncQueueRef.current;

  // Identitas pengguna aktif dikirim ke API agar setiap catatan/laporan
  // terhubung ke akun aslinya (bukan sekadar teks nama).
  const applyBootstrapState = (data) => {
    if (!data) return;
    if (data.params && typeof data.params === "object") setParams({ ...DEFAULTS, ...data.params });
    if (Array.isArray(data.products)) setProducts(data.products);
    if (Array.isArray(data.materials)) setMaterials(data.materials);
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
    if (Array.isArray(data.deletedRecords)) setDeletedRecords(data.deletedRecords);
    if (Array.isArray(data.users)) setUsers(normalizeUsers(data.users));
    if (data.notifPrefs && typeof data.notifPrefs === "object") setNotifPrefs(data.notifPrefs);
    if (data.frekuensiOvr && typeof data.frekuensiOvr === "object") setFrekuensiOvr(data.frekuensiOvr);
    if (data.peramalanCfg !== undefined) setPeramalanCfg(data.peramalanCfg || DEFAULT_PERAMALAN_CFG);
    hydratedRef.current = true;
  };

  useEffect(() => {
    setActor(session?.username || "");
    setSessionToken(session?.token || "");
  }, [session?.username, session?.token]);

  useEffect(() => {
    const handleExpiredSession = (event) => {
      if (!session?.token || event.detail?.token !== session.token) return;
      setSession(null);
      setActor("");
      setSessionToken("");
      setApiStatus("connected");
      notify("Sesi telah berakhir. Silakan masuk kembali.", "error");
    };
    window.addEventListener("tefa:session-expired", handleExpiredSession);
    return () => window.removeEventListener("tefa:session-expired", handleExpiredSession);
  }, [session?.token]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        await api.health();
        if (!active) return;

        if (session?.token) {
          setActor(session.username);
          setSessionToken(session.token);
          try {
            applyBootstrapState(await api.bootstrap());
          } catch (error) {
            if (error.status !== 401) throw error;
            setSession(null);
            setActor("");
            setSessionToken("");
            notify("Sesi telah berakhir. Silakan masuk kembali.", "error");
          }
        } else if (session) {
          setSession(null);
          setActor("");
          setSessionToken("");
        }
        if (active) setApiStatus("connected");
      } catch {
        if (active) {
          setSessionToken("");
          setApiStatus("offline");
        }
      }
    };
    initialize();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    saveLocal("tefa-params", params);
    if (!hydratedRef.current || apiStatus !== "connected" || roleId !== "utama") return undefined;
    const timer = setTimeout(() => {
      api.saveSetting("params", params, session?.name).catch((err) => notify("Gagal menyimpan parameter ke Supabase: " + err.message, "error"));
    }, 300);
    return () => clearTimeout(timer);
  }, [params, apiStatus, roleId]);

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
  useEffect(() => saveLocal("tefa-deleted-records", deletedRecords), [deletedRecords]);
  useEffect(() => saveLocal("tefa-users", users), [users]);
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
    // Log audit tidak bergantung pada antrean data; kirim paralel agar tidak
    // memperlambat penulisan data utama dan tetap membawa aktor yang benar.
    if (session?.token) {
      runAsActor(getActor(), session.token, () => api.createAuditLog(entry)).catch((err) => {
        notify(`Log aktivitas gagal: ${err.message}`, "error");
      });
    }
  };

  const guard = (perm, msg) => {
    if (can(roleId, perm)) return true;
    notify(msg || "Anda tidak memiliki izin untuk tindakan ini.", "error");
    logAudit("Akses ditolak", perm, true);
    return false;
  };

  const verifyAdminPassword = (password) => {
    if (!password || !session) return false;
    if (apiStatus === "connected") return true;
    const actor = users.find((item) => item.username === session.username);
    if (!actor || actor.role !== "utama") return false;
    const expected = actor.password || "";
    return expected !== "" && expected === password;
  };

  const createUser = async (values) => {
    if (!guard("audit.view", "Pengelolaan akun hanya untuk Admin Utama.")) return false;
    const username = String(values.username || "").trim().toLowerCase();
    const email = String(values.email || "").trim().toLowerCase();
    const name = String(values.name || "").trim();
    const password = String(values.password || "");
    if (!/^[a-z0-9._-]{3,32}$/.test(username) || username === "admin.utama") {
      notify("Username harus 3–32 karakter dan tidak boleh memakai username akun permanen.", "error");
      return false;
    }
    if (email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify("Masukkan alamat email yang valid (maksimal 191 karakter).", "error");
      return false;
    }
    if (!name || name.length > 120 || !ROLES[values.role]) {
      notify("Isi nama dan pilih peran akun yang valid.", "error");
      return false;
    }
    if (password.length < 8) {
      notify("Kata sandi harus memiliki minimal 8 karakter.", "error");
      return false;
    }
    if (!values.adminPassword || !session) {
      notify("Kata sandi Admin Utama diperlukan untuk mengelola akun.", "error");
      return false;
    }
    if (users.some((user) =>
      user.username.toLowerCase() === username ||
      user.email?.toLowerCase() === email ||
      user.username.toLowerCase() === email ||
      user.email?.toLowerCase() === username
    )) {
      notify("Username atau email sudah digunakan.", "error");
      return false;
    }
    let user;
    if (apiStatus === "connected") {
      try {
        const result = await api.createUser({
          username,
          email,
          name,
          role: values.role,
          password,
          adminUsername: session.username,
          adminPassword: values.adminPassword,
        });
        user = result.user;
      } catch (error) {
        if (error && error.status === 403) {
          notify("Kata sandi Admin Utama salah.", "error");
          return false;
        }
        notify(`Gagal menambahkan akun: ${error.message}`, "error");
        return false;
      }
    } else {
      if (!verifyAdminPassword(values.adminPassword)) {
        notify("Kata sandi Admin Utama salah.", "error");
        return false;
      }
      user = { username, email, name, role: values.role, password, isPermanent: false };
    }
    setUsers((prev) => [user, ...prev]);
    logAudit("Tambah akun pengguna", `${username} • ${getRole(values.role).label}`);
    notify(`Akun ${name} ditambahkan.`);
    return true;
  };

  const deleteUser = async (username, adminPassword) => {
    if (!guard("audit.view", "Pengelolaan akun hanya untuk Admin Utama.")) return false;
    const user = users.find((item) => item.username === username);
    if (!user) {
      notify("Akun tidak ditemukan.", "error");
      return false;
    }
    if (user.isPermanent || username === "admin.utama") {
      notify("Akun Admin Utama permanen tidak dapat dihapus.", "error");
      return false;
    }
    if (session && session.username === username) {
      notify("Akun yang sedang digunakan tidak dapat dihapus.", "error");
      return false;
    }
    if (!adminPassword || !session) {
      notify("Kata sandi Admin Utama diperlukan untuk mengelola akun.", "error");
      return false;
    }
    if (apiStatus === "connected") {
      try {
        await api.deleteUser(username, { adminUsername: session.username, adminPassword });
      } catch (error) {
        if (error && error.status === 403) {
          notify("Kata sandi Admin Utama salah.", "error");
          return false;
        }
        notify(`Gagal menghapus akun: ${error.message}`, "error");
        return false;
      }
    } else if (!verifyAdminPassword(adminPassword)) {
      notify("Kata sandi Admin Utama salah.", "error");
      return false;
    }
    setUsers((prev) => prev.filter((item) => item.username !== username));
    logAudit("Hapus akun pengguna", `${username} • ${getRole(user.role).label}`);
    notify(`Akun ${user.name} dihapus.`);
    return true;
  };

  const setParam = (k, v) => {
    if (!guard("plan.simulate", "Parameter hanya dapat diubah Admin Utama.")) return;
    setParams((p) => ({ ...p, [k]: v }));
  };

  const updateNotifPrefs = (updater) => {
    setNotifPrefs((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      syncApi(() => api.saveSetting("notif_prefs", next, who), "Preferensi notifikasi");
      return next;
    });
  };

  const updateFrekuensiOvr = (next) => {
    setFrekuensiOvr(next);
    syncApi(() => api.saveSetting("frekuensi_ovr", next, who), "Simulasi frekuensi");
  };

  const updatePeramalanCfg = (next) => {
    setPeramalanCfg(next);
    syncApi(() => api.saveSetting("peramalan_cfg", next, who), "Konfigurasi peramalan");
  };

  const login = async (u) => {
    const applyLogin = (userObj) => {
      setActor(userObj.username);
      setSessionToken(userObj.token || "");
      setSession({
        username: userObj.username,
        role: userObj.role,
        name: userObj.name,
        token: userObj.token || "",
      });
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
      if (userObj.token) {
        runAsActor(userObj.username, userObj.token, () => api.createAuditLog(entry)).catch((err) => {
          notify(`Audit login gagal: ${err.message}`, "error");
        });
      }
    };

    if (apiStatus === "loading") {
      notify("Sistem sedang memeriksa koneksi. Coba masuk kembali sebentar lagi.", "error");
      return false;
    }

    if (apiStatus === "connected") {
      try {
        const result = await api.login({ username: u.username, password: u.password });
        const user = result.user || u;
        if (!user.token) throw new Error("Server tidak mengembalikan sesi login.");
        setActor(user.username);
        setSessionToken(user.token);
        applyBootstrapState(await api.bootstrap());
        applyLogin(user);
        return true;
      } catch (error) {
        setActor("");
        setSessionToken("");
        if (error && error.status === 401) {
          notify("Username/email atau kata sandi salah.", "error");
        } else {
          notify("Gagal login ke server: " + error.message, "error");
        }
        return false;
      }
    }
    const identifier = String(u.username || "").trim().toLowerCase();
    const password = String(u.password || "");
    const storedUser = users.find((user) =>
      user.username.toLowerCase() === identifier ||
      (user.email && user.email.toLowerCase() === identifier)
    );
    const expectedPassword = storedUser?.password || "";
    const authenticatedUser = storedUser && expectedPassword && expectedPassword === password ? storedUser : null;
    if (!authenticatedUser) {
      notify("Username/email atau kata sandi salah.", "error");
      return false;
    }
    applyLogin(authenticatedUser);
    return true;
  };

  const logout = () => {
    logAudit("Logout", session ? session.username : "");
    setSession(null);
    setActor("");
    setSessionToken("");
    setPage("Dashboard");
  };

  const reset = () => {
    if (!guard("settings.manage", "Reset data hanya untuk Admin Utama.")) return;
    if (apiStatus === "connected") {
      // Tunggu seluruh penulisan yang masih mengantre selesai sebelum reset,
      // agar tidak ada perubahan lama yang tiba di server setelah reset.
      syncQueueRef.current = syncQueueRef.current
        .then(() => api.resetAll())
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
          setDeletedRecords(data.deletedRecords || []);
          if (data.notifPrefs) setNotifPrefs(data.notifPrefs);
          if (data.frekuensiOvr) setFrekuensiOvr(data.frekuensiOvr);
          if (data.peramalanCfg) setPeramalanCfg(data.peramalanCfg);
          if (Array.isArray(data.users)) setUsers(normalizeUsers(data.users));
          notify("Data simulasi, stok, produksi, penjualan, dan pesanan dikembalikan ke awal (Supabase).");
        })
        .catch((err) => notify("Gagal reset data Supabase: " + err.message, "error"));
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
    setDeletedRecords([]);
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
    users, createUser, deleteUser, verifyAdminPassword,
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
    deletedRecords, setDeletedRecords,
    notifPrefs, updateNotifPrefs,
    frekuensiOvr, updateFrekuensiOvr,
    peramalanCfg, updatePeramalanCfg,
    apiStatus,
    toast, setToast, notify,
    syncApi, flushSync, guard, logAudit,
    login, logout, reset,
  };
}
