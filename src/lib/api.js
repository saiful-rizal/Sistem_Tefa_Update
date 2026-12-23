const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
let actorUsername = "";
let sessionToken = "";

export function setActor(username) {
  actorUsername = String(username || "").trim().toLowerCase();
}

export function setSessionToken(token) {
  sessionToken = String(token || "");
}

export function getActor() {
  return actorUsername;
}

export function runAsActor(username, token, fn) {
  const previous = actorUsername;
  const previousToken = sessionToken;
  setActor(username);
  setSessionToken(token);
  try {
    return fn();
  } finally {
    actorUsername = previous;
    sessionToken = previousToken;
  }
}

async function request(path, { headers: extraHeaders, ...options } = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(extraHeaders || {}),
    ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
  };
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message = (data && data.error) || `HTTP ${res.status} pada ${path}`;
    if (res.status === 401 && sessionToken && path !== "/api/auth/login") {
      window.dispatchEvent(new CustomEvent("tefa:session-expired", {
        detail: { token: sessionToken },
      }));
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request("/api/health"),
  bootstrap: () => request("/api/bootstrap"),
  login: (payload) =>
    request("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  verifyAdminPassword: (payload) =>
    request("/api/auth/verify-admin", { method: "POST", body: JSON.stringify(payload) }),
  createUser: (payload) =>
    request("/api/users", { method: "POST", body: JSON.stringify(payload) }),
  deleteUser: (username, payload) =>
    request(`/api/users/${encodeURIComponent(username)}`, {
      method: "DELETE",
      body: JSON.stringify(payload),
    }),
  saveSetting: (key, value, by) =>
    request(`/api/settings/${encodeURIComponent(key)}`, {
      method: "PUT",
      body: JSON.stringify({ value, by }),
    }),
  createProduct: (product) =>
    request("/api/products", { method: "POST", body: JSON.stringify(product) }),
  updateProduct: (id, patch) =>
    request(`/api/products/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  createMaterial: (material, initialLog = null) =>
    request("/api/materials", {
      method: "POST",
      body: JSON.stringify({ material, initialLog }),
    }),
  updateMaterial: (id, patch) =>
    request(`/api/materials/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteMaterial: (id) =>
    request(`/api/materials/${encodeURIComponent(id)}`, { method: "DELETE" }),
  createStockLog: (log, newStock) =>
    request("/api/stock-logs", {
      method: "POST",
      body: JSON.stringify({ log, newStock }),
    }),
  createOrder: (order) =>
    request("/api/orders", { method: "POST", body: JSON.stringify(order) }),
  updateOrderStatus: (id, status, st, updatedBy) =>
    request(`/api/orders/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ status, st, updatedBy }),
    }),
  createProductionReport: (payload) =>
    request("/api/production-reports", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createSale: (payload) =>
    request("/api/sales", { method: "POST", body: JSON.stringify(payload) }),
  discardExpired: (payload) =>
    request("/api/waste/discard-expired", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createTransaction: (payload) =>
    request("/api/transactions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  startRun: (payload) =>
    request("/api/production-runs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateRun: (id, payload) =>
    request(`/api/production-runs/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createPurchaseRequest: (req) =>
    request("/api/purchase-requests", {
      method: "POST",
      body: JSON.stringify(req),
    }),
  decidePurchaseRequest: (id, status, decidedBy) =>
    request(`/api/purchase-requests/${encodeURIComponent(id)}/decide`, {
      method: "PATCH",
      body: JSON.stringify({ status, decidedBy }),
    }),
  receivePurchaseRequest: (id, payload) =>
    request(`/api/purchase-requests/${encodeURIComponent(id)}/receive`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createDeleteRequest: (dr) =>
    request("/api/delete-requests", {
      method: "POST",
      body: JSON.stringify(dr),
    }),
  validateDeleteRequest: (id, payload) =>
    request(`/api/delete-requests/${encodeURIComponent(id)}/validate`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  hardDeleteRecord: (targetType, targetId, payload) =>
    request(
      `/api/records/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`,
      {
        method: "DELETE",
        body: JSON.stringify(payload),
      }
    ),
  restoreDeletedRecord: (id, payload) =>
    request(`/api/delete-archive/${encodeURIComponent(id)}/restore`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  createAuditLog: (entry) =>
    request("/api/audit-logs", {
      method: "POST",
      body: JSON.stringify(entry),
    }),
  resetAll: () => request("/api/reset", { method: "POST" }),
};
