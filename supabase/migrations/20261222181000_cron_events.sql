-- ============================================================================
-- Events MySQL -> pg_cron (Supabase)
--   evt_cek_bahan_kritis_harian  : tiap hari 07:00 WIB -> sp_catat_peringatan_stok()
--   evt_bersihkan_log_lama_bulanan: tiap hari 02:00 WIB -> sp_bersihkan_log_lama(90)
-- pg_cron memakai UTC: 07:00 WIB = 00:00 UTC, 02:00 WIB = 19:00 UTC (hari sebelumnya)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Hapus jadwal lama bila ada (idempotent saat re-run)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'evt_cek_bahan_kritis_harian') THEN
    PERFORM cron.unschedule('evt_cek_bahan_kritis_harian');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'evt_bersihkan_log_lama_bulanan') THEN
    PERFORM cron.unschedule('evt_bersihkan_log_lama_bulanan');
  END IF;
END;
$$;

-- 07:00 WIB (00:00 UTC) setiap hari
SELECT cron.schedule(
  'evt_cek_bahan_kritis_harian',
  '0 0 * * *',
  $$ SELECT public.sp_catat_peringatan_stok(); $$
);

-- 02:00 WIB (19:00 UTC) setiap hari
SELECT cron.schedule(
  'evt_bersihkan_log_lama_bulanan',
  '0 19 * * *',
  $$ SELECT public.sp_bersihkan_log_lama(90); $$
);
