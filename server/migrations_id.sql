-- Migrasi Objek Database Bahasa Indonesia untuk TEFA Bakery (tefabakery)
-- Berisi: Tabel riwayat & snapshot, Views, Triggers, Stored Procedures, dan Events.
-- Menggunakan seluruh nama tabel Bahasa Indonesia (bahan_baku, produk, penjualan, dll.).

USE `tefabakery`;

-- ============================================================
-- 1. TABEL TAMBAHAN (RIWAYAT & REKAP)
-- ============================================================

CREATE TABLE IF NOT EXISTS `riwayat_perubahan_database` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `waktu` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sumber` VARCHAR(50) NOT NULL,
  `nama_tabel` VARCHAR(64) NOT NULL,
  `aksi` VARCHAR(30) NOT NULL,
  `id_data` VARCHAR(64) NULL,
  `keterangan` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_riwayat_waktu` (`waktu`),
  KEY `idx_riwayat_tabel` (`nama_tabel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `rekap_peringatan_stok` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tanggal` DATE NOT NULL,
  `jumlah_bahan_kritis` INT NOT NULL DEFAULT 0,
  `daftar_bahan` TEXT NULL,
  `dibuat_pada` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_rekap_tanggal` (`tanggal`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. VIEWS (NAMA BAHASA INDONESIA)
-- ============================================================

CREATE OR REPLACE VIEW `v_daftar_bahan_baku` AS
SELECT
  `id` AS `kode_bahan`,
  `name` AS `nama_bahan`,
  `unit` AS `satuan`,
  `category` AS `kategori`,
  `stock` AS `stok_saat_ini`,
  `min_stock` AS `stok_minimum`,
  `price` AS `harga_satuan`,
  ROUND(`stock` * `price`, 2) AS `nilai_persediaan`,
  `shelf_days` AS `masa_simpan_hari`,
  CASE
    WHEN `stock` <= 0 THEN 'Habis'
    WHEN `stock` < `min_stock` THEN 'Kritis'
    WHEN `stock` < (`min_stock` * 1.5) THEN 'Waspada'
    ELSE 'Aman'
  END AS `status_stok`
FROM `bahan_baku`;

CREATE OR REPLACE VIEW `v_daftar_produk` AS
SELECT
  `id` AS `kode_produk`,
  `name` AS `nama_produk`,
  `price` AS `harga_jual`,
  `hpp` AS `biaya_hpp`,
  `margin` AS `laba_per_unit`,
  `dmax` AS `target_maks_siklus`,
  `shelf_days` AS `masa_simpan_hari`,
  `berat_adonan` AS `berat_adonan_gram`
FROM `produk`;

CREATE OR REPLACE VIEW `v_produk_terlaris` AS
SELECT
  p.`id` AS `kode_produk`,
  p.`name` AS `nama_produk`,
  COALESCE(SUM(s.`qty`), 0) AS `total_terjual`,
  COALESCE(SUM(s.`qty` * p.`price`), 0) AS `estimasi_omzet`
FROM `produk` p
LEFT JOIN `penjualan` s ON s.`product_id` = p.`id`
GROUP BY p.`id`, p.`name`, p.`price`
ORDER BY `total_terjual` DESC;

CREATE OR REPLACE VIEW `v_pengajuan_bahan_aktif` AS
SELECT
  pr.`id` AS `kode_pengajuan`,
  pr.`req_date` AS `tanggal_pengajuan`,
  pr.`requested_by` AS `diajukan_oleh`,
  m.`name` AS `nama_bahan`,
  pr.`qty` AS `jumlah_diminta`,
  m.`unit` AS `satuan`,
  ROUND(pr.`qty` * m.`price`, 2) AS `estimasi_biaya`,
  pr.`reason` AS `alasan`,
  pr.`status` AS `status_pengajuan`,
  pr.`decided_by` AS `diputuskan_oleh`
FROM `pengajuan_bahan` pr
LEFT JOIN `bahan_baku` m ON m.`id` = pr.`material_id`
WHERE pr.`status` IN ('Menunggu', 'Disetujui');

CREATE OR REPLACE VIEW `v_pesanan_aktif` AS
SELECT
  `id` AS `kode_pesanan`,
  `act` AS `nama_pesanan`,
  `sub` AS `jenis_pesanan`,
  `qty` AS `jumlah_unit`,
  `deadline` AS `batas_waktu`,
  `payment_method` AS `metode_pembayaran`,
  `status` AS `status_pesanan`,
  `note` AS `catatan`
FROM `pesanan_pelanggan`
WHERE `status` NOT IN ('Selesai', 'Dibatalkan');

CREATE OR REPLACE VIEW `v_rekap_penjualan_harian` AS
SELECT
  `trx_date` AS `tanggal`,
  `method` AS `metode_pembayaran`,
  COUNT(*) AS `jumlah_transaksi`,
  SUM(`total`) AS `total_pendapatan`
FROM `transaksi_kasir`
GROUP BY `trx_date`, `method`
ORDER BY `trx_date` DESC;

-- ============================================================
-- 3. TRIGGERS (OTOMATISASI & VALIDASI DATA)
-- ============================================================

DROP TRIGGER IF EXISTS `trg_cek_stok_bahan_negatif`;
CREATE TRIGGER `trg_cek_stok_bahan_negatif`
BEFORE UPDATE ON `bahan_baku`
FOR EACH ROW
BEGIN
  IF NEW.`stock` < 0 THEN
    SET NEW.`stock` = 0;
  END IF;
END;

DROP TRIGGER IF EXISTS `trg_hitung_margin_produk_baru`;
CREATE TRIGGER `trg_hitung_margin_produk_baru`
BEFORE INSERT ON `produk`
FOR EACH ROW
BEGIN
  SET NEW.`margin` = NEW.`price` - NEW.`hpp`;
END;

DROP TRIGGER IF EXISTS `trg_hitung_margin_produk_ubah`;
CREATE TRIGGER `trg_hitung_margin_produk_ubah`
BEFORE UPDATE ON `produk`
FOR EACH ROW
BEGIN
  SET NEW.`margin` = NEW.`price` - NEW.`hpp`;
END;

DROP TRIGGER IF EXISTS `trg_log_perubahan_bahan`;
CREATE TRIGGER `trg_log_perubahan_bahan`
AFTER UPDATE ON `bahan_baku`
FOR EACH ROW
BEGIN
  IF OLD.`price` <> NEW.`price` THEN
    INSERT INTO `riwayat_perubahan_database` (`sumber`, `nama_tabel`, `aksi`, `id_data`, `keterangan`)
    VALUES (
      'TRIGGER',
      'bahan_baku',
      'UBAH_HARGA',
      NEW.`id`,
      CONCAT('Harga ', NEW.`name`, ' berubah dari Rp ', OLD.`price`, ' menjadi Rp ', NEW.`price`)
    );
  END IF;

  IF OLD.`stock` <> NEW.`stock` AND NEW.`stock` < NEW.`min_stock` THEN
    INSERT INTO `riwayat_perubahan_database` (`sumber`, `nama_tabel`, `aksi`, `id_data`, `keterangan`)
    VALUES (
      'TRIGGER',
      'bahan_baku',
      'STOK_KRITIS',
      NEW.`id`,
      CONCAT('Stok ', NEW.`name`, ' turun menjadi ', NEW.`stock`, ' ', NEW.`unit`, ' (di bawah minimum ', NEW.`min_stock`, ' ', NEW.`unit`, ')')
    );
  END IF;
END;

DROP TRIGGER IF EXISTS `trg_log_status_pengajuan`;
CREATE TRIGGER `trg_log_status_pengajuan`
AFTER UPDATE ON `pengajuan_bahan`
FOR EACH ROW
BEGIN
  IF OLD.`status` <> NEW.`status` THEN
    INSERT INTO `riwayat_perubahan_database` (`sumber`, `nama_tabel`, `aksi`, `id_data`, `keterangan`)
    VALUES (
      'TRIGGER',
      'pengajuan_bahan',
      'UBAH_STATUS',
      NEW.`id`,
      CONCAT('Status pengajuan ', NEW.`id`, ' berubah dari ', OLD.`status`, ' menjadi ', NEW.`status`)
    );
  END IF;
END;

DROP TRIGGER IF EXISTS `trg_log_status_pesanan`;
CREATE TRIGGER `trg_log_status_pesanan`
AFTER UPDATE ON `pesanan_pelanggan`
FOR EACH ROW
BEGIN
  IF OLD.`status` <> NEW.`status` THEN
    INSERT INTO `riwayat_perubahan_database` (`sumber`, `nama_tabel`, `aksi`, `id_data`, `keterangan`)
    VALUES (
      'TRIGGER',
      'pesanan_pelanggan',
      'UBAH_STATUS',
      NEW.`id`,
      CONCAT('Status pesanan ', NEW.`act`, ' (', NEW.`id`, ') berubah dari ', OLD.`status`, ' menjadi ', NEW.`status`)
    );
  END IF;
END;

-- ============================================================
-- 4. STORED PROCEDURES (PROSEDUR SIAP PAKAI)
-- ============================================================

DROP PROCEDURE IF EXISTS `sp_ringkasan_dashboard`;
CREATE PROCEDURE `sp_ringkasan_dashboard`()
BEGIN
  SELECT
    (SELECT COUNT(*) FROM `produk`) AS `total_produk`,
    (SELECT COUNT(*) FROM `bahan_baku`) AS `total_bahan_baku`,
    (SELECT COUNT(*) FROM `bahan_baku` WHERE `stock` < `min_stock`) AS `total_bahan_kritis`,
    (SELECT COUNT(*) FROM `pesanan_pelanggan` WHERE `status` NOT IN ('Selesai', 'Dibatalkan')) AS `total_pesanan_aktif`,
    (SELECT COUNT(*) FROM `pengajuan_bahan` WHERE `status` = 'Menunggu') AS `total_pengajuan_menunggu`,
    (SELECT COALESCE(SUM(`total`), 0) FROM `transaksi_kasir`) AS `total_omzet_kasir`;
END;

DROP PROCEDURE IF EXISTS `sp_cek_bahan_kritis`;
CREATE PROCEDURE `sp_cek_bahan_kritis`()
BEGIN
  SELECT
    `kode_bahan`,
    `nama_bahan`,
    `stok_saat_ini`,
    `stok_minimum`,
    `satuan`,
    `status_stok`
  FROM `v_daftar_bahan_baku`
  WHERE `status_stok` IN ('Habis', 'Kritis', 'Waspada')
  ORDER BY `stok_saat_ini` ASC;
END;

DROP PROCEDURE IF EXISTS `sp_catat_peringatan_stok`;
CREATE PROCEDURE `sp_catat_peringatan_stok`()
BEGIN
  DECLARE v_jumlah INT DEFAULT 0;
  DECLARE v_daftar TEXT DEFAULT '';

  SELECT
    COUNT(*),
    COALESCE(GROUP_CONCAT(`name` ORDER BY `stock` ASC SEPARATOR ', '), '-')
  INTO v_jumlah, v_daftar
  FROM `bahan_baku`
  WHERE `stock` < `min_stock`;

  INSERT INTO `rekap_peringatan_stok` (`tanggal`, `jumlah_bahan_kritis`, `daftar_bahan`)
  VALUES (CURDATE(), v_jumlah, v_daftar);

  INSERT INTO `riwayat_perubahan_database` (`sumber`, `nama_tabel`, `aksi`, `id_data`, `keterangan`)
  VALUES (
    'EVENT',
    'rekap_peringatan_stok',
    'CEK_HARIAN',
    DATE_FORMAT(CURDATE(), '%Y-%m-%d'),
    CONCAT('Pengecekan harian: ', v_jumlah, ' bahan kritis (', v_daftar, ')')
  );
END;

DROP PROCEDURE IF EXISTS `sp_bersihkan_log_lama`;
CREATE PROCEDURE `sp_bersihkan_log_lama`(IN `p_hari` INT)
BEGIN
  DELETE FROM `riwayat_perubahan_database`
  WHERE `waktu` < (NOW() - INTERVAL `p_hari` DAY);
END;

-- ============================================================
-- 5. EVENTS (PENJADWALAN OTOMATIS MYSQL)
-- ============================================================

DROP EVENT IF EXISTS `evt_cek_bahan_kritis_harian`;
CREATE EVENT `evt_cek_bahan_kritis_harian`
ON SCHEDULE EVERY 1 DAY
STARTS (TIMESTAMP(CURDATE()) + INTERVAL 1 DAY + INTERVAL 7 HOUR)
DO
  CALL `sp_catat_peringatan_stok`();

DROP EVENT IF EXISTS `evt_bersihkan_log_lama_bulanan`;
CREATE EVENT `evt_bersihkan_log_lama_bulanan`
ON SCHEDULE EVERY 1 DAY
STARTS (TIMESTAMP(CURDATE()) + INTERVAL 1 DAY + INTERVAL 2 HOUR)
DO
  CALL `sp_bersihkan_log_lama`(90);
