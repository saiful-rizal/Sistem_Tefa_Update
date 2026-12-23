import React, { useState, useEffect, useRef } from "react";
import Icon from "../components/Icon.jsx";
import { RingProgress } from "../components/RingProgress.jsx";
import ConfirmModal from "../components/ConfirmModal.jsx";
import StepModal from "../components/StepModal.jsx";
import Pipeline, { fmtClock } from "../components/Pipeline.jsx";
import useNow from "../hooks/useNow.js";
import { PRODUCTION_PROCESS } from "../lib/roles.js";
import { capacityOf, dayName, ymd, hhmm } from "../lib/pos.js";
import { PaginatedTable } from "../components/TablePagination.jsx";

const STATUS = { jalan: ["warn", "Berjalan"], selesai: ["ok", "Selesai"], batal: ["err", "Dibatalkan"] };

export default function ProductionProcessModule({
  products,
  runs,
  params,
  onStartRun,
  onAdvanceRun,
  onCancelRun,
  canTrack,
  canDeleteData = false,
  canValidateDelete = false,
  pendingDeleteKeys = {},
  onRequestDelete,
  inputSignal = 0,
}) {
  const [pid, setPid] = useState(products[0] ? products[0].id : "");
  const [kg, setKg] = useState("");
  const [startModalOpen, setStartModalOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [updatedBanner, setUpdatedBanner] = useState(null);
  const lastSignal = useRef(0);

  const active = runs.filter((r) => r.status === "jalan");
  const now = useNow(active.length > 0);
  const cap = capacityOf(params);
  const today = ymd();
  const usedKg = runs.filter((r) => r.date === today && r.status !== "batal").reduce((s, r) => s + (Number(r.kg) || 0), 0);
  const left = Math.max(0, cap.max - usedKg);
  const total = PRODUCTION_PROCESS.reduce((s, p) => s + p.durationMin, 0);
  const prod = products.find((p) => p.id === pid);
  const kgNum = Number(kg) || 0;
  const unitsPreview = prod && kgNum > 0 ? Math.floor((kgNum * 1000) / (prod.beratAdonan || 50)) : 0;
  const shortName = (n) => n.replace("Roti Kering ", "Kue Kering ");
  const presets = (cap.mode === "penuh" ? [10, 15, 20, 25] : [10, 12, 15]).filter((v) => v <= left);

  const openStartPopup = () => {
    setPid(products[0] ? products[0].id : "");
    setKg("");
    setStartModalOpen(true);
  };

  useEffect(() => {
    if (inputSignal > 0 && inputSignal !== lastSignal.current && canTrack && left > 0) {
      lastSignal.current = inputSignal;
      openStartPopup();
    }
  }, [inputSignal, canTrack, left]);

  const doStart = () => {
    if (onStartRun({ productId: pid, kg: kgNum })) {
      setUpdatedBanner(`Batch ${prod ? shortName(prod.name) : ""} ${kgNum} kg dimulai dan ditampilkan di alur 8 tahap.`);
      setKg("");
      setStartModalOpen(false);
    }
  };

  const doAdvance = (r) => {
    const result = onAdvanceRun(r.id);
    if (!result) return;
    if (result.finished) {
      setUpdatedBanner(`Batch ${shortName(result.productName)} ${result.kg} kg selesai. ${result.units} pcs masuk ke Stok Barang Jadi.`);
      return;
    }
    const doneStage = PRODUCTION_PROCESS[result.stageIndex];
    const nextStage = PRODUCTION_PROCESS[result.stageIndex + 1];
    setUpdatedBanner(`Tahap ${result.stageIndex + 1} (${doneStage ? doneStage.name : ""}) selesai. Lanjut tahap ${result.stageIndex + 2}: ${nextStage ? nextStage.name : ""}.`);
  };

  const doCancel = (r) => {
    if (onCancelRun(r.id) === false) return;
    setUpdatedBanner(`Batch ${r.id} ${shortName(r.productName)} ${r.kg} kg dibatalkan.`);
  };

  const stageRows = runs
    .filter((r) => r.status !== "batal")
    .flatMap((r) => r.stages.map((st, i) => ({ r, st, i })))
    .filter((x) => x.st.doneAt)
    .sort((a, b) => new Date(b.st.doneAt) - new Date(a.st.doneAt))
    .slice(0, 20);

  return (
    <>
      {updatedBanner && (
        <div className="result-flash">
          <span><Icon name="check" size={14} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} />{updatedBanner}</span>
          <button type="button" className="text-btn" onClick={() => setUpdatedBanner(null)}>Tutup</button>
        </div>
      )}

      <section className="card">
        <div className="module-card-title" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <RingProgress
              pct={cap.max > 0 ? Math.min(100, (usedKg / cap.max) * 100) : 0}
              size={58}
              stroke={6}
              color={usedKg / cap.max > 0.85 ? "#D97706" : "#157347"}
              label="Kapasitas Adonan Hari Ini"
            />
            <div>
              <h3>Kapasitas Adonan Hari Ini</h3>
              <p>{dayName()} • mode aktif: <b>{cap.label}</b> • terpakai <b>{usedKg} dari {cap.max} kg</b>.</p>
            </div>
          </div>
          <span className={"chip-status " + (left > 0 ? "ok" : "warn")}><span className="dot"></span>Sisa {left} kg</span>
        </div>
      </section>

      <section className="card">
        <div className="module-card-title">
          <div>
            <h3>Alur Produksi: {PRODUCTION_PROCESS.length} Tahap ({total} Menit)</h3>
            <p>{active.length ? "Batch sedang berjalan. Tekan tombol hijau setiap kali satu tahap selesai." : "Belum ada batch yang berjalan. Gunakan tombol Mulai Batch Baru di pojok kanan atas."}</p>
          </div>
        </div>
        {active.length === 0 && <Pipeline steps={PRODUCTION_PROCESS} />}
        {active.map((r) => {
          const st = PRODUCTION_PROCESS[r.current];
          const nxt = PRODUCTION_PROCESS[r.current + 1];
          const el = (now - new Date(r.stages[r.current].startedAt).getTime()) / 1000;
          return (
            <div className="run-block" key={r.id}>
              <div className="run-head">
                <div>
                  <b>{shortName(r.productName)} • {r.kg} kg</b>
                  <span>{r.id} • perkiraan hasil ±{r.units} pcs • mulai {hhmm(r.startedAt)}</span>
                </div>
                <div className="run-clock" aria-live="polite">{fmtClock(el)}<small>Tahap {r.current + 1}: {st.name}</small></div>
              </div>
              <Pipeline steps={PRODUCTION_PROCESS} run={r} now={now} />
              <div className="run-actions">
                <button type="button" className="primary-btn big" disabled={!canTrack} onClick={() => doAdvance(r)}>
                  <Icon name="check" size={20} />
                  {nxt ? `Selesai ${st.name} → Lanjut ${nxt.name}` : `Selesai ${st.name} → Simpan ke Stok Jadi`}
                </button>
                <button type="button" className="pill" disabled={!canTrack} onClick={() => setCancelTarget(r)}>
                  Batalkan Batch
                </button>
              </div>
            </div>
          );
        })}
      </section>

      <section className="card">
        <div className="module-card-title"><div><h3>Riwayat Batch Produksi</h3><p>{runs.length} batch tercatat.</p></div></div>
        <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Tanggal</th><th>Batch</th><th>Produk</th><th>Adonan</th><th>Hasil</th><th>Tahap</th><th>Status</th><th>Oleh</th>{canDeleteData && <th>Aksi</th>}</tr></thead>
          <tbody>
            {runs.length === 0 && <tr><td colSpan={canDeleteData ? 9 : 8} className="empty-cell">Belum ada batch produksi.</td></tr>}
            {runs.slice(0, 20).map((r) => {
              const s = STATUS[r.status] || STATUS.jalan;
              const isPendingDel = !!pendingDeleteKeys["run:" + r.id];
              return (
                <tr key={r.id} className={isPendingDel ? "row-pending-del" : undefined}>
                  <td>{r.date} <small>{hhmm(r.startedAt)}</small></td>
                  <td>
                    <b>{r.id}</b>
                    {isPendingDel && <span className="chip-status warn" style={{ marginTop: 4, display: "inline-flex" }}><span className="dot"></span>Menunggu validasi hapus</span>}
                  </td>
                  <td>{shortName(r.productName)}</td>
                  <td>{r.kg} kg</td>
                  <td>{r.units} pcs</td>
                  <td>{r.status === "selesai" ? "Semua selesai" : `${r.current + 1} / ${PRODUCTION_PROCESS.length}`}</td>
                  <td><span className={"chip-status " + s[0]}><span className="dot"></span>{s[1]}</span></td>
                  <td>{r.by}</td>
                  {canDeleteData && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      <button type="button" className="icon-act danger" disabled={isPendingDel} onClick={() => setDeleteTarget(r)}>
                        <Icon name="trash" size={13} /> {isPendingDel ? "Menunggu" : "Hapus"}
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table></PaginatedTable>
      </section>

      <section className="card">
        <div className="module-card-title"><div><h3>Catatan Waktu Tiap Tahap</h3><p>Perbandingan target waktu dan waktu pengerjaan sebenarnya.</p></div></div>
        <PaginatedTable><table className="data-table" style={{ minWidth: 0 }}>
          <thead><tr><th>Selesai</th><th>Batch</th><th>Tahap</th><th>Target</th><th>Sebenarnya</th><th>Oleh</th></tr></thead>
          <tbody>
            {stageRows.length === 0 && <tr><td colSpan={6} className="empty-cell">Belum ada tahap yang selesai.</td></tr>}
            {stageRows.map(({ r, st, i }) => {
              const tgt = PRODUCTION_PROCESS[i].durationMin;
              const act = Math.max(1, Math.round((new Date(st.doneAt) - new Date(st.startedAt)) / 60000));
              return (
                <tr key={r.id + st.id}>
                  <td>{r.date} {hhmm(st.doneAt)}</td>
                  <td>{r.id}</td>
                  <td><b>{i + 1}. {PRODUCTION_PROCESS[i].name}</b></td>
                  <td>{tgt} mnt</td>
                  <td style={act > tgt ? { color: "var(--red)", fontWeight: 700 } : null}>{act} mnt</td>
                  <td>{st.doneBy || "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table></PaginatedTable>
      </section>

      {startModalOpen && (
        <StepModal
          title="Mulai Batch Produksi Baru"
          desc="Bahan baku dikurangi otomatis sesuai resep setelah batch dimulai."
          icon="target"
          submitLabel="Mulai Penimbangan"
          onSubmit={doStart}
          onClose={() => setStartModalOpen(false)}
          steps={[
            {
              title: "Pilih Produk",
              subtitle: "Pilih produk yang akan diproduksi beserta informasi berat per potongnya.",
              valid: Boolean(prod),
              invalidMsg: "Pilih produk terlebih dahulu.",
              content: (
                <>
                  <div>
                    <label>Pilih Produk</label>
                    <select value={pid} onChange={(e) => setPid(e.target.value)}>
                      {products.map((p) => <option key={p.id} value={p.id}>{shortName(p.name)} ({p.beratAdonan} g / pcs)</option>)}
                    </select>
                  </div>
                  <div className="formula" style={{ marginTop: 0 }}>
                    Sisa kapasitas adonan hari ini: <b>{left} kg</b> (batas {cap.min}–{cap.max} kg).
                  </div>
                </>
              ),
            },
            {
              title: "Berat Adonan",
              subtitle: `Masukkan berat adonan (kg) untuk ${prod ? shortName(prod.name) : "produk ini"}.`,
              valid: kgNum > 0 && kgNum <= left + 1e-9,
              invalidMsg: kgNum <= 0 ? "Isi berat adonan lebih dari nol." : `Melebihi sisa kapasitas hari ini (${left} kg).`,
              content: (
                <>
                  <div>
                    <label>Berat Adonan (kg) • Maksimal {left} kg</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      inputMode="decimal"
                      value={kg}
                      onChange={(e) => setKg(e.target.value)}
                      placeholder={`Maksimal ${left} kg`}
                      autoFocus
                    />
                  </div>
                  {presets.length > 0 && (
                    <div className="preset-row" style={{ marginTop: 0 }}>
                      <span>Pilih cepat:</span>
                      {presets.map((v) => (
                        <button type="button" key={v} className={"pill" + (Number(kg) === v ? " selected-pill" : "")} onClick={() => setKg(String(v))}>
                          {v} kg
                        </button>
                      ))}
                    </div>
                  )}
                  {unitsPreview > 0 && (
                    <div className="formula" style={{ marginTop: 0 }}>
                      Perkiraan hasil jadi: <b>±{unitsPreview} pcs</b> {prod ? shortName(prod.name) : ""}
                    </div>
                  )}
                </>
              ),
            },
            {
              title: "Pratinjau & Mulai",
              subtitle: "Bahan baku akan dikurangi otomatis saat batch dimulai.",
              valid: Boolean(prod) && kgNum > 0 && kgNum <= left + 1e-9,
              content: (
                <div className="confirm-details">
                  <div className="confirm-detail-row"><span>Produk</span><b>{prod ? shortName(prod.name) : "-"}</b></div>
                  <div className="confirm-detail-row"><span>Berat Adonan</span><b>{kgNum} kg</b></div>
                  <div className="confirm-detail-row"><span>Perkiraan Hasil Jadi</span><b>±{unitsPreview} pcs</b></div>
                  <div className="confirm-detail-row"><span>Tahap Awal</span><b>1. {PRODUCTION_PROCESS[0]?.name || "Penimbangan"}</b></div>
                </div>
              ),
            },
          ]}
        />
      )}

      {cancelTarget && (
        <ConfirmModal
          title={`Batalkan Batch ${cancelTarget.id}?`}
          message="Proses 8 tahap untuk batch ini akan dihentikan."
          details={[
            ["Produk", shortName(cancelTarget.productName)],
            ["Adonan", `${cancelTarget.kg} kg`],
          ]}
          note="Bahan yang sudah ditimbang tidak dikembalikan otomatis ke gudang; lakukan tambah stok jika diperlukan."
          tone="danger"
          icon="alert"
          confirmLabel="Ya, Batalkan Batch"
          onConfirm={() => {
            const target = cancelTarget;
            setCancelTarget(null);
            doCancel(target);
          }}
          onCancel={() => setCancelTarget(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmModal
          title={canValidateDelete ? `Hapus Riwayat Batch ${deleteTarget.id}?` : `Ajukan Hapus Batch ${deleteTarget.id}?`}
          message={
            canValidateDelete
              ? "Riwayat batch dikeluarkan dari daftar aktif dan disimpan di arsip agar dapat dipulihkan."
              : "Data tidak akan langsung terhapus. Permintaan penghapusan akan dikirim ke Admin Utama untuk divalidasi."
          }
          details={[
            ["Batch", deleteTarget.id],
            ["Produk", `${shortName(deleteTarget.productName)} (${deleteTarget.kg} kg)`],
            ["Status", (STATUS[deleteTarget.status] || STATUS.jalan)[1]],
          ]}
          note={canValidateDelete ? "Arsip mencatat siapa yang menghapus dan menyediakan opsi pemulihan." : "Data tetap tersimpan sampai divalidasi Admin Utama."}
          tone="danger"
          icon="trash"
          requireReason={!canValidateDelete}
          confirmLabel={canValidateDelete ? "Ya, Hapus & Arsipkan" : "Kirim Permintaan Hapus"}
          onConfirm={(reason) => {
            const target = deleteTarget;
            setDeleteTarget(null);
            onRequestDelete({
              targetType: "run",
              targetLabel: "Batch Produksi",
              targetId: target.id,
              summary: `${target.id} • ${shortName(target.productName)} ${target.kg} kg`,
              reason,
            });
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}
