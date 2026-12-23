import { api } from "../lib/api.js";
import { can } from "../lib/roles.js";
import { batchInfo, deductBatchesFifo, localYmd } from "../lib/stokjadi.js";

const PRODUCT_CHOICES = [
  { name: "Roti Manis", tint: "#FDE8E8" },
  { name: "Roti Tawar", tint: "#EAF1FE" },
  { name: "Roti Kering (Bagelan)", tint: "#FEF3E2" },
  { name: "Snack Box Kampus", tint: "#E7F6EE" },
];

const ORDER_STATUS_CLASS = {
  Menunggu: "wait",
  Diproses: "process",
  Selesai: "done",
  Dibatalkan: "err",
};

export function useSalesActions(store) {
  const {
    roleId, role, who, session, apiStatus,
    products,
    orders, setOrders,
    batches, setBatches,
    setSales,
    setWaste,
    trx, setTrx,
    logs, setLogs,
    realisasi, setRealisasi,
    runs, setRuns,
    requests, setRequests,
    deleteRequests, setDeleteRequests,
    deletedRecords, setDeletedRecords,
    notify, guard, logAudit, syncApi, verifyAdminPassword,
  } = store;

  const checkAdminPassword = (adminPassword, message) => {
    if (!adminPassword) {
      notify(message, "error");
      return false;
    }
    if (!verifyAdminPassword(adminPassword)) {
      notify("Kata sandi Admin Utama salah.", "error");
      return false;
    }
    return true;
  };

  // Verifikasi cepat ke server sebelum aksi admin langsung. Ini memastikan kata
  // sandi salah langsung ditolak tanpa menunggu antrean sinkronisasi.
  const verifyAdminOnline = async (adminPassword) => {
    if (apiStatus !== "connected") return true;
    try {
      await api.verifyAdminPassword({ adminUsername: session.username, adminPassword });
      return true;
    } catch (error) {
      if (error && error.status === 403) {
        notify("Kata sandi Admin Utama salah.", "error");
      } else {
        notify(`Verifikasi kata sandi gagal: ${error.message}`, "error");
      }
      return false;
    }
  };

  const recordCollections = {
    order: orders,
    realisasi,
    run: runs,
    log: logs,
    request: requests,
  };
  const performHardDelete = (targetType, targetId) => {
    const setters = {
      order: setOrders,
      realisasi: setRealisasi,
      run: setRuns,
      log: setLogs,
      request: setRequests,
    };
    const setter = setters[targetType];
    if (setter) setter((prev) => prev.filter((x) => x.id !== targetId));
  };

  const getTargetRecord = (targetType, targetId) =>
    (recordCollections[targetType] || []).find((record) => record.id === targetId);

  const addDeletedRecord = ({ id, requestId, targetType, targetLabel, targetId, summary, reason, requestedBy, requestedRole, deletedBy, deletedAt, data }) => {
    setDeletedRecords((prev) => [
      {
        id,
        requestId: requestId || null,
        targetType,
        targetLabel,
        targetId,
        summary,
        reason: reason || "",
        requestedBy,
        requestedRole,
        deletedBy,
        deletedAt,
        data,
        restoredBy: null,
        restoredAt: null,
      },
      ...prev,
    ].slice(0, 500));
  };

  const requestOrDelete = async ({ targetType, targetLabel, targetId, summary, reason, adminPassword }) => {
    if (!guard("data.delete.request", "Anda tidak memiliki izin untuk menghapus data ini.")) return false;
    if (can(roleId, "data.delete.validate")) {
      if (!checkAdminPassword(adminPassword, "Konfirmasi kata sandi Admin Utama diperlukan untuk menghapus data.")) return false;
      const target = getTargetRecord(targetType, targetId);
      if (!target) {
        notify("Item tidak ditemukan; penghapusan dibatalkan.", "error");
        return false;
      }
      if (!(await verifyAdminOnline(adminPassword))) return false;
      const decidedAt = new Date().toISOString();
      const archiveId = "ARC" + Date.now() + Math.floor(Math.random() * 1000);
      if (apiStatus === "connected") {
        syncApi(
          () =>
            api.hardDeleteRecord(targetType, targetId, {
              archiveId, targetLabel, summary, reason, requestedBy: who, requestedRole: role.label,
              decidedAt, adminUsername: session.username, adminPassword,
            }),
          "Hapus data"
        );
      }
      addDeletedRecord({
        id: archiveId,
        targetType,
        targetLabel,
        targetId,
        summary,
        reason,
        requestedBy: who,
        requestedRole: role.label,
        deletedBy: who,
        deletedAt: decidedAt,
        data: target,
      });
      performHardDelete(targetType, targetId);
      setDeleteRequests((prev) =>
        prev.map((dr) =>
          dr.targetType === targetType && dr.targetId === targetId && dr.status === "Menunggu"
            ? { ...dr, status: "Disetujui", decidedBy: who, decidedAt }
            : dr
        )
      );
      logAudit("Data dihapus dan diarsipkan", `${targetLabel}: ${summary}`);
      notify(`${targetLabel} dihapus dan disimpan di arsip; Admin Utama dapat memulihkannya.`);
      return true;
    }

    const alreadyPending = deleteRequests.some(
      (dr) => dr.targetType === targetType && dr.targetId === targetId && dr.status === "Menunggu"
    );
    if (alreadyPending) {
      notify("Permintaan hapus untuk data ini sudah dikirim dan menunggu validasi Admin Utama.", "error");
      return false;
    }

    const req = {
      id: "DEL" + Date.now() + Math.floor(Math.random() * 90),
      targetType,
      targetLabel,
      targetId,
      summary,
      reason: reason || "Dihapus oleh " + who,
      requestedBy: who,
      requestedRole: role.label,
      requestedAt: new Date().toISOString(),
      status: "Menunggu",
      decidedBy: null,
      decidedAt: null,
    };
    setDeleteRequests((prev) => [req, ...prev].slice(0, 200));
    syncApi(() => api.createDeleteRequest(req), "Permintaan hapus");
    logAudit("Ajukan hapus data", `${targetLabel}: ${summary}${reason ? ` (${reason})` : ""}`);
    notify("Permintaan hapus dikirim ke Admin Utama. Data belum terhapus sebelum divalidasi.");
    return true;
  };

  const validateDeleteRequest = async (deleteReqId, approve, adminPassword) => {
    if (!guard("data.delete.validate", "Hanya Admin Utama yang dapat memvalidasi penghapusan data.")) return false;
    if (!checkAdminPassword(adminPassword, "Konfirmasi kata sandi Admin Utama diperlukan untuk memvalidasi penghapusan.")) return false;
    const dr = deleteRequests.find((x) => x.id === deleteReqId);
    if (!dr || dr.status !== "Menunggu") return false;
    if (!(await verifyAdminOnline(adminPassword))) return false;
    const decidedAt = new Date().toISOString();
    let target;
    if (approve) {
      target = getTargetRecord(dr.targetType, dr.targetId);
      if (!target) {
        notify("Item yang diajukan tidak ditemukan; permintaan belum disetujui.", "error");
        return false;
      }
    }
    if (apiStatus === "connected") {
      // Antrean FIFO memastikan permintaan hapus sudah tersimpan sebelum divalidasi.
      syncApi(
        () =>
          api.validateDeleteRequest(deleteReqId, {
            approve,
            decidedAt,
            adminUsername: session.username,
            adminPassword,
          }),
        "Validasi hapus"
      );
    }
    if (approve) {
      addDeletedRecord({
        id: dr.id,
        requestId: dr.id,
        targetType: dr.targetType,
        targetLabel: dr.targetLabel,
        targetId: dr.targetId,
        summary: dr.summary,
        reason: dr.reason,
        requestedBy: dr.requestedBy,
        requestedRole: dr.requestedRole,
        deletedBy: who,
        deletedAt: decidedAt,
        data: target,
      });
      performHardDelete(dr.targetType, dr.targetId);
    }
    setDeleteRequests((prev) =>
      prev.map((x) =>
        x.id === deleteReqId
          ? { ...x, status: approve ? "Disetujui" : "Ditolak", decidedBy: who, decidedAt }
          : x
      )
    );
    logAudit(approve ? "Validasi hapus disetujui" : "Validasi hapus ditolak", `${dr.targetLabel}: ${dr.summary}`);
    notify(approve ? `Divalidasi: ${dr.targetLabel} dihapus dan disimpan di arsip.` : `Penghapusan ditolak. Data ${dr.targetLabel} tetap dipertahankan.`);
    return true;
  };

  const restoreDeletedRecord = async (archiveId, adminPassword) => {
    if (!guard("data.delete.validate", "Hanya Admin Utama yang dapat memulihkan data.")) return false;
    if (!checkAdminPassword(adminPassword, "Konfirmasi kata sandi Admin Utama diperlukan untuk memulihkan data.")) return false;
    const archived = deletedRecords.find((record) => record.id === archiveId);
    if (!archived || archived.restoredAt) {
      notify("Arsip tidak ditemukan atau item sudah dipulihkan.", "error");
      return false;
    }
    const collection = recordCollections[archived.targetType];
    const setters = {
      order: setOrders,
      realisasi: setRealisasi,
      run: setRuns,
      log: setLogs,
      request: setRequests,
    };
    const setter = setters[archived.targetType];
    if (!collection || !setter || !archived.data) {
      notify("Data arsip tidak lengkap dan tidak dapat dipulihkan.", "error");
      return false;
    }
    if (collection.some((record) => record.id === archived.targetId)) {
      notify("Item dengan ID yang sama sudah ada; data tidak ditimpa.", "error");
      return false;
    }
    if (!(await verifyAdminOnline(adminPassword))) return false;

    const restoredAt = new Date().toISOString();
    if (apiStatus === "connected") {
      syncApi(
        () =>
          api.restoreDeletedRecord(archiveId, {
            restoredAt,
            adminUsername: session.username,
            adminPassword,
          }),
        "Pemulihan data"
      );
    }
    setter((prev) => [archived.data, ...prev]);
    setDeletedRecords((prev) => prev.map((record) =>
      record.id === archiveId ? { ...record, restoredBy: who, restoredAt } : record
    ));
    if (archived.requestId) {
      setDeleteRequests((prev) => prev.map((request) =>
        request.id === archived.requestId
          ? { ...request, status: "Dipulihkan", restoredBy: who, restoredAt }
          : request
      ));
    }
    logAudit("Data dipulihkan", `${archived.targetLabel}: ${archived.summary}`);
    notify(`${archived.targetLabel} berhasil dipulihkan oleh ${who}.`);
    return true;
  };

  const addOrder = ({ product, qty, kind, deadline, note, paymentMethod = "Tunai", recordingMethod = "Manual" }) => {
    if (!guard("order.create")) return false;
    const jumlah = Number(qty);
    if (!product || !(jumlah > 0)) {
      notify("Pilih produk dan isi jumlah lebih dari nol.", "error");
      return false;
    }
    const choice = PRODUCT_CHOICES.find((p) => p.name === product) || PRODUCT_CHOICES[0];
    const id = "ORD-" + String(orders.length + 1).padStart(3, "0") + "-" + String(Date.now()).slice(-4);
    const baru = {
      id,
      act: product,
      emoji: "",
      tint: choice.tint,
      sub: kind === "Khusus" ? "Pesanan Khusus" : "Produksi Rutin",
      deadline: deadline || "Segera",
      qty: jumlah,
      status: "Menunggu",
      st: "wait",
      note: note || "",
      paymentMethod,
      recordingMethod,
      by: who,
    };
    setOrders((prev) => [baru, ...prev].slice(0, 100));
    syncApi(() => api.createOrder(baru), "Pesanan baru");
    logAudit("Pesanan baru", `${id} ${choice.name} ${jumlah} unit`);
    notify(`Pesanan ${choice.name} ${jumlah} unit tercatat.`);
    return true;
  };

  const updateOrderStatus = (id, status) => {
    if (!guard("order.create")) return false;
    if (!ORDER_STATUS_CLASS[status]) {
      notify("Status pesanan tidak valid.", "error");
      return false;
    }
    const order = orders.find((item) => item.id === id);
    if (!order) {
      notify("Pesanan tidak ditemukan.", "error");
      return false;
    }
    if (order.status === status) return true;
    const st = ORDER_STATUS_CLASS[status];
    setOrders((prev) => prev.map((item) => (item.id === id ? { ...item, status, st } : item)));
    syncApi(() => api.updateOrderStatus(id, status, st, who), "Update status pesanan");
    logAudit("Ubah status pesanan", `${id}: ${order.status} → ${status}`);
    notify(`Status ${id} diperbarui menjadi ${status}.`);
    return true;
  };

  const recordSale = ({ productId, qty }) => {
    if (!guard("sales.record")) return false;
    const q = Math.floor(Number(qty));
    const p = products.find((x) => x.id === productId);
    if (!p || !(q > 0)) {
      notify("Pilih produk dan isi jumlah terjual.", "error");
      return false;
    }
    const today = localYmd();
    const usable = batches.filter((b) => b.productId === productId && b.remaining > 0 && !batchInfo(b, p, today).expired);
    const avail = usable.reduce((s, b) => s + b.remaining, 0);
    if (q > avail) {
      notify(`Stok siap jual ${p.name} hanya ${avail} pcs. Catat hasil produksi dulu bila belum.`, "error");
      return false;
    }
    const { batchUpdates, nextBatches } = deductBatchesFifo(batches, products, [{ productId, qty: q }], today);
    const sale = { id: "SAL" + Date.now(), date: today, productId, qty: q, by: who };
    setBatches(nextBatches);
    setSales((prev) => [sale, ...prev].slice(0, 500));
    syncApi(() => api.createSale({ sale, batchUpdates }), "Penjualan");
    logAudit("Penjualan", `${p.name} ${q}`);
    notify(`Penjualan ${q} pcs ${p.name} tercatat.`);
    return true;
  };

  const discardExpired = () => {
    if (!guard("sales.record")) return;
    const today = localYmd();
    const exp = batches.filter((b) => b.remaining > 0 && batchInfo(b, products.find((p) => p.id === b.productId), today).expired);
    if (!exp.length) return notify("Tidak ada roti kedaluwarsa.", "error");
    const wasteEntries = exp.map((b) => ({ id: "WST" + Date.now() + b.id, date: today, productId: b.productId, qty: b.remaining, by: who, batchId: b.id }));
    const batchIds = exp.map((b) => b.id);
    setWaste((prev) => [...wasteEntries, ...prev].slice(0, 300));
    setBatches((prev) => prev.map((b) => (exp.some((e) => e.id === b.id) ? { ...b, remaining: 0 } : b)));
    syncApi(() => api.discardExpired({ wasteEntries, batchIds }), "Roti dibuang");
    logAudit("Roti dibuang", exp.reduce((s, b) => s + b.remaining, 0) + " pcs");
    notify("Roti kedaluwarsa dicatat sudah dibuang.");
  };

  const checkout = ({ items, method, paid, ref }) => {
    if (!guard("pos.sell", "Hanya Kasir yang dapat mencatat transaksi penjualan.")) return null;
    const lines = (items || []).map((it) => ({ ...it, qty: Math.floor(Number(it.qty)) })).filter((it) => it.qty > 0);
    if (!lines.length) {
      notify("Keranjang masih kosong. Pilih produk dulu.", "error");
      return null;
    }
    const detail = lines.map((it) => {
      const p = products.find((x) => x.id === it.productId);
      return p ? { productId: p.id, name: p.name, qty: it.qty, price: p.price } : null;
    });
    if (detail.some((d) => !d)) {
      notify("Ada produk yang tidak dikenal.", "error");
      return null;
    }
    const total = detail.reduce((s, d) => s + d.qty * d.price, 0);
    const bayar = method === "Tunai" ? Number(paid) || 0 : total;
    if (method === "Tunai" && bayar < total) {
      notify("Uang yang diterima kurang dari total belanja.", "error");
      return null;
    }
    if (method === "Transfer" && !String(ref || "").trim()) {
      notify("Isi nomor referensi / nama pengirim transfer.", "error");
      return null;
    }

    const today = localYmd();
    const { short, batchUpdates, nextBatches } = deductBatchesFifo(batches, products, detail, today);
    if (batchUpdates.length) setBatches(nextBatches);

    const seq = trx.filter((t) => t.date === today).length + 1;
    const rec = {
      id: "TRX-" + today.replace(/-/g, "") + "-" + String(seq).padStart(3, "0"),
      date: today,
      ts: new Date().toISOString(),
      items: detail,
      total,
      method,
      paid: bayar,
      change: Math.max(0, bayar - total),
      ref: String(ref || "").trim(),
      by: who,
      noStock: Object.keys(short).length > 0,
    };
    const salesEntries = detail.map((d, i) => ({
      id: "SAL" + Date.now() + i,
      date: today,
      productId: d.productId,
      qty: d.qty,
      by: who,
      trxId: rec.id,
    }));
    setTrx((prev) => [rec, ...prev].slice(0, 1000));
    setSales((prev) => [...salesEntries, ...prev].slice(0, 1000));
    syncApi(() => api.createTransaction({ trx: rec, salesEntries, batchUpdates }), "Transaksi kasir");
    logAudit("Transaksi kasir", `${rec.id} • ${method} • Rp ${total}`);
    notify(`Transaksi ${rec.id} berhasil: Rp ${total.toLocaleString("id-ID")} (${method}).`);
    return rec;
  };

  return {
    requestOrDelete,
    validateDeleteRequest,
    restoreDeletedRecord,
    addOrder,
    updateOrderStatus,
    recordSale,
    discardExpired,
    checkout,
  };
}
