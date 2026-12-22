import React, { useState, useEffect } from "react";
import Icon from "./Icon.jsx";

export default function ConfirmModal({
  title,
  message,
  details = [],
  tone = "primary",
  icon,
  confirmLabel = "Ya, Lanjutkan",
  cancelLabel = "Batal",
  requireReason = false,
  reasonLabel = "Alasan (opsional)",
  reasonPlaceholder = "Contoh: salah input jumlah atau data ganda",
  requirePassword = false,
  passwordLabel = "Kata sandi Admin Utama",
  note,
  onConfirm,
  onCancel,
}) {
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const iconName = icon || (tone === "danger" ? "trash" : tone === "warn" ? "alert" : "check");

  return (
    <div className="modal-backdrop" onMouseDown={onCancel}>
      <div className="help-modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className={"modal-title-icon tone-" + tone}>
            <Icon name={iconName} size={20} />
          </div>
          <div>
            <h2 id="confirm-title">{title}</h2>
            {message && <p>{message}</p>}
          </div>
          <button type="button" className="modal-close" onClick={onCancel} aria-label="Tutup">×</button>
        </div>

        <div className="confirm-body">
          {details.length > 0 && (
            <div className="confirm-details">
              {details.map(([label, val], idx) => (
                <div className="confirm-detail-row" key={idx}>
                  <span>{label}</span>
                  <b>{val}</b>
                </div>
              ))}
            </div>
          )}

          {note && (
            <div className={"confirm-note tone-" + tone}>
              <Icon name={tone === "danger" ? "alert" : "shield"} size={16} />
              <span>{note}</span>
            </div>
          )}

          {requireReason && (
            <div className="gudang-form" style={{ marginTop: 12 }}>
              <div>
                <label>{reasonLabel}</label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={reasonPlaceholder}
                  autoFocus
                />
              </div>
            </div>
          )}
          {requirePassword && (
            <div className="gudang-form" style={{ marginTop: 12 }}>
              <div>
                <label>{passwordLabel}</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                  required
                />
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer confirm-footer">
          <button type="button" className="pill" onClick={onCancel}>{cancelLabel}</button>
          <button
            type="button"
            className={"primary-btn confirm-btn-" + tone}
            disabled={requirePassword && !password}
            onClick={() => onConfirm(reason.trim(), password)}
          >
            <Icon name={iconName} size={15} /> {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
