# Sistem Manajemen Produksi TEFA Bakery

Aplikasi web dengan arsitektur **React JS (Frontend di Vercel) → Vercel Serverless Function (`api/`) → Supabase PostgreSQL** untuk mengelola produksi bakery, persediaan, pesanan, dan penjualan.

## Arsitektur Sistem

- **Frontend:** React 18 + Vite (`src/`), terhubung ke backend melalui `src/lib/api.js`.
- **Backend API:** Vercel Serverless Function (`api/index.js`) yang melayani seluruh endpoint `/api/*` (rewrite di `vercel.json`). Logika backend berada di `lib/supabase-api.js`, `lib/seed.js`, `lib/db-ops.js`, `lib/supabase.js`, dan `lib/passwords.js`.
- **Database:** Supabase PostgreSQL (project `oxwzmhhwfjwfvwxkczga` / `tefabakery`) dengan 16 tabel utama, tabel riwayat/rekap, 6 view, trigger, fungsi `sp_*`, dan 2 job `pg_cron`.
- **Keamanan data:** RLS aktif di semua tabel `public`, akses `anon`/`authenticated` dicabut, dan backend hanya memakai `SUPABASE_SERVICE_ROLE_KEY` di sisi server. Frontend tidak pernah menerima service role key.

## Konfigurasi Environment

Salin `.env.example` menjadi `.env` untuk pengembangan lokal, lalu isi:

| Variabel | Keterangan |
|---|---|
| `SUPABASE_URL` | URL project Supabase, mis. `https://oxwzmhhwfjwfvwxkczga.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key Supabase (hanya untuk server/CLI, jangan pernah dipakai di browser) |

Untuk Vercel, tambahkan kedua variabel tersebut di **Project Settings → Environment Variables** (Production, Preview, Development). Di Vercel, keduanya sudah tersedia otomatis untuk fungsi `api/index.js`; tidak perlu prefix `VITE_`.

## Menjalankan & Deploy

Persyaratan: Node.js 22.x, npm, dan Supabase CLI (opsional untuk migrasi).

```powershell
npm install
npm run dev          # jalankan frontend Vite (http://localhost:5173)
npm run dev:vercel   # jalankan frontend + fungsi /api lokal lewat Vercel CLI
npm run build        # build produksi React ke folder dist/
```

Deploy ke Vercel production:

```powershell
vercel deploy --prod --project optimation-tefa-bakery-polije --scope saiful-rizals-projects-0615075e --yes
```

URL production: https://optimation-tefa-bakery-polije-ten.vercel.app

## Mengelola Database Supabase

```powershell
supabase link --project-ref oxwzmhhwfjwfvwxkczga   # sekali saja (jika belum tertaut)
supabase db push --linked --yes                    # terapkan migrasi di supabase/migrations/
npm run db:seed                                    # isi data awal jika tabel produk masih kosong
npm run db:reset                                   # kembalikan data ke awal (tanpa menghapus akun)
```

- Migrasi `supabase/migrations/` berisi skema awal, foreign key, view/trigger/fungsi, `pg_cron`, dan migrasi keamanan (`20261223120000_security_rls.sql`).
- Seed diambil dari `src/data/tefa-data.json` dan `createDemoData()` di `src/lib/demo-data.js`.
- `npm run db:seed` / `db:reset` membutuhkan `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` di `.env`.

## Endpoint API (`/api/*`)

Semua endpoint mengembalikan JSON dan mengikuti kontrak yang dipakai `src/lib/api.js`:

- `GET /api/health`, `GET /api/bootstrap`, `POST /api/reset`
- `POST /api/auth/login`, `POST /api/users`, `DELETE /api/users/:username`
- `PUT /api/settings/:key`
- `POST|PATCH /api/products`, `POST|PATCH|DELETE /api/materials`
- `POST /api/stock-logs`, `POST|PATCH /api/orders`
- `POST /api/production-reports`, `POST /api/sales`, `POST /api/waste/discard-expired`, `POST /api/transactions`
- `POST|PATCH /api/production-runs`
- `POST|PATCH /api/purchase-requests` (+ `/:id/decide`, `/:id/receive`)
- `POST|PATCH /api/delete-requests`, `DELETE /api/records/:targetType/:targetId`, `PATCH /api/delete-archive/:id/restore`
- `POST /api/audit-logs`

## Akun Demo

Akun tersimpan pada tabel `pengguna` di Supabase (kata sandi di-hash dengan `scrypt`):

| Nama pengguna | Kata sandi | Peran |
|---|---|---|
| `admin.utama` | `utama123` | Admin Utama |
| `admin.utama.biasa` | `utama456` | Admin Utama (Biasa) |
| `admin.produksi` | `produksi123` | Admin Produksi |
| `kasir` | `kasir123` | Kasir |
