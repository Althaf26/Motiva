# Indeks API Motiva

Awalan semua rute ialah `/api/v1`. Gunakan metode dan jalur di bawah, lalu ganti parameter berawalan tanda titik dua dengan nilai sebenarnya. Nama parameter kueri dan contoh muatan dijelaskan dalam panduan per modul.

Kirim JSON UTF-8. Nama kolom permintaan dapat memakai camelCase atau snake_case. Respons memakai camelCase. Sertakan `Authorization: Bearer <accessToken>` untuk akses akun. Refresh menggunakan cookie HttpOnly. Peran, paket, dan kepemilikan diperiksa server.

Respons JSON yang berhasil memuat `success`, `data` dan `meta.timestamp`. Ekspor PDF mengembalikan berkas biner. Untuk kegagalan gunakan `error.code`, `error.message` dan `error.details`. Cantumkan `X-Request-ID` saat melaporkan masalah. Jangan kirim token atau OTP dalam laporan.

## 34 operasi dalam spesifikasi

| Operasi | Akses | Kegunaan |
| --- | --- | --- |
| `POST /auth/google` | Sesi atau publik | Login/register Google OAuth |
| `POST /auth/otp/request` | Sesi atau publik | Kirim OTP WA/Email |
| `POST /auth/otp/verify` | Sesi atau publik | Verifikasi OTP → JWT |
| `POST /auth/refresh` | Sesi atau publik | Refresh access token |
| `GET /me` | Akun | Profil user, tier langganan, daftar motor ringkas |
| `POST /me/push-subscriptions` | Akun | Daftarkan Web Push PWA |
| `GET /component-templates` | Akun | Master template komponen |
| `GET /vehicles` | Akun | Daftar motor pengguna |
| `POST /vehicles` | Akun | Tambah motor + inisialisasi komponen awal (atomik) |
| `GET /vehicles/:vehicleId/dashboard` | Akun | Info motor, ringkasan zona visual, komponen terurut dari `effective_life_pct` terendah |
| `PATCH /vehicles/:vehicleId` | Akun | Update profil motor / pengaturan auto-estimate |
| `DELETE /vehicles/:vehicleId` | Akun | Hapus motor |
| `POST /vehicles/:vehicleId/components` | Akun | Tambah komponen kustom/template |
| `PATCH /vehicles/:vehicleId/components/:compId` | Akun | Ubah interval atau nonaktifkan komponen |
| `POST /vehicles/:vehicleId/odometer` | Akun | Update odometer manual (dukung `force_override`) |
| `POST /vehicles/:vehicleId/odometer/ocr` | Pro | Ekstrak angka speedometer dari foto (Pro) |
| `GET /vehicles/:vehicleId/odometer/logs` | Akun | Riwayat odometer |
| `GET /vehicles/:vehicleId/service-records` | Akun | Riwayat servis |
| `POST /vehicles/:vehicleId/service-records` | Akun | Catat servis mandiri dalam 1 transaksi (simpan record, update odometer jika maju, reset komponen `action === 'replace'` ke 100%) |
| `DELETE /vehicles/:vehicleId/service-records/:recordId` | Akun | Hapus catatan servis |
| `GET /vehicles/:vehicleId/analytics/cost` | Pro | Analitik biaya & `Rp/km` (Pro) |
| `GET /vehicles/:vehicleId/service-records/export-pdf` | Pro | Ekspor buku servis PDF (Pro) |
| `POST /vehicles/:vehicleId/trips` | Akun | Simpan trip selesai, tambah odometer, hitung `wear_snapshot_json` |
| `GET /vehicles/:vehicleId/trips` | Akun | Daftar trip |
| `GET /vehicles/:vehicleId/trips/:tripId` | Akun | Detail trip + GeoJSON + Wear Snapshot |
| `DELETE /vehicles/:vehicleId/trips/:tripId` | Akun | Hapus trip |
| `GET /workshops/nearby` | Akun | Pencarian bengkel terdekat (PostGIS `ST_DWithin`) |
| `GET /workshops/:slug` | Akun | Profil lengkap bengkel |
| `POST /workshop/handover/sessions` | Mitra | Bengkel membuat sesi QR (`status: pending`, TTL 15 menit) |
| `GET /handover/sessions/:token` | Pengendara | Rider melihat identitas bengkel setelah scan QR |
| `POST /handover/sessions/:token/authorize` | Pengendara | Rider mengizinkan akses untuk `vehicle_id` (`status: connected`) |
| `GET /workshop/handover/sessions/:token/vehicle` | Mitra | Bengkel membaca status komponen motor (tanpa data GPS/trip pribadi) |
| `POST /workshop/handover/sessions/:token/complete` | Mitra | Mekanik simpan servis 1-tap (`is_verified_partner = true`, reset komponen ke 100%, tutup sesi) |
| `GET /workshop/customers` | Mitra | Histori pelanggan bengkel mitra |

## 20 operasi tambahan

| Operasi | Akses | Kegunaan |
| --- | --- | --- |
| `DELETE /me/push-subscriptions` | Akun | Lepaskan langganan perangkat |
| `GET /config` | Sesi atau publik | Konfigurasi publik tanpa kunci rahasia |
| `GET /fleet/overview` | Pro | Ringkasan perawatan beberapa motor milik pengendara Pro |
| `GET /garage/setup` | Akun | Katalog terverifikasi, draf akun dan status simpan |
| `GET /health` | Sesi atau publik | Kesiapan PostgreSQL, PostGIS dan preset |
| `GET /me/onboarding` | Akun | Baca status onboarding rider |
| `GET /vehicles/:vehicleId/lifecycle` | Akun | Baca status dan histori pengingat kendaraan |
| `GET /vehicles/:vehicleId/service-records/:recordId` | Akun | Baca satu catatan servis |
| `GET /workshop/handover/sessions/:token` | Mitra | Pantau status dan batas waktu sesi bengkel |
| `GET /workshop/me` | Mitra | Daftar bengkel yang dikelola akun |
| `PATCH /me/onboarding` | Akun | Simpan pilihan Nanti saja |
| `PATCH /me/preferences` | Akun | Ubah kanal pengingat |
| `POST /auth/claim` | Sesi atau publik | Google Sign-In dan klaim identitas akun lama |
| `POST /auth/email` | Sesi atau publik | Registrasi rider, verifikasi email, masuk dan reset kata sandi |
| `POST /auth/logout` | Sesi atau publik | Cabut sesi aktif dan hapus cookie |
| `POST /auth/session/revoke` | Sesi atau publik | Cabut sesi asal berdasarkan bearer tanpa mengubah cookie |
| `POST /garage/setup` | Akun | Kelola draf, tinjau dan konfirmasi tambah motor |
| `POST /handover/sessions/:token/revoke` | Pengendara | Cabut izin berbagi kendaraan |
| `POST /vehicles/:vehicleId/lifecycle` | Akun | Arsipkan atau pulihkan kendaraan |
| `POST /workshop/handover/sessions/:token/revoke` | Mitra | Batalkan sesi dari sisi bengkel |

## Panduan per modul

[Akun](auth.md) · [Garasi](garage.md) · [Servis dan perjalanan](records.md) · [Bengkel](workshop.md) · [Armada](fleet.md) · [Worker](jobs.md)

Jalankan `npm run check:api` untuk memeriksa pemetaan metode dan jalur ke ekspor Route Handler. Pengujian perilaku dijalankan secara terpisah. Perbarui dokumen ini melalui `npm run check:api -- --write`.

