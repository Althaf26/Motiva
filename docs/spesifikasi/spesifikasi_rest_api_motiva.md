# Spesifikasi REST API (`/api/v1`) — Motiva

## 1. Konvensi Global
* **Base URL:** `https://api.motiva.id/v1` (sesuaikan dengan domain produksi)
* **Auth Header:** `Authorization: Bearer {jwt_access_token}`
* **Success Response:** `{ "success": true, "data": { ... }, "meta": { "timestamp": "ISO-8601" } }`
* **Error Response:** `{ "success": false, "error": { "code": "ERROR_CODE", "message": "...", "details": {} } }`

## 2. Daftar Endpoint

### Auth & User
* `POST /auth/google` — Login/register Google OAuth
* `POST /auth/otp/request` — Kirim OTP WA/Email
* `POST /auth/otp/verify` — Verifikasi OTP → JWT
* `POST /auth/refresh` — Refresh access token
* `GET /me` — Profil user, tier langganan, daftar motor ringkas
* `POST /me/push-subscriptions` — Daftarkan Web Push PWA

### Garasi & Dashboard
* `GET /component-templates?transmission=matic_cvt` — Master template komponen
* `GET /vehicles` — Daftar motor pengguna
* `POST /vehicles` — Tambah motor + inisialisasi komponen awal (atomik)
* `GET /vehicles/:vehicleId/dashboard` — Info motor, ringkasan zona visual, komponen terurut dari `effective_life_pct` terendah
* `PATCH /vehicles/:vehicleId` — Update profil motor / pengaturan auto-estimate
* `DELETE /vehicles/:vehicleId` — Hapus motor

### Komponen & Odometer
* `POST /vehicles/:vehicleId/components` — Tambah komponen kustom/template
* `PATCH /vehicles/:vehicleId/components/:compId` — Ubah interval atau nonaktifkan komponen
* `POST /vehicles/:vehicleId/odometer` — Update odometer manual (dukung `force_override`)
* `POST /vehicles/:vehicleId/odometer/ocr` — Ekstrak angka speedometer dari foto (Pro)
* `GET /vehicles/:vehicleId/odometer/logs` — Riwayat odometer

### Servis & Analitik
* `GET /vehicles/:vehicleId/service-records` — Riwayat servis
* `POST /vehicles/:vehicleId/service-records` — Catat servis mandiri dalam 1 transaksi (simpan record, update odometer jika maju, reset komponen `action === 'replace'` ke 100%)
* `DELETE /vehicles/:vehicleId/service-records/:recordId` — Hapus catatan servis
* `GET /vehicles/:vehicleId/analytics/cost?year=2026` — Analitik biaya & `Rp/km` (Pro)
* `GET /vehicles/:vehicleId/service-records/export-pdf` — Ekspor buku servis PDF (Pro)

### Trip & Wear Receipt
* `POST /vehicles/:vehicleId/trips` — Simpan trip selesai, tambah odometer, hitung `wear_snapshot_json`
* `GET /vehicles/:vehicleId/trips` — Daftar trip
* `GET /vehicles/:vehicleId/trips/:tripId` — Detail trip + GeoJSON + Wear Snapshot
* `DELETE /vehicles/:vehicleId/trips/:tripId` — Hapus trip

### Bengkel & QR Handover (B2B2C)
* `GET /workshops/nearby?lat=&lng=&radius_km=10&official_only=true` — Pencarian bengkel terdekat (PostGIS `ST_DWithin`)
* `GET /workshops/:slug` — Profil lengkap bengkel
* `POST /workshop/handover/sessions` — Bengkel membuat sesi QR (`status: pending`, TTL 15 menit)
* `GET /handover/sessions/:token` — Rider melihat identitas bengkel setelah scan QR
* `POST /handover/sessions/:token/authorize` — Rider mengizinkan akses untuk `vehicle_id` (`status: connected`)
* `GET /workshop/handover/sessions/:token/vehicle` — Bengkel membaca status komponen motor (tanpa data GPS/trip pribadi)
* `POST /workshop/handover/sessions/:token/complete` — Mekanik simpan servis 1-tap (`is_verified_partner = true`, reset komponen ke 100%, tutup sesi)
* `GET /workshop/customers` — Histori pelanggan bengkel mitra

## 3. Background Cron Jobs
1. **00:30 WIB (Harian):** Tambahkan `daily_avg_km` pada kendaraan dengan `auto_estimate_enabled = true` sesuai `auto_estimate_days`.
2. **08:00 WIB (Harian):** Cek komponen berstatus `yellow`/`red`, validasi `notification_logs` agar tidak spam dalam siklus servis yang sama, kirim Web Push/WA.
3. **Tiap 5 Menit:** Ubah `handover_sessions` yang melewati `expires_at` menjadi `expired`.