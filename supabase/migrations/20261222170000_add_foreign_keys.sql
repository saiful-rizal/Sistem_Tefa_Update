-- ============================================================================
-- Add foreign key constraints so relations are visible in Supabase Schema
-- Visualizer (lines between tables).
-- ============================================================================

-- riwayat_stok_bahan -> bahan_baku
ALTER TABLE public.riwayat_stok_bahan
  ADD CONSTRAINT fk_riwayat_stok_bahan_baku
  FOREIGN KEY (material_id) REFERENCES public.bahan_baku (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- pesanan_pelanggan -> produk
ALTER TABLE public.pesanan_pelanggan
  ADD CONSTRAINT fk_pesanan_produk
  FOREIGN KEY (product_id) REFERENCES public.produk (id)
  ON DELETE SET NULL ON UPDATE CASCADE;

-- pengajuan_bahan -> bahan_baku
ALTER TABLE public.pengajuan_bahan
  ADD CONSTRAINT fk_pengajuan_bahan_baku
  FOREIGN KEY (material_id) REFERENCES public.bahan_baku (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- batch_produk_jadi -> produk
ALTER TABLE public.batch_produk_jadi
  ADD CONSTRAINT fk_batch_produk
  FOREIGN KEY (product_id) REFERENCES public.produk (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- penjualan -> produk
ALTER TABLE public.penjualan
  ADD CONSTRAINT fk_penjualan_produk
  FOREIGN KEY (product_id) REFERENCES public.produk (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- penjualan -> transaksi_kasir
ALTER TABLE public.penjualan
  ADD CONSTRAINT fk_penjualan_transaksi
  FOREIGN KEY (trx_id) REFERENCES public.transaksi_kasir (id)
  ON DELETE SET NULL ON UPDATE CASCADE;

-- roti_terbuang -> produk
ALTER TABLE public.roti_terbuang
  ADD CONSTRAINT fk_roti_terbuang_produk
  FOREIGN KEY (product_id) REFERENCES public.produk (id)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- proses_produksi -> produk
ALTER TABLE public.proses_produksi
  ADD CONSTRAINT fk_proses_produksi_produk
  FOREIGN KEY (product_id) REFERENCES public.produk (id)
  ON DELETE CASCADE ON UPDATE CASCADE;
