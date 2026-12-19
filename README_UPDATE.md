# Sistem Manajemen Produksi TEFA Bakery

Aplikasi web dengan arsitektur **React JS (Frontend) ⇄ REST API HTTP/JSON (Express Backend) ⇄ Database MySQL** untuk mengelola produksi bakery, persediaan, pesanan, dan penjualan.

## Arsitektur Sistem

- **Frontend:** React 18 + Vite (`src/`), terhubung ke backend melalui `src/lib/api.js` (proxy `/api` di `vite.config.js`).
- **Backend Server:** Node.js + Express (`server/index.js`, `server/queries.js`, `server/db.js`, `server/seed.js`).
- **Database:** MySQL 8.0 (`server/schema.sql`) dengan 15 tabel relasional (`users`, `app_settings`, `products`, `materials`, `stock_logs`, `orders`, `production_reports`, `purchase_requests`, `production_batches`, `transactions`, `sales`, `waste_logs`, `production_runs`, `audit_logs`, `delete_requests`).

## Menjalankan Aplikasi

Persyaratan: Node.js, npm, dan MySQL Server (atau Docker / Laragon / XAMPP).

1. **Siapkan konfigurasi `.env`:**
   Salin `.env.example` menjadi `.env` lalu sesuaikan kredensial MySQL (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`).

2. **Jalankan MySQL:**
   Jika menggunakan Docker:
   ```powershell
   docker compose up -d
   ```
   Atau jalankan MySQL lokal (Laragon/XAMPP/MySQL Server). Saat backend dijalankan, database dan seluruh tabel di `server/schema.sql` otomatis dibuat dan diisi data awal jika masih kosong.

3. **Pasang dependensi & jalankan Backend + Frontend:**
   ```powershell
   npm install
   npm run server
   ```
   Pada terminal lain:
   ```powershell
   npm run dev
   ```
   Buka URL yang ditampilkan Vite (umumnya `http://localhost:5173`).

4. **Perintah tambahan:**
   ```powershell
   npm run db:seed     # Mengisi data awal jika tabel masih kosong
   npm run db:reset    # Mengembalikan seluruh data MySQL ke data awal
   npm run build       # Build produksi React ke folder dist/
   npm start           # Menjalankan server Express (melayani API + dist/ jika sudah di-build)
   ```

## Akun Demo

Akun tersimpan pada tabel `users` di MySQL (password di-hash dengan `scrypt`):

| Nama pengguna | Kata sandi | Peran |
|---|---|---|
| `admin.utama` | `utama123` | Admin Utama |
| `admin.produksi` | `produksi123` | Admin Produksi |
| `kasir` | `kasir123` | Kasir |
