-- ============================================================================
-- Keamanan Supabase:
--   1. Izinkan pengaturan bernilai JSON null (approved_plan dapat dikosongkan).
--   2. Cegah email ganda pada tabel pengguna.
--   3. Aktifkan RLS di seluruh tabel public.
--   4. View memakai hak akses pemanggil (security_invoker).
--   5. Cabut seluruh akses anon/authenticated; hanya service_role (backend
--      Vercel) yang boleh membaca/menulis data.
-- ============================================================================

ALTER TABLE public.pengaturan_aplikasi ALTER COLUMN value_json DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_pengguna_email ON public.pengguna (email);

-- 1. Aktifkan RLS untuk semua tabel public (tanpa policy = tertutup total
--    bagi anon/authenticated; service_role tetap melewati RLS).
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.relname);
  END LOOP;
END
$$;

-- 2. View mengikuti hak akses & RLS pemanggil.
ALTER VIEW public.v_daftar_bahan_baku SET (security_invoker = true);
ALTER VIEW public.v_daftar_produk SET (security_invoker = true);
ALTER VIEW public.v_produk_terlaris SET (security_invoker = true);
ALTER VIEW public.v_pengajuan_bahan_aktif SET (security_invoker = true);
ALTER VIEW public.v_pesanan_aktif SET (security_invoker = true);
ALTER VIEW public.v_rekap_penjualan_harian SET (security_invoker = true);

-- 3. Pastikan service_role (dipakai backend Vercel) tetap punya akses penuh.
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- 4. Cabut akses anon/authenticated dan PUBLIC atas skema, tabel, sequence,
--    serta fungsi di schema public.
REVOKE ALL ON SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- 5. Objek baru di schema public juga tidak otomatis terbuka untuk publik.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO service_role;

NOTIFY pgrst, 'reload schema';
