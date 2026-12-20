CREATE DATABASE IF NOT EXISTS tefabakery
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE tefabakery;

CREATE TABLE IF NOT EXISTS pengguna (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  email VARCHAR(191) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL,
  name VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pengguna_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pengaturan_aplikasi (
  setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
  value_json JSON NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS produk (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  price DECIMAL(14,2) NOT NULL DEFAULT 0,
  hpp DECIMAL(14,2) NOT NULL DEFAULT 0,
  margin DECIMAL(14,2) NOT NULL DEFAULT 0,
  oven DECIMAL(10,2) NOT NULL DEFAULT 0,
  mixer DECIMAL(10,2) NOT NULL DEFAULT 0,
  sdm DECIMAL(10,2) NOT NULL DEFAULT 0,
  dmin INT NOT NULL DEFAULT 0,
  dmax INT NOT NULL DEFAULT 0,
  shelf_days INT NOT NULL DEFAULT 1,
  berat_adonan DECIMAL(10,2) NOT NULL DEFAULT 50,
  bom_json JSON NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  KEY idx_produk_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bahan_baku (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  unit VARCHAR(32) NOT NULL DEFAULT 'kg',
  category VARCHAR(32) NOT NULL DEFAULT 'utama',
  stock DECIMAL(14,4) NOT NULL DEFAULT 0,
  price DECIMAL(14,2) NOT NULL DEFAULT 0,
  min_stock DECIMAL(14,4) NOT NULL DEFAULT 0,
  shelf_days INT NOT NULL DEFAULT 90,
  sort_order INT NOT NULL DEFAULT 0,
  KEY idx_bahan_baku_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS riwayat_stok_bahan (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  log_date VARCHAR(20) NOT NULL,
  material_id VARCHAR(32) NOT NULL,
  type VARCHAR(32) NOT NULL,
  qty DECIMAL(14,4) NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_riwayat_stok_seq (seq),
  KEY idx_riwayat_stok_bahan (material_id),
  CONSTRAINT fk_riwayat_stok_bahan_baku FOREIGN KEY (material_id) REFERENCES bahan_baku (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pesanan_pelanggan (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  act VARCHAR(150) NOT NULL,
  product_id VARCHAR(32) NULL,
  emoji VARCHAR(16) NOT NULL DEFAULT '',
  tint VARCHAR(32) NOT NULL DEFAULT '#FDE8E8',
  sub VARCHAR(100) NOT NULL DEFAULT 'Produksi Rutin',
  deadline VARCHAR(100) NOT NULL DEFAULT 'Segera',
  qty INT NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'Menunggu',
  st VARCHAR(24) NOT NULL DEFAULT 'wait',
  note TEXT,
  payment_method VARCHAR(32) NOT NULL DEFAULT 'Tunai',
  recording_method VARCHAR(64) NOT NULL DEFAULT 'Manual',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pesanan_seq (seq),
  KEY idx_pesanan_produk (product_id),
  CONSTRAINT fk_pesanan_produk FOREIGN KEY (product_id) REFERENCES produk (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS laporan_produksi (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  report_date VARCHAR(20) NOT NULL,
  day_name VARCHAR(32) NOT NULL,
  quantities_json JSON NOT NULL,
  reject_qty INT NOT NULL DEFAULT 0,
  note TEXT,
  created_by VARCHAR(120) NOT NULL DEFAULT '-',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_laporan_produksi_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pengajuan_bahan (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  req_date VARCHAR(20) NOT NULL,
  requested_by VARCHAR(120) NOT NULL,
  material_id VARCHAR(32) NOT NULL,
  qty DECIMAL(14,4) NOT NULL DEFAULT 0,
  reason TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'Menunggu',
  decided_by VARCHAR(120) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pengajuan_bahan_seq (seq),
  KEY idx_pengajuan_bahan_id (material_id),
  CONSTRAINT fk_pengajuan_bahan_baku FOREIGN KEY (material_id) REFERENCES bahan_baku (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS batch_produk_jadi (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id VARCHAR(32) NOT NULL,
  batch_date VARCHAR(20) NOT NULL,
  qty INT NOT NULL DEFAULT 0,
  remaining INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_batch_produk_seq (seq),
  KEY idx_batch_produk_id (product_id),
  CONSTRAINT fk_batch_produk FOREIGN KEY (product_id) REFERENCES produk (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transaksi_kasir (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  trx_date VARCHAR(20) NOT NULL,
  ts VARCHAR(40) NOT NULL,
  items_json JSON NOT NULL,
  total DECIMAL(14,2) NOT NULL DEFAULT 0,
  method VARCHAR(32) NOT NULL,
  paid DECIMAL(14,2) NOT NULL DEFAULT 0,
  change_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  ref VARCHAR(120) NOT NULL DEFAULT '',
  cashier_by VARCHAR(120) NOT NULL DEFAULT '-',
  no_stock TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_transaksi_seq (seq),
  KEY idx_transaksi_tgl (trx_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS penjualan (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sale_date VARCHAR(20) NOT NULL,
  product_id VARCHAR(32) NOT NULL,
  qty INT NOT NULL DEFAULT 0,
  sold_by VARCHAR(120) NOT NULL DEFAULT '-',
  trx_id VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_penjualan_seq (seq),
  KEY idx_penjualan_produk (product_id),
  KEY idx_penjualan_trx (trx_id),
  CONSTRAINT fk_penjualan_produk FOREIGN KEY (product_id) REFERENCES produk (id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_penjualan_transaksi FOREIGN KEY (trx_id) REFERENCES transaksi_kasir (id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS roti_terbuang (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  waste_date VARCHAR(20) NOT NULL,
  product_id VARCHAR(32) NOT NULL,
  qty INT NOT NULL DEFAULT 0,
  recorded_by VARCHAR(120) NOT NULL DEFAULT '-',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_roti_terbuang_seq (seq),
  KEY idx_roti_terbuang_produk (product_id),
  CONSTRAINT fk_roti_terbuang_produk FOREIGN KEY (product_id) REFERENCES produk (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS proses_produksi (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  run_date VARCHAR(20) NOT NULL,
  product_id VARCHAR(32) NOT NULL,
  product_name VARCHAR(150) NOT NULL,
  kg DECIMAL(10,2) NOT NULL DEFAULT 0,
  units INT NOT NULL DEFAULT 0,
  started_at VARCHAR(40) NOT NULL,
  finished_at VARCHAR(40) NULL,
  current_stage INT NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'jalan',
  started_by VARCHAR(120) NOT NULL DEFAULT '-',
  stages_json JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_proses_produksi_seq (seq),
  KEY idx_proses_produksi_produk (product_id),
  CONSTRAINT fk_proses_produksi_produk FOREIGN KEY (product_id) REFERENCES produk (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS log_aktivitas (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ts VARCHAR(40) NOT NULL,
  user_name VARCHAR(120) NOT NULL,
  role_label VARCHAR(64) NOT NULL,
  action VARCHAR(120) NOT NULL,
  detail TEXT,
  denied TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_log_aktivitas_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permintaan_hapus_data (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  target_type VARCHAR(32) NOT NULL,
  target_label VARCHAR(64) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  summary TEXT,
  reason TEXT,
  requested_by VARCHAR(120) NOT NULL,
  requested_role VARCHAR(64) NOT NULL,
  requested_at VARCHAR(40) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'Menunggu',
  decided_by VARCHAR(120) NULL,
  decided_at VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_permintaan_hapus_seq (seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS arsip_hapus_data (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  seq BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id VARCHAR(64) NULL,
  target_type VARCHAR(32) NOT NULL,
  target_label VARCHAR(64) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  summary TEXT,
  reason TEXT,
  requested_by VARCHAR(120) NOT NULL,
  requested_role VARCHAR(64) NOT NULL,
  deleted_by VARCHAR(120) NOT NULL,
  deleted_at VARCHAR(40) NOT NULL,
  data_json JSON NOT NULL,
  restored_by VARCHAR(120) NULL,
  restored_at VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_arsip_hapus_seq (seq),
  KEY idx_arsip_hapus_target (target_type, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
