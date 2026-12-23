ALTER TABLE public.pengguna
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.pengaturan_aplikasi
  ADD COLUMN IF NOT EXISTS updated_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.produk
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.bahan_baku
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.riwayat_stok_bahan
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS request_id VARCHAR(64) REFERENCES public.pengajuan_bahan (id) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS run_id VARCHAR(64) REFERENCES public.proses_produksi (id) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS report_id VARCHAR(64) REFERENCES public.laporan_produksi (id) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public.pesanan_pelanggan
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.laporan_produksi
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.pengajuan_bahan
  ADD COLUMN IF NOT EXISTS requested_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS decided_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS received_by VARCHAR(120),
  ADD COLUMN IF NOT EXISTS received_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS decided_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.batch_produk_jadi
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS report_id VARCHAR(64) REFERENCES public.laporan_produksi (id) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS run_id VARCHAR(64) REFERENCES public.proses_produksi (id) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public.transaksi_kasir
  ADD COLUMN IF NOT EXISTS cashier_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.penjualan
  ADD COLUMN IF NOT EXISTS sold_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.roti_terbuang
  ADD COLUMN IF NOT EXISTS recorded_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS batch_id VARCHAR(64) REFERENCES public.batch_produk_jadi (id) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public.proses_produksi
  ADD COLUMN IF NOT EXISTS started_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS finished_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.log_aktivitas
  ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.permintaan_hapus_data
  ADD COLUMN IF NOT EXISTS requested_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS decided_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS restored_by VARCHAR(120),
  ADD COLUMN IF NOT EXISTS restored_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS restored_at VARCHAR(40);

ALTER TABLE public.arsip_hapus_data
  ADD COLUMN IF NOT EXISTS requested_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deleted_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS restored_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.riwayat_perubahan_database
  ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

ALTER TABLE public.rekap_peringatan_stok
  ADD COLUMN IF NOT EXISTS created_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.produk_bahan (
  product_id VARCHAR(32) NOT NULL REFERENCES public.produk (id) ON DELETE CASCADE ON UPDATE CASCADE,
  material_id VARCHAR(32) NOT NULL REFERENCES public.bahan_baku (id) ON DELETE CASCADE ON UPDATE CASCADE,
  qty DECIMAL(14, 4) NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (product_id, material_id)
);
CREATE INDEX IF NOT EXISTS idx_produk_bahan_material ON public.produk_bahan (material_id);

CREATE TABLE IF NOT EXISTS public.laporan_produksi_detail (
  report_id VARCHAR(64) NOT NULL REFERENCES public.laporan_produksi (id) ON DELETE CASCADE ON UPDATE CASCADE,
  product_id VARCHAR(32) NOT NULL REFERENCES public.produk (id) ON DELETE CASCADE ON UPDATE CASCADE,
  qty INT NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (report_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_laporan_produksi_detail_produk ON public.laporan_produksi_detail (product_id);

CREATE TABLE IF NOT EXISTS public.transaksi_kasir_item (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  trx_id VARCHAR(64) NOT NULL REFERENCES public.transaksi_kasir (id) ON DELETE CASCADE ON UPDATE CASCADE,
  product_id VARCHAR(32) NOT NULL REFERENCES public.produk (id) ON DELETE RESTRICT ON UPDATE CASCADE,
  name_snapshot VARCHAR(150) NOT NULL DEFAULT '',
  qty INT NOT NULL DEFAULT 0 CHECK (qty >= 0),
  price DECIMAL(14, 2) NOT NULL DEFAULT 0,
  subtotal DECIMAL(14, 2) NOT NULL DEFAULT 0,
  line_no INT NOT NULL DEFAULT 1,
  UNIQUE (trx_id, line_no)
);
CREATE INDEX IF NOT EXISTS idx_transaksi_kasir_item_produk ON public.transaksi_kasir_item (product_id);

CREATE TABLE IF NOT EXISTS public.proses_produksi_tahap (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  run_id VARCHAR(64) NOT NULL REFERENCES public.proses_produksi (id) ON DELETE CASCADE ON UPDATE CASCADE,
  stage_id VARCHAR(32) NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  started_at VARCHAR(40),
  finished_at VARCHAR(40),
  done_by_user_id INTEGER REFERENCES public.pengguna (id) ON DELETE SET NULL,
  UNIQUE (run_id, stage_id)
);

CREATE TABLE IF NOT EXISTS public.rekap_peringatan_stok_detail (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  rekap_id BIGINT NOT NULL REFERENCES public.rekap_peringatan_stok (id) ON DELETE CASCADE,
  material_id VARCHAR(32) NOT NULL REFERENCES public.bahan_baku (id) ON DELETE CASCADE ON UPDATE CASCADE,
  stock DECIMAL(14, 4) NOT NULL DEFAULT 0,
  min_stock DECIMAL(14, 4) NOT NULL DEFAULT 0,
  unit VARCHAR(32) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_rekap_peringatan_detail_material ON public.rekap_peringatan_stok_detail (material_id);

UPDATE public.arsip_hapus_data a
SET request_id = NULL
WHERE a.request_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.permintaan_hapus_data p WHERE p.id = a.request_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_arsip_hapus_request'
      AND conrelid = 'public.arsip_hapus_data'::regclass
  ) THEN
    ALTER TABLE public.arsip_hapus_data
      ADD CONSTRAINT fk_arsip_hapus_request
      FOREIGN KEY (request_id) REFERENCES public.permintaan_hapus_data (id)
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_riwayat_stok_bahan_user ON public.riwayat_stok_bahan (created_by_user_id);
CREATE INDEX IF NOT EXISTS idx_pesanan_created_by ON public.pesanan_pelanggan (created_by_user_id);
CREATE INDEX IF NOT EXISTS idx_laporan_produksi_user ON public.laporan_produksi (created_by_user_id);
CREATE INDEX IF NOT EXISTS idx_pengajuan_requested_by ON public.pengajuan_bahan (requested_by_user_id);
CREATE INDEX IF NOT EXISTS idx_pengajuan_decided_by ON public.pengajuan_bahan (decided_by_user_id);
CREATE INDEX IF NOT EXISTS idx_transaksi_kasir_user ON public.transaksi_kasir (cashier_user_id);
CREATE INDEX IF NOT EXISTS idx_penjualan_user ON public.penjualan (sold_by_user_id);
CREATE INDEX IF NOT EXISTS idx_roti_terbuang_user ON public.roti_terbuang (recorded_by_user_id);
CREATE INDEX IF NOT EXISTS idx_proses_produksi_user ON public.proses_produksi (started_by_user_id);
CREATE INDEX IF NOT EXISTS idx_log_aktivitas_user ON public.log_aktivitas (user_id);
CREATE INDEX IF NOT EXISTS idx_permintaan_hapus_user ON public.permintaan_hapus_data (requested_by_user_id);
CREATE INDEX IF NOT EXISTS idx_arsip_hapus_deleted_by ON public.arsip_hapus_data (deleted_by_user_id);
CREATE INDEX IF NOT EXISTS idx_riwayat_perubahan_user ON public.riwayat_perubahan_database (user_id);
CREATE INDEX IF NOT EXISTS idx_rekap_peringatan_stok_user ON public.rekap_peringatan_stok (created_by_user_id);

CREATE OR REPLACE FUNCTION public.fn_relasi_user_id(p_name TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_clean TEXT := lower(btrim(coalesce(p_name, '')));
  v_username TEXT;
  v_id INTEGER;
BEGIN
  IF v_clean = '' OR v_clean = '-' THEN
    RETURN NULL;
  END IF;
  v_username := CASE v_clean
    WHEN 'admin utama demo' THEN 'admin.utama'
    WHEN 'admin utama' THEN 'admin.utama'
    WHEN 'admin utama (biasa)' THEN 'admin.utama.biasa'
    WHEN 'admin produksi demo' THEN 'admin.produksi'
    WHEN 'admin produksi' THEN 'admin.produksi'
    WHEN 'kasir demo' THEN 'kasir'
    WHEN 'kasir' THEN 'kasir'
    ELSE v_clean
  END;
  SELECT id INTO v_id FROM public.pengguna WHERE username = v_username LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  SELECT id INTO v_id FROM public.pengguna WHERE lower(name) = v_clean ORDER BY id LIMIT 1;
  RETURN v_id;
END;
$$;

UPDATE public.pengguna
SET created_by_user_id = (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
WHERE created_by_user_id IS NULL;

UPDATE public.pengaturan_aplikasi
SET updated_by_user_id = (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
WHERE updated_by_user_id IS NULL;

UPDATE public.produk
SET created_by_user_id = COALESCE(created_by_user_id, (SELECT id FROM public.pengguna WHERE username = 'admin.utama')),
    updated_by_user_id = COALESCE(updated_by_user_id, (SELECT id FROM public.pengguna WHERE username = 'admin.utama'));

UPDATE public.bahan_baku
SET created_by_user_id = COALESCE(created_by_user_id, (SELECT id FROM public.pengguna WHERE username = 'admin.utama')),
    updated_by_user_id = COALESCE(updated_by_user_id, (SELECT id FROM public.pengguna WHERE username = 'admin.utama'));

UPDATE public.riwayat_stok_bahan
SET created_by_user_id = COALESCE(created_by_user_id, (SELECT id FROM public.pengguna WHERE username = 'admin.utama'))
WHERE created_by_user_id IS NULL;

UPDATE public.pesanan_pelanggan
SET created_by_user_id = COALESCE(created_by_user_id, (SELECT id FROM public.pengguna WHERE username = 'admin.utama')),
    updated_by_user_id = COALESCE(updated_by_user_id, (SELECT id FROM public.pengguna WHERE username = 'admin.utama'));

UPDATE public.laporan_produksi
SET created_by_user_id = COALESCE(
  created_by_user_id,
  public.fn_relasi_user_id(created_by),
  (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
)
WHERE created_by_user_id IS NULL;

UPDATE public.pengajuan_bahan
SET requested_by_user_id = COALESCE(
  requested_by_user_id,
  public.fn_relasi_user_id(requested_by),
  (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
)
WHERE requested_by_user_id IS NULL;

UPDATE public.pengajuan_bahan
SET decided_by_user_id = public.fn_relasi_user_id(decided_by)
WHERE decided_by_user_id IS NULL
  AND decided_by IS NOT NULL
  AND btrim(decided_by) <> ''
  AND btrim(decided_by) <> '-';

UPDATE public.pengajuan_bahan
SET received_by = COALESCE(received_by, 'Admin Utama'),
    received_by_user_id = COALESCE(
      received_by_user_id,
      (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
    )
WHERE status = 'Diterima' AND received_by_user_id IS NULL;

UPDATE public.batch_produk_jadi
SET created_by_user_id = COALESCE(
  created_by_user_id,
  public.fn_relasi_user_id('Admin Produksi'),
  (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
)
WHERE created_by_user_id IS NULL;

UPDATE public.transaksi_kasir
SET cashier_user_id = COALESCE(
  cashier_user_id,
  public.fn_relasi_user_id(cashier_by),
  (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
)
WHERE cashier_user_id IS NULL;

UPDATE public.penjualan
SET sold_by_user_id = COALESCE(
  sold_by_user_id,
  public.fn_relasi_user_id(sold_by),
  (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
)
WHERE sold_by_user_id IS NULL;

UPDATE public.roti_terbuang
SET recorded_by_user_id = COALESCE(
  recorded_by_user_id,
  public.fn_relasi_user_id(recorded_by),
  (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
)
WHERE recorded_by_user_id IS NULL;

UPDATE public.proses_produksi
SET started_by_user_id = COALESCE(
      started_by_user_id,
      public.fn_relasi_user_id(started_by),
      (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
    ),
    updated_by_user_id = COALESCE(
      updated_by_user_id,
      started_by_user_id,
      public.fn_relasi_user_id(started_by),
      (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
    ),
    finished_by_user_id = CASE
      WHEN finished_by_user_id IS NOT NULL THEN finished_by_user_id
      WHEN finished_at IS NOT NULL THEN COALESCE(started_by_user_id, public.fn_relasi_user_id(started_by))
      ELSE NULL
    END;

UPDATE public.log_aktivitas
SET user_id = COALESCE(
  user_id,
  public.fn_relasi_user_id(user_name),
  (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
)
WHERE user_id IS NULL;

UPDATE public.permintaan_hapus_data
SET requested_by_user_id = COALESCE(
      requested_by_user_id,
      public.fn_relasi_user_id(requested_by),
      (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
    ),
    decided_by_user_id = CASE
      WHEN decided_by_user_id IS NOT NULL THEN decided_by_user_id
      WHEN decided_by IS NOT NULL AND btrim(decided_by) NOT IN ('', '-') THEN public.fn_relasi_user_id(decided_by)
      ELSE NULL
    END,
    restored_by_user_id = CASE
      WHEN restored_by_user_id IS NOT NULL THEN restored_by_user_id
      WHEN restored_by IS NOT NULL AND btrim(restored_by) NOT IN ('', '-') THEN public.fn_relasi_user_id(restored_by)
      ELSE NULL
    END;

UPDATE public.arsip_hapus_data
SET requested_by_user_id = COALESCE(
      requested_by_user_id,
      public.fn_relasi_user_id(requested_by),
      (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
    ),
    deleted_by_user_id = COALESCE(
      deleted_by_user_id,
      public.fn_relasi_user_id(deleted_by),
      (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
    ),
    restored_by_user_id = CASE
      WHEN restored_by_user_id IS NOT NULL THEN restored_by_user_id
      WHEN restored_by IS NOT NULL AND btrim(restored_by) NOT IN ('', '-') THEN public.fn_relasi_user_id(restored_by)
      ELSE NULL
    END;

UPDATE public.riwayat_perubahan_database
SET user_id = COALESCE(
  user_id,
  (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
)
WHERE user_id IS NULL;

UPDATE public.rekap_peringatan_stok
SET created_by_user_id = (SELECT id FROM public.pengguna WHERE username = 'admin.utama')
WHERE created_by_user_id IS NULL;

INSERT INTO public.produk_bahan (product_id, material_id, qty)
SELECT p.id, m.id, b.value::numeric
FROM public.produk p
CROSS JOIN LATERAL jsonb_each_text(p.bom_json::jsonb) AS b(key, value)
JOIN public.bahan_baku m ON m.id = b.key
WHERE b.value ~ '^[0-9]+([.][0-9]+)?$' AND b.value::numeric > 0
ON CONFLICT (product_id, material_id) DO UPDATE SET qty = EXCLUDED.qty;

WITH ranked_products AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY sort_order, seq) AS rn
  FROM public.produk
)
INSERT INTO public.laporan_produksi_detail (report_id, product_id, qty)
SELECT r.id, rp.id, q.value::int
FROM public.laporan_produksi r
CROSS JOIN LATERAL jsonb_each_text(r.quantities_json::jsonb) AS q(key, value)
JOIN ranked_products rp ON q.key = 'x' || rp.rn::text
WHERE q.value ~ '^[0-9]+$' AND q.value::int > 0
ON CONFLICT (report_id, product_id) DO UPDATE SET qty = EXCLUDED.qty;

INSERT INTO public.transaksi_kasir_item (trx_id, product_id, name_snapshot, qty, price, subtotal, line_no)
SELECT t.id,
       p.id,
       COALESCE(item->>'name', p.name),
       GREATEST(COALESCE((item->>'qty')::int, 0), 0),
       COALESCE((item->>'price')::numeric, 0),
       GREATEST(COALESCE((item->>'qty')::int, 0), 0) * COALESCE((item->>'price')::numeric, 0),
       arr.ord::int
FROM public.transaksi_kasir t
CROSS JOIN LATERAL jsonb_array_elements(t.items_json::jsonb) WITH ORDINALITY AS arr(item, ord)
JOIN public.produk p ON p.id = item->>'productId'
ON CONFLICT (trx_id, line_no) DO NOTHING;

UPDATE public.batch_produk_jadi b
SET report_id = (
  SELECT r.id
  FROM public.laporan_produksi r
  JOIN public.laporan_produksi_detail d ON d.report_id = r.id
  WHERE r.report_date = b.batch_date
    AND d.product_id = b.product_id
  ORDER BY r.id
  LIMIT 1
)
WHERE b.report_id IS NULL;

INSERT INTO public.proses_produksi_tahap (run_id, stage_id, urutan, started_at, finished_at, done_by_user_id)
SELECT r.id,
       COALESCE(st->>'id', 'P' || arr.ord::text),
       arr.ord::int,
       st->>'startedAt',
       st->>'doneAt',
       CASE
         WHEN st->>'doneAt' IS NOT NULL
           THEN COALESCE(public.fn_relasi_user_id(st->>'doneBy'), r.started_by_user_id)
         ELSE NULL
       END
FROM public.proses_produksi r
CROSS JOIN LATERAL jsonb_array_elements(r.stages_json::jsonb) WITH ORDINALITY AS arr(st, ord)
ON CONFLICT (run_id, stage_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.fn_log_perubahan_bahan()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.price IS DISTINCT FROM NEW.price THEN
    INSERT INTO public.riwayat_perubahan_database (sumber, nama_tabel, aksi, id_data, keterangan, user_id)
    VALUES (
      'TRIGGER', 'bahan_baku', 'UBAH_HARGA', NEW.id,
      'Harga ' || NEW.name || ' berubah dari Rp ' || OLD.price || ' menjadi Rp ' || NEW.price,
      NEW.updated_by_user_id
    );
  END IF;

  IF OLD.stock IS DISTINCT FROM NEW.stock AND NEW.stock < NEW.min_stock THEN
    INSERT INTO public.riwayat_perubahan_database (sumber, nama_tabel, aksi, id_data, keterangan, user_id)
    VALUES (
      'TRIGGER', 'bahan_baku', 'STOK_KRITIS', NEW.id,
      'Stok ' || NEW.name || ' turun menjadi ' || NEW.stock || ' ' || NEW.unit ||
      ' (di bawah minimum ' || NEW.min_stock || ' ' || NEW.unit || ')',
      NEW.updated_by_user_id
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_log_status_pengajuan()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.riwayat_perubahan_database (sumber, nama_tabel, aksi, id_data, keterangan, user_id)
    VALUES (
      'TRIGGER', 'pengajuan_bahan', 'UBAH_STATUS', NEW.id,
      'Status pengajuan ' || NEW.id || ' berubah dari ' || OLD.status || ' menjadi ' || NEW.status,
      COALESCE(NEW.decided_by_user_id, NEW.received_by_user_id, NEW.requested_by_user_id)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_log_status_pesanan()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.riwayat_perubahan_database (sumber, nama_tabel, aksi, id_data, keterangan, user_id)
    VALUES (
      'TRIGGER', 'pesanan_pelanggan', 'UBAH_STATUS', NEW.id,
      'Status pesanan ' || NEW.act || ' (' || NEW.id || ') berubah dari ' || OLD.status || ' menjadi ' || NEW.status,
      NEW.updated_by_user_id
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sp_catat_peringatan_stok()
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_jumlah BIGINT := 0;
  v_daftar TEXT := '-';
  v_rekap_id BIGINT;
  v_actor_user_id INTEGER;
BEGIN
  SELECT id INTO v_actor_user_id
  FROM public.pengguna
  WHERE username = 'admin.utama'
  LIMIT 1;

  IF v_actor_user_id IS NULL THEN
    RAISE EXCEPTION 'Pengguna admin.utama diperlukan untuk mencatat rekap stok';
  END IF;

  SELECT
    COUNT(*),
    COALESCE(string_agg(name, ', ' ORDER BY stock ASC), '-')
  INTO v_jumlah, v_daftar
  FROM public.bahan_baku
  WHERE stock < min_stock;

  INSERT INTO public.rekap_peringatan_stok (
    tanggal, jumlah_bahan_kritis, daftar_bahan, created_by_user_id
  )
  VALUES (CURRENT_DATE, v_jumlah, v_daftar, v_actor_user_id)
  RETURNING id INTO v_rekap_id;

  INSERT INTO public.rekap_peringatan_stok_detail (rekap_id, material_id, stock, min_stock, unit)
  SELECT v_rekap_id, id, stock, min_stock, unit
  FROM public.bahan_baku
  WHERE stock < min_stock;

  INSERT INTO public.riwayat_perubahan_database (
    sumber, nama_tabel, aksi, id_data, keterangan, user_id
  )
  VALUES (
    'EVENT',
    'rekap_peringatan_stok',
    'CEK_HARIAN',
    TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD'),
    'Pengecekan harian: ' || v_jumlah || ' bahan kritis (' || v_daftar || ')',
    v_actor_user_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_catat_mutasi_stok(
  p_log_id VARCHAR(64),
  p_log_date VARCHAR(20),
  p_material_id VARCHAR(32),
  p_type VARCHAR(32),
  p_qty NUMERIC,
  p_note TEXT,
  p_user_id INTEGER,
  p_new_stock NUMERIC DEFAULT NULL
)
RETURNS NUMERIC
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_stock NUMERIC;
  v_new_stock NUMERIC;
BEGIN
  IF p_user_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.pengguna WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Pengguna pencatat tidak ditemukan' USING ERRCODE = '23503';
  END IF;

  SELECT stock INTO v_stock
  FROM public.bahan_baku
  WHERE id = p_material_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bahan baku tidak ditemukan' USING ERRCODE = '23503';
  END IF;

  IF p_type = 'Masuk' THEN
    IF p_qty IS NULL OR p_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah barang masuk harus lebih dari nol' USING ERRCODE = '23514';
    END IF;
    v_new_stock := v_stock + p_qty;
  ELSIF p_type = 'Keluar' THEN
    IF p_qty IS NULL OR p_qty <= 0 OR p_qty > v_stock THEN
      RAISE EXCEPTION 'Jumlah pengeluaran melebihi stok tersedia' USING ERRCODE = '23514';
    END IF;
    v_new_stock := v_stock - p_qty;
  ELSIF p_type = 'Penyesuaian' THEN
    IF p_new_stock IS NULL OR p_new_stock < 0 THEN
      RAISE EXCEPTION 'Stok penyesuaian harus nol atau lebih' USING ERRCODE = '23514';
    END IF;
    v_new_stock := p_new_stock;
  ELSE
    RAISE EXCEPTION 'Jenis mutasi stok tidak valid' USING ERRCODE = '23514';
  END IF;

  UPDATE public.bahan_baku
  SET stock = v_new_stock,
      updated_by_user_id = p_user_id
  WHERE id = p_material_id;

  INSERT INTO public.riwayat_stok_bahan (
    id, log_date, material_id, type, qty, note, created_by_user_id
  )
  VALUES (
    p_log_id, p_log_date, p_material_id, p_type, p_qty, p_note, p_user_id
  );

  RETURN v_new_stock;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_terima_pengajuan_bahan(
  p_request_id VARCHAR(64),
  p_user_id INTEGER,
  p_log_id VARCHAR(64),
  p_log_date VARCHAR(20),
  p_note TEXT
)
RETURNS NUMERIC
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_material_id VARCHAR(32);
  v_qty NUMERIC;
  v_status VARCHAR(32);
  v_name VARCHAR(120);
  v_stock NUMERIC;
BEGIN
  SELECT material_id, qty, status INTO v_material_id, v_qty, v_status
  FROM public.pengajuan_bahan
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pengajuan bahan tidak ditemukan' USING ERRCODE = 'P0002';
  END IF;

  IF v_status <> 'Disetujui' THEN
    RAISE EXCEPTION 'Pengajuan harus disetujui dan belum diterima' USING ERRCODE = 'P0001';
  END IF;

  IF v_qty IS NULL OR v_qty <= 0 THEN
    RAISE EXCEPTION 'Jumlah pengajuan tidak valid' USING ERRCODE = '23514';
  END IF;

  SELECT name INTO v_name
  FROM public.pengguna
  WHERE id = p_user_id;

  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Pengguna pencatat tidak ditemukan' USING ERRCODE = '23503';
  END IF;

  UPDATE public.bahan_baku
  SET stock = stock + v_qty,
      updated_by_user_id = p_user_id
  WHERE id = v_material_id
  RETURNING stock INTO v_stock;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bahan baku pengajuan tidak ditemukan' USING ERRCODE = '23503';
  END IF;

  UPDATE public.pengajuan_bahan
  SET status = 'Diterima',
      received_by = v_name,
      received_by_user_id = p_user_id,
      received_at = NOW()
  WHERE id = p_request_id;

  INSERT INTO public.riwayat_stok_bahan (
    id, log_date, material_id, type, qty, note, created_by_user_id, request_id
  )
  VALUES (
    p_log_id, p_log_date, v_material_id, 'Masuk', v_qty, p_note, p_user_id, p_request_id
  );

  RETURN v_stock;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'produk_bahan',
    'laporan_produksi_detail',
    'transaksi_kasir_item',
    'proses_produksi_tahap',
    'rekap_peringatan_stok_detail'
  ])
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END;
$$;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON FUNCTION public.sp_catat_peringatan_stok() TO service_role;
REVOKE ALL ON FUNCTION public.sp_catat_peringatan_stok() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_catat_mutasi_stok(VARCHAR, VARCHAR, VARCHAR, VARCHAR, NUMERIC, TEXT, INTEGER, NUMERIC) TO service_role;
REVOKE ALL ON FUNCTION public.fn_catat_mutasi_stok(VARCHAR, VARCHAR, VARCHAR, VARCHAR, NUMERIC, TEXT, INTEGER, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_terima_pengajuan_bahan(VARCHAR, INTEGER, VARCHAR, VARCHAR, TEXT) TO service_role;
REVOKE ALL ON FUNCTION public.fn_terima_pengajuan_bahan(VARCHAR, INTEGER, VARCHAR, VARCHAR, TEXT) FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.fn_relasi_user_id(TEXT);

NOTIFY pgrst, 'reload schema';
