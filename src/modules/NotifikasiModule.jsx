import React, { useState, useMemo } from "react";
import Icon from "../components/Icon.jsx";
import { buildNotifications } from "../lib/notifications.js";

const FILTERS = [
  { id: "all", label: "Semua" },
  { id: "warn", label: "Perlu Tindakan" },
  { id: "info", label: "Info Aktif" },
  { id: "ok", label: "Aman / Optimal" },
];

const TONE_META = {
  warn: { label: "Perlu Tindakan", chip: "warn" },
  info: { label: "Info", chip: "info" },
  ok: { label: "Aman", chip: "ok" },
};

export default function NotifikasiModule({
  roleId = "utama",
  res,
  materials = [],
  coverage = {},
  requests = [],
  orders = [],
  stokJadi = {},
  pendingDeleteCount = 0,
  canSettings = false,
  go,
}) {
  const [filter, setFilter] = useState("all");

  const items = useMemo(
    () =>
      buildNotifications({
        roleId,
        res,
        materials,
        coverage,
        requests,
        orders,
        stokJadi,
        pendingDeleteCount,
      }),
    [roleId, res, materials, coverage, requests, orders, stokJadi, pendingDeleteCount]
  );

  const counts = useMemo(
    () => ({
      all: items.length,
      warn: items.filter((i) => i.tone === "warn").length,
      info: items.filter((i) => i.tone === "info").length,
      ok: items.filter((i) => i.tone === "ok").length,
    }),
    [items]
  );

  const filtered = filter === "all" ? items : items.filter((i) => i.tone === filter);

  return (
    <>
      <div className="module-grid four">
        <div className="card metric-card">
          <div className="metric-label">Total Notifikasi</div>
          <div className="metric-value">{counts.all}</div>
          <div className="metric-note">Info aktif untuk peran Anda</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Perlu Tindakan</div>
          <div className="metric-value" style={{ color: counts.warn > 0 ? "var(--amber-text, #B45309)" : "var(--green-text)" }}>{counts.warn}</div>
          <div className="metric-note">Peringatan atau validasi</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Info Aktif</div>
          <div className="metric-value">{counts.info}</div>
          <div className="metric-note">Pesanan dan pengajuan</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Status Aman</div>
          <div className="metric-value" style={{ color: "var(--green-text)" }}>{counts.ok}</div>
          <div className="metric-note">Kondisi optimal / siap</div>
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Daftar Semua Notifikasi</h3>
            <p>Klik tombol Buka pada notifikasi untuk langsung menuju halaman terkait.</p>
          </div>
          <div className="preset-row" style={{ margin: 0 }}>
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={"pill" + (filter === f.id ? " active" : "")}
                style={
                  filter === f.id
                    ? { background: "var(--green-dark)", color: "#fff", borderColor: "var(--green-dark)" }
                    : undefined
                }
                onClick={() => setFilter(f.id)}
              >
                {f.label} ({counts[f.id]})
              </button>
            ))}
          </div>
        </div>

        <div className="module-list">
          {filtered.length === 0 ? (
            <div className="formula" style={{ marginTop: 0 }}>
              Tidak ada notifikasi pada kategori <b>{FILTERS.find((f) => f.id === filter)?.label}</b>.
            </div>
          ) : (
            filtered.map((item) => {
              const meta = TONE_META[item.tone] || TONE_META.info;
              return (
                <div className="module-list-row" key={item.id}>
                  <span className={"notification-icon " + item.tone}>
                    <Icon name={item.icon} size={16} />
                  </span>
                  <div className="row-main">
                    <strong style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {item.title}
                      <span className={"chip-status " + meta.chip} style={{ fontSize: 10, padding: "2px 8px" }}>
                        <span className="dot"></span>
                        {meta.label}
                      </span>
                    </strong>
                    <span>{item.extra ? `${item.detail} Daftar: ${item.extra}.` : item.detail}</span>
                    <small style={{ color: "var(--muted)" }}>
                      {item.category} • {item.time}
                    </small>
                  </div>
                  <div className="row-end">
                    {go && (
                      <button type="button" className="pill" onClick={() => go(item.target)}>
                        Buka <Icon name="arrowR" size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="card">
        <div className="module-card-title">
          <div>
            <h3>Tindakan Lanjutan</h3>
            <p>Pelajari alur kerja peran Anda atau sesuaikan preferensi notifikasi di pengaturan.</p>
          </div>
          <div className="module-actions">
            {canSettings && go && (
              <button type="button" className="pill" onClick={() => go("Pengaturan")}>
                <Icon name="gear" size={14} /> Pengaturan Notifikasi
              </button>
            )}
            {go && (
              <button type="button" className="primary-btn" onClick={() => go("Bantuan")}>
                <Icon name="help" size={14} /> Buka Panduan
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
