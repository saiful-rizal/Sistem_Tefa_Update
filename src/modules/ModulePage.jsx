import React, { useState, useEffect } from "react";
import Icon from "../components/Icon.jsx";
import { capacityOf, ymd } from "../lib/pos.js";
import OptimasiModule from "./OptimasiModule.jsx";
import GudangModule from "./GudangModule.jsx";
import DistribusiModule from "./DistribusiModule.jsx";
import PesananModule from "./PesananModule.jsx";
import PeramalanModule from "./PeramalanModule.jsx";
import PenjadwalanModule from "./PenjadwalanModule.jsx";
import LaporanModule from "./LaporanModule.jsx";
import PengaturanModule from "./PengaturanModule.jsx";
import BantuanModule from "./BantuanModule.jsx";
import PerencanaanModule from "./PerencanaanModule.jsx";
import RencanaProduksiModule from "./RencanaProduksiModule.jsx";
import PengajuanModule from "./PengajuanModule.jsx";
import MasterDataModule from "./MasterDataModule.jsx";
import HakAksesModule from "./HakAksesModule.jsx";
import PengelolaanBahanModule from "./PengelolaanBahanModule.jsx";
import BarangMasukModule from "./BarangMasukModule.jsx";
import RiwayatMutasiModule from "./RiwayatMutasiModule.jsx";
import LaporanProduksiModule from "./LaporanProduksiModule.jsx";
import StokJadiModule from "./StokJadiModule.jsx";
import FrekuensiModule from "./FrekuensiModule.jsx";
import ProductionProcessModule from "./ProductionProcessModule.jsx";
import KasirPOSModule from "./KasirPOSModule.jsx";
import RiwayatPenjualanModule from "./RiwayatPenjualanModule.jsx";
import BiayaKapasitasModule from "./BiayaKapasitasModule.jsx";
import ValidasiHapusModule from "./ValidasiHapusModule.jsx";
import NotifikasiModule from "./NotifikasiModule.jsx";
import { can } from "../lib/roles.js";

const TITLES = {
  "Kasir POS": ["Kasir TEFA Bakery", "Ketuk produk, pilih cara bayar, lalu tekan Bayar Sekarang. Stok dan riwayat penjualan otomatis terbarui."],
  "Riwayat Penjualan": ["Riwayat Transaksi", "Rekap seluruh penjualan kasir: Tunai, QRIS, dan Transfer."],
  "Biaya & Kapasitas": ["Kapasitas & Pembagian Biaya", "Pilih mode kapasitas produksi (rutin 10–15 kg atau penuh 25 kg) dan lihat alokasi biaya 60/20/10/10."],
  "Proses Produksi": ["Proses 8 Tahap Dapur", "Pantau tahapan produksi dari penimbangan hingga packing secara berurutan."],
  "Perencanaan Modal": ["Rencana Modal Bulanan", "Tentukan modal bulanan untuk menghitung kebutuhan bahan, target produksi, dan proyeksi laba."],
  "Rencana Produksi": ["Perintah Kerja & Realisasi", "Lihat target produksi harian yang disetujui dan catat hasil jadi dari dapur."],
  "Pengajuan Bahan": ["Pengajuan Belanja Bahan", "Tim dapur mengajukan bahan kurang, Admin Utama menyetujui, lalu penerimaan menambah stok otomatis."],
  "Bahan Baku": ["Stok Bahan Baku", "Pantau sisa stok gudang, perkiraan daya tahan bahan, dan tambah stok bahan jika perlu."],
  "Pengelolaan Bahan Baku": ["Daftar & Harga Bahan Baku", "Tambah, ubah, atau hapus bahan baku beserta satuan, harga, stok minimum, dan masa simpannya."],
  "Barang Masuk": ["Catat Barang Masuk", "Catat pembelian atau penerimaan bahan baku; stok gudang bertambah otomatis."],
  "Riwayat Mutasi": ["Riwayat Keluar Masuk Bahan", "Catatan seluruh barang masuk, bahan dipakai dapur, dan penambahan stok."],
  "Laporan Produksi": ["Laporan Hasil Produksi", "Perbandingan antara hasil produksi nyata di dapur dan target rencana bulanan."],
  Laporan: ["Laporan Keuangan", "Ringkasan proyeksi laba, nilai persediaan gudang, dan pemasukan nyata dari Kasir POS."],
  "Master Data": ["Produk & Resep", "Atur harga jual, HPP, waktu alat/SDM, dan takaran resep (BOM) tiap produk."],
  "Validasi Hapus": ["Validasi Penghapusan Data", "Admin Utama dapat menyetujui penghapusan, melihat siapa yang menghapus, dan memulihkan data dari arsip."],
  "Stok Barang Jadi": ["Stok Roti Siap Jual", "Pantau sisa roti siap jual, masa simpan kedaluwarsa, dan catat roti terbuang."],
  "Frekuensi Produksi": ["Jadwal Produksi 1x vs 2x Seminggu", "Bandingkan produksi sekali atau dua kali seminggu berdasarkan penjualan dan masa simpan roti."],
  "Hak Akses": ["Peran & Log Aktivitas", "Pembagian tugas Admin Utama, Admin Produksi, dan Kasir serta catatan aktivitas sistem."],
  Optimasi: ["Simulasi Target Harian", "Rekomendasi jumlah produksi harian paling menguntungkan sesuai modal, kapasitas, dan stok gudang."],
  "Distribusi Bahan": ["Bahan Keluar (Dapur)", "Catat bahan baku yang disalurkan dari gudang untuk proses produksi."],
  Pesanan: ["Pesanan Pelanggan", "Catat dan perbarui status pesanan rutin maupun pesanan khusus pelanggan."],
  Peramalan: ["Prediksi Permintaan & Bahan", "Perkiraan kebutuhan bahan dan tanda peringatan stok yang perlu disiapkan."],
  Penjadwalan: ["Jadwal Produksi Mingguan", "Urutan jadwal kerja dapur berdasarkan kapasitas oven, SDM, dan deadline pesanan."],
  Pengaturan: ["Pengaturan Sistem", "Atur parameter default harian dan preferensi notifikasi."],
  Notifikasi: ["Semua Notifikasi", "Ringkasan peringatan stok, pengajuan bahan, pesanan aktif, dan status simulasi sesuai peran Anda."],
  Bantuan: ["Panduan Penggunaan", "Penjelasan singkat alur kerja dan istilah yang digunakan di dalam sistem."],
  Keluar: ["Keluar dari Akun", "Pastikan seluruh catatan hari ini sudah tersimpan sebelum mengganti akun."],
};

export default function ModulePage(props) {
  const {
    page, res, setPage, materials, logs, orders, coverage, stockValue, onAddLog, onSetStock,
    onAddOrder, onUpdateOrderStatus, roleId, role, canFinance, plan, params, setParam,
    products, approved, onApprove, onRevoke, realisasi, onReport, requests, onCreateRequest,
    onDecideRequest, onReceiveRequest, onProduct, onAddProduct, onBom, onAddMaterial, onEditMaterial,
    onDeleteMaterial, audit, onLogout, stokJadi, sales, waste, onSale, onDiscard,
    demandCaps, trx, posSummary, onCheckout, runs, onStartRun, onAdvanceRun, onCancelRun,
    notify, notifPrefs, setNotifPrefs,
    frekuensiOvr, onChangeFrekuensiOvr, peramalanCfg, onChangePeramalanCfg,
    currentUser,
    currentUsername, users, onCreateUser, onDeleteUser,
    deletedRecords = [], onRestoreDelete,
    deleteRequests = [], pendingDeleteKeys = {}, canDeleteData = false, canValidateDelete = false, onRequestDelete, onValidateDelete,
  } = props;
  const go = (id) => setPage(id);
  const [title, description] = TITLES[page] || [page, ""];
  const [inputTrigger, setInputTrigger] = useState({ page: "", seq: 0 });

  useEffect(() => {
    setInputTrigger({ page: "", seq: 0 });
  }, [page]);

  const inputSignal = inputTrigger.page === page ? inputTrigger.seq : 0;

  const cap = capacityOf(params || {});
  const todayStr = ymd();
  const usedKg = (runs || []).filter((r) => r.date === todayStr && r.status !== "batal").reduce((s, r) => s + (Number(r.kg) || 0), 0);
  const leftKg = Math.max(0, cap.max - usedKg);
  const totalFresh = Object.values(stokJadi || {}).reduce((s, c) => s + (c ? c.fresh : 0), 0);

  const getTopInput = () => {
    if (roleId === "kasir") return null;
    if (page === "Perencanaan Modal") return { label: "Input Modal & Kapasitas" };
    if (page === "Biaya & Kapasitas") return { label: "Input Kapasitas & Modal" };
    if (page === "Optimasi") return { label: "Input Simulasi" };
    if (page === "Frekuensi Produksi") return { label: "Input Simulasi Frekuensi" };
    if (page === "Peramalan") return { label: "Input Prediksi" };
    if (page === "Bahan Baku") return can(roleId, "stock.adjust") ? { label: "Tambah Stok" } : null;
    if (page === "Pengelolaan Bahan Baku") return { label: "Tambah Bahan" };
    if (page === "Barang Masuk") return { label: "Barang Masuk" };
    if (page === "Distribusi Bahan") return { label: "Catat Distribusi" };
    if (page === "Pengajuan Bahan") return can(roleId, "request.create") ? { label: "Buat Pengajuan" } : null;
    if (page === "Rencana Produksi") return approved && approved.status === "approved" ? { label: "Catat Hasil Produksi" } : null;
    if (page === "Proses Produksi") return can(roleId, "process.track") ? { label: "Mulai Batch Baru", disabled: leftKg <= 0 } : null;
    if (page === "Stok Barang Jadi") return { label: "Catat Terjual", disabled: totalFresh <= 0 };
    if (page === "Pesanan") return { label: "Tambah Pesanan" };
    if (page === "Master Data") return { label: "Tambah Produk" };
    if (page === "Pengaturan") return { label: "Ubah Parameter" };
    return null;
  };
  const topInput = getTopInput();

  if (page === "Keluar") {
    return (
      <div className="module-page">
        <div className="card" style={{ maxWidth: 520, margin: "48px auto", textAlign: "center" }}>
          <div className="ph-ico"><Icon name="logout" size={26} /></div>
          <h2 style={{ fontSize: 20 }}>Akhiri sesi {role.label}?</h2>
          <p style={{ fontSize: 14, color: "var(--muted)", lineHeight: 1.6, margin: "10px auto 22px" }}>
            Semua data tetap tersimpan aman di perangkat ini. Anda bisa masuk kembali atau memilih peran lain.
          </p>
          <div className="module-actions" style={{ justifyContent: "center" }}>
            <button type="button" className="pill" onClick={() => go("Dashboard")}>Kembali ke Beranda</button>
            <button type="button" className="primary-btn" onClick={onLogout}><Icon name="logout" size={15} /> Ganti Akun / Keluar</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="module-page">
      <div className="module-intro">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {roleId !== "kasir" && (
          <div className="module-actions">
            {topInput && (
              <button
                type="button"
                className="primary-btn"
                disabled={topInput.disabled}
                onClick={() => setInputTrigger((prev) => ({ page, seq: prev.page === page ? prev.seq + 1 : 1 }))}
              >
                <Icon name="plus" size={14} /> {topInput.label}
              </button>
            )}
            <button type="button" className="pill" onClick={() => go("Dashboard")}><Icon name="grid" size={14} /> Beranda</button>
            <button type="button" className="primary-btn" onClick={() => window.print()}><Icon name="download" size={14} /> Cetak Halaman</button>
          </div>
        )}
      </div>

      {page === "Perencanaan Modal" && <PerencanaanModule demandCaps={demandCaps} plan={plan} params={params} setParam={setParam} products={products} materials={materials} approved={approved} onApprove={onApprove} onRevoke={onRevoke} go={go} notify={notify} inputSignal={inputSignal} />}
      {page === "Rencana Produksi" && <RencanaProduksiModule stokJadi={stokJadi} approved={approved} products={products} materials={materials} realisasi={realisasi} onReport={onReport} go={go} canFinance={canFinance} canDeleteData={canDeleteData} canValidateDelete={canValidateDelete} pendingDeleteKeys={pendingDeleteKeys} onRequestDelete={onRequestDelete} inputSignal={inputSignal} />}
      {page === "Pengajuan Bahan" && <PengajuanModule requests={requests} materials={materials} coverage={coverage} canApprove={can(roleId, "request.approve")} canReceive={can(roleId, "request.receive")} canCreate={can(roleId, "request.create")} canFinance={canFinance} onCreate={onCreateRequest} onDecide={onDecideRequest} onReceive={onReceiveRequest} canDeleteData={canDeleteData} canValidateDelete={canValidateDelete} pendingDeleteKeys={pendingDeleteKeys} onRequestDelete={onRequestDelete} inputSignal={inputSignal} />}
      {page === "Master Data" && <MasterDataModule products={products} materials={materials} onProduct={onProduct} onAddProduct={onAddProduct} onBom={onBom} notify={notify} inputSignal={inputSignal} />}
      {page === "Pengelolaan Bahan Baku" && <PengelolaanBahanModule materials={materials} products={products} onAdd={onAddMaterial} onEdit={onEditMaterial} onDelete={onDeleteMaterial} canFinance={canFinance} inputSignal={inputSignal} />}
      {page === "Barang Masuk" && <BarangMasukModule materials={materials} logs={logs} plan={plan} onAddLog={onAddLog} inputSignal={inputSignal} />}
      {page === "Riwayat Mutasi" && <RiwayatMutasiModule logs={logs} materials={materials} canDeleteData={canDeleteData} canValidateDelete={canValidateDelete} pendingDeleteKeys={pendingDeleteKeys} onRequestDelete={onRequestDelete} />}
      {page === "Laporan Produksi" && <LaporanProduksiModule approved={approved} realisasi={realisasi} products={products} />}
      {page === "Stok Barang Jadi" && <StokJadiModule stokJadi={stokJadi} products={products} sales={sales} waste={waste} onSale={onSale} onDiscard={onDiscard} canFinance={canFinance} roleId={roleId} go={go} inputSignal={inputSignal} />}
      {page === "Proses Produksi" && <ProductionProcessModule products={products} runs={runs} params={params} onStartRun={onStartRun} onAdvanceRun={onAdvanceRun} onCancelRun={onCancelRun} canTrack={can(roleId, "process.track")} canDeleteData={canDeleteData} canValidateDelete={canValidateDelete} pendingDeleteKeys={pendingDeleteKeys} onRequestDelete={onRequestDelete} inputSignal={inputSignal} />}
      {page === "Kasir POS" && <KasirPOSModule products={products} trx={trx} stokJadi={stokJadi} onCheckout={onCheckout} canSell={can(roleId, "pos.sell")} go={go} />}
      {page === "Riwayat Penjualan" && <RiwayatPenjualanModule trx={trx} products={products} />}
      {page === "Biaya & Kapasitas" && <BiayaKapasitasModule params={params} setParam={setParam} products={products} notify={notify} inputSignal={inputSignal} />}
      {page === "Frekuensi Produksi" && <FrekuensiModule stokJadi={stokJadi} products={products} params={params} setParam={setParam} notify={notify} inputSignal={inputSignal} ovrProp={frekuensiOvr} onChangeOvr={onChangeFrekuensiOvr} />}
      {page === "Validasi Hapus" && (
        <ValidasiHapusModule
          deleteRequests={deleteRequests}
          deletedRecords={deletedRecords}
          currentUser={currentUser}
          canValidate={canValidateDelete}
          onValidate={onValidateDelete}
          onRestore={onRestoreDelete}
        />
      )}
      {page === "Hak Akses" && (
        <HakAksesModule
          audit={audit}
          users={users}
          currentUsername={currentUsername}
          onCreateUser={onCreateUser}
          onDeleteUser={onDeleteUser}
        />
      )}
      {page === "Optimasi" && <OptimasiModule res={res} products={products} materials={materials} coverage={coverage} params={params} setParam={setParam} notify={notify} go={go} inputSignal={inputSignal} />}
      {page === "Bahan Baku" && (
        <GudangModule
          res={res}
          materials={materials}
          logs={logs}
          coverage={coverage}
          stockValue={stockValue}
          onAddLog={onAddLog}
          onAddOrder={onAddOrder}
          onSetStock={onSetStock}
          onAddMaterial={onAddMaterial}
          canFinance={canFinance}
          canAdjust={can(roleId, "stock.adjust")}
          canIn={can(roleId, "stock.in")}
          go={go}
          roleId={roleId}
          inputSignal={inputSignal}
        />
      )}
      {page === "Distribusi Bahan" && (
        <DistribusiModule materials={materials} logs={logs} onAddLog={onAddLog} onAddOrder={onAddOrder} canIn={can(roleId, "stock.in")} canDeleteData={canDeleteData} canValidateDelete={canValidateDelete} pendingDeleteKeys={pendingDeleteKeys} onRequestDelete={onRequestDelete} inputSignal={inputSignal} />
      )}
      {page === "Pesanan" && (
        <PesananModule go={go} roleId={roleId} orders={orders} materials={materials} onAddOrder={onAddOrder} onAddLog={onAddLog} onUpdateOrderStatus={onUpdateOrderStatus} canOptimasi={can(roleId, "optimasi.view")} canDeleteData={canDeleteData} canValidateDelete={canValidateDelete} pendingDeleteKeys={pendingDeleteKeys} onRequestDelete={onRequestDelete} inputSignal={inputSignal} />
      )}
      {page === "Peramalan" && <PeramalanModule res={res} products={products} materials={materials} coverage={coverage} canFinance={canFinance} canOptimasi={can(roleId, "optimasi.view")} go={go} notify={notify} inputSignal={inputSignal} cfgProp={peramalanCfg} onChangeCfg={onChangePeramalanCfg} />}
      {page === "Penjadwalan" && <PenjadwalanModule products={products} sales={sales} trx={trx} />}
      {page === "Laporan" && <LaporanModule res={res} materials={materials} coverage={coverage} stockValue={stockValue} trx={trx} posSummary={posSummary} notify={notify} />}
      {page === "Pengaturan" && <PengaturanModule params={params} setParam={setParam} notifPrefs={notifPrefs} setNotifPrefs={setNotifPrefs} notify={notify} inputSignal={inputSignal} />}
      {page === "Notifikasi" && (
        <NotifikasiModule
          roleId={roleId}
          res={res}
          materials={materials}
          coverage={coverage}
          requests={requests}
          orders={orders}
          stokJadi={stokJadi}
          pendingDeleteCount={Object.keys(pendingDeleteKeys || {}).length}
          canSettings={can(roleId, "settings.manage")}
          go={go}
        />
      )}
      {page === "Bantuan" && <BantuanModule roleId={roleId} go={go} />}
    </div>
  );
}
