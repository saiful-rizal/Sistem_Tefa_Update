import React, { useState, useEffect } from "react";
import Icon from "./Icon.jsx";

export default function StepModal({
  title,
  desc,
  icon = "plus",
  steps = [],
  initialStep = 0,
  submitLabel = "Simpan & Tampilkan Hasil",
  submitIcon = "check",
  submitDisabled = false,
  width = 720,
  onSubmit,
  onClose,
}) {
  const [step, setStep] = useState(() => Math.max(0, Math.min(initialStep, Math.max(0, steps.length - 1))));
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const total = steps.length;
  const current = steps[step] || { title: "", content: null, valid: true };
  const isLast = step >= total - 1;

  const tryGoTo = (targetIdx) => {
    if (targetIdx === step || targetIdx < 0 || targetIdx >= total) return;
    if (targetIdx < step) {
      setErrorMsg("");
      setStep(targetIdx);
      return;
    }
    for (let i = step; i < targetIdx; i++) {
      if (steps[i] && steps[i].valid === false) {
        setStep(i);
        setErrorMsg(steps[i].invalidMsg || "Lengkapi data pada langkah ini terlebih dahulu.");
        return;
      }
    }
    setErrorMsg("");
    setStep(targetIdx);
  };

  const handleNext = () => {
    if (current.valid === false) {
      setErrorMsg(current.invalidMsg || "Lengkapi data pada langkah ini terlebih dahulu.");
      return;
    }
    setErrorMsg("");
    if (isLast) {
      if (!submitDisabled && onSubmit) onSubmit();
    } else {
      setStep((s) => Math.min(total - 1, s + 1));
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleNext();
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="help-modal step-modal"
        style={{ width: `min(${width}px, 100%)` }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="step-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div className="modal-title-icon"><Icon name={icon} size={19} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="step-modal-title">{title}</h2>
            {desc && <p>{desc}</p>}
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Tutup">×</button>
        </div>

        <div className="step-modal-bar" role="tablist" aria-label="Langkah input">
          {steps.map((s, idx) => {
            const state = idx === step ? "active" : idx < step ? "done" : "todo";
            return (
              <React.Fragment key={idx}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={idx === step}
                  className={"step-pill " + state}
                  onClick={() => tryGoTo(idx)}
                >
                  <span className="step-pill-num">{idx + 1}</span>
                  <span className="step-pill-copy">
                    <small>Langkah {idx + 1}</small>
                    <b>{s.title}</b>
                  </span>
                </button>
                {idx < total - 1 && <span className={"step-pill-line " + (idx < step ? "done" : "")} aria-hidden="true" />}
              </React.Fragment>
            );
          })}
        </div>

        <form onSubmit={handleFormSubmit} className="step-modal-form">
          <div className="step-modal-body">
            {current.subtitle && (
              <div className="step-modal-hint">
                <b>Langkah {step + 1}: {current.title}</b>
                <span>{current.subtitle}</span>
              </div>
            )}
            <div className="gudang-form">{current.content}</div>
            {errorMsg && (
              <div className="infeasible" role="alert" style={{ marginTop: 12 }}>
                {errorMsg}
              </div>
            )}
          </div>

          <div className="modal-footer step-modal-footer">
            <div className="step-modal-progress">
              Langkah <b>{step + 1}</b> dari {total}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button type="button" className="pill" onClick={onClose}>Batal</button>
              {step > 0 && (
                <button
                  type="button"
                  className="pill"
                  onClick={() => {
                    setErrorMsg("");
                    setStep((s) => Math.max(0, s - 1));
                  }}
                >
                  ← Kembali
                </button>
              )}
              {!isLast ? (
                <button type="submit" className="primary-btn">
                  Lanjut Langkah {step + 2} <Icon name="arrowR" size={14} />
                </button>
              ) : (
                <button type="submit" className="primary-btn" disabled={submitDisabled || current.valid === false}>
                  <Icon name={submitIcon} size={14} /> {submitLabel}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
