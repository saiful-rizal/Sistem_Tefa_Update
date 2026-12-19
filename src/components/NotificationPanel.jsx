import React from "react";
import Icon from "./Icon.jsx";
import { buildNotifications } from "../lib/notifications.js";

export default function NotificationPanel({
  onClose,
  onAction,
  roleId = "utama",
  res,
  materials = [],
  coverage = {},
  requests = [],
  orders = [],
  stokJadi = {},
  pendingDeleteCount = 0,
}) {
  const items = buildNotifications({
    roleId,
    res,
    materials,
    coverage,
    requests,
    orders,
    stokJadi,
    pendingDeleteCount,
  });

  return (
    <div className="notification-panel" role="dialog" aria-label="Notifikasi">
      <div className="notification-head">
        <div>
          <strong>Notifikasi</strong>
          <span>{items.length} info untuk Anda</span>
        </div>
        <button type="button" className="text-btn" onClick={onClose}>
          Tutup
        </button>
      </div>
      {items.map((item) => (
        <button
          type="button"
          className="notification-item"
          key={item.id || item.title}
          onClick={() => onAction(item.target)}
        >
          <span className={"notification-icon " + item.tone}>
            <Icon name={item.icon} size={15} />
          </span>
          <span className="notification-copy">
            <strong>{item.title}</strong>
            <span>{item.detail}</span>
            <small>{item.time}</small>
          </span>
          <Icon name="arrowR" size={14} />
        </button>
      ))}
      <button
        type="button"
        className="notification-footer"
        onClick={() => {
          onClose();
          onAction("Notifikasi");
        }}
      >
        Lihat semua notifikasi <Icon name="arrowR" size={14} />
      </button>
    </div>
  );
}
