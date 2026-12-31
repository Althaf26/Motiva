# Phase 7.4 · Navigasi App Shell, kendaraan aktif dan cache baca

E-10m menyetujui eksekusi paket. Buka `/rider-preview/beranda` pada origin yang sama setelah login rider legacy. Beranda dan Garasi membaca API v1. Tujuan lain menggunakan shell dengan status modul dan tautan legacy. Scope ini mempertahankan katalog DS V2 di `/rider-preview` dan verifikasi sesi di `/rider-preview/sesi`. [Keputusan dan acceptance](PHASE_7_4_NAVIGATION_VEHICLE_CACHE_DISCUSSION.md)

- [App Shell](../../src/rider/app/AppShell.tsx) memakai sidebar desktop dan bottom nav mobile sesuai page 07. [Beranda dan Garasi](../../src/rider/app/RiderSection.tsx) menampilkan snapshot baca, pemilih motor aktif, trigger retry lokal dan opsi legacy. Perbandingan visual menggunakan frame Beranda 226923/231615. Aksi mutasi servis dan odometer pada freeze merupakan pekerjaan modul terkait.
- [Pemilihan kendaraan](../../src/rider/app/vehicle-context.ts) memvalidasi konteks eksplisit terhadap daftar akun, lalu memakai pilihan tab, motor utama atau urutan server. Pemilihan tampilan tidak menulis motor utama. Deep link tidak sah memiliki status dan aksi pemulihan.
- [Adapter baca privat](../../src/rider/app/private-read.ts) memeriksa sesi sebelum dan sesudah membaca, memproses 401 melalui pemulihan sesi dan menggunakan sinyal pembatalan. [QueryClient](../../src/rider/app/queries.ts) terisolasi per sesi di tab. Pin `@tanstack/react-query@5.109.0`. Daftar fresh 30 detik, dashboard 15 detik, query tanpa pemakai bertahan lima menit. Resume dan reconnect memvalidasi sesi sebelum memuat query stale. [Pengelola sesi bersama](../../src/rider/session/use-rider-session.ts) juga dipakai rute verifikasi paket sebelumnya.

## Bukti lokal

Build terisolasi dari checkout `8cea2a3` tanpa `.env` memakai macOS arm64, Node 24.20.0 dan Next.js 16.5.3. Build, typecheck, 50 unit, 3 DOM, indeks 46 operasi API dan verifikasi 671 artefak freeze lulus. `tests/rider-read.test.ts` memeriksa resolusi konteks, dedup baca, ambang freshness, pembuangan query tidak aktif, batas retry dan penolakan respons setelah sesi hilang.

Chromium lokal 158.0.8127.18 memakai fixture terkontrol. Ukuran 320×568, 390×844, 568×320, 768×1024, 1024×768 dan 1440×900 memeriksa visibilitas sidebar/bottom nav, fokus dan overflow horizontal. Pemeriksaan jaringan tambahan mengonfirmasi satu validasi sesi dan satu pembacaan per kunci stale aktif setelah reconnect. Fixture 503 → 429 memeriksa satu retry otomatis, blokir hingga `Retry-After` dan pemulihan daftar setelah jeda.

Run awal menemukan pembacaan ganda saat Strict Mode mengulang efek pada development. Pembacaan sekarang berbagi request dalam sesi yang sama, dan pembuangan cache serta pembatalan request terikat pada akhir sesi. Pemeriksaan fokus awal juga terpengaruh modalitas klik. Tes sekarang memakai Tab dan Shift+Tab untuk memverifikasi `:focus-visible`.

## Integrasi GitHub Actions

[Run 53047529423](https://github.com/Althaf26/Motiva/actions/runs/53047529423) lulus pada source `8cea2a3`, Ubuntu 24.04 x64, Node 22, PostgreSQL 17/PostGIS 3.5 disposable dan Chromium 145.0.7632.6. Build, typecheck, 46 operasi API, 50 unit, 3 DOM, 11 integrasi DB dan 84 pemeriksaan HTTP lulus tanpa skip pada suite Node.

| Cakupan | Hasil dari smoke |
|---|---|
| SC-09-01/02/03/06 | Beranda dan Garasi bisa dibuka serta dinavigasi dengan Back/Forward. Fokus keyboard, CTA dan akses Pengingat/Profil lulus di enam viewport dan dua tema. |
| SC-03-01 | Data daftar dan dashboard dibaca dari API v1 pada akun sintetis. A → B → A dengan request B ditahan, URL kendaraan saat reload, pemulihan ID tidak valid dan nol request mutasi kendaraan lulus. |
| SC-08-01 sampai SC-08-04 | Pembacaan fresh dipakai ulang, dashboard stale dimuat sekali, snapshot offline ditandai, cold recovery disimulasikan dengan kegagalan refresh pada dokumen baru, dan 404 simulasi menutup snapshot. Login akun kedua tidak membawa cache akun pertama. |
| Regresi paket sesi | Smoke dua tab, pencabutan idempoten setelah respons hilang, fallback tanpa Web Locks dan akses portal dengan worker legacy aktif lulus. |
| Regresi bengkel | Login, persetujuan QR, penyelesaian servis, dan pembacaan ulang tepat satu catatan di histori lulus. |

## Batas bukti

Tampilan Beranda dan Garasi berfokus pada kerangka navigasi serta operasi baca. Status skenario kanonik untuk modul, arsip/restore, QA perangkat fisik, pembaca layar dan cutover tetap mengikuti gate masing-masing. [Matriks](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
