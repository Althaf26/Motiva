# Phase 7.3 · Fondasi rider

Altop menyetujui paket pertama dan CI pada branch khusus tanpa merge (E-10g). Jalankan `npm run dev` di lingkungan uji lalu buka [preview lokal](http://127.0.0.1:3000/rider-preview). Halaman ini hanya menampilkan contoh statis DS V2. Root, `/workshop`, sesi API, manifest PWA dan service worker tetap milik aplikasi lama. Tidak ada cutover.

## Implementasi

- [Layout preview](../../src/app/rider-preview/layout.tsx) memasang tema pada elemen HTML rider sehingga overlay di dalam body mewarisi token yang sama. [Token server](../../src/rider/foundation/tokens.ts) menghasilkan CSS custom properties dari [41 token](../handoff/Tokens.json) dan [31 gaya teks](../../design/phase-6/frozen/Typography.json). Contoh pemakaian di [CSS Module](../../src/app/rider-preview/page.module.css) mencakup `var(--surface-default)`, `var(--space-16)` dan `font: var(--numbers-44-bold-50)`.
- [Tema](../../src/rider/foundation/ThemePicker.tsx) mengikuti OS secara default. Pilihan eksplisit dibaca sebelum hidrasi dari `motiva.rider.theme` dan disinkronkan antartab pada origin dan profil yang sama. Nilai rusak kembali ke Sistem. Saat penyimpanan ditolak, kontrol menampilkan pemberitahuan dan perubahan hanya berlaku sementara. Buka **Tema perekaman** untuk menguji override lokal. Menutup atau memuat ulang mengakhiri override tanpa mengubah preferensi global. Tidak ada GPS aktif.
- Wordmark terang/gelap dan favicon bersumber dari [Switchback V2](../../brand/motiva-v2/). DM Sans Regular/Bold WOFF v4.004 memakai aset lokal yang sudah ada. [Barlow Semi Condensed Bold 700 resmi v1.408](https://github.com/jpt/barlow/blob/v1.408/fonts/woff2/BarlowSemiCondensed-Bold.woff2) di-host lokal, SHA-256 `661ebb31b856a340049cc9d1078771f01c19098c19c721e14773151a49b8c04d`. [Lisensi SIL OFL](../../public/rider/fonts/) menyertai font. Verifikasi metadata melalui fontkit dan font yang benar-benar dipakai melalui Chromium DevTools.

## Bukti lokal · 30 Desember 2026

Source [4e6e8e7](https://github.com/Althaf26/Motiva/commit/4e6e8e7217350e55098836dec86176130b258033), macOS arm64, Node 24.20.0, Next.js 16.5.3. Salinan terisolasi tanpa `.env` dan tanpa koneksi ke DB pengguna. `npm run build`, `npm run typecheck`, `npm run check:api` (45 operasi), `npm test` (46) dan `npm run test:client` (3) lulus. `python3 docs/development/verify_starter.py` memverifikasi 671 artefak lokal termasuk 654 PNG. Native Wave 2 SHA-256 `d0d63665ecd9f9609c077d17db0e5b25474fba63dcc6d6166c669540571b157e`.

[Smoke Playwright](../../.github/scripts/foundations-smoke.cjs) memakai Chromium 158.0.8127.18 lokal pada build produksi, data contoh dari frame DS V2 dan profil browser terisolasi. Perintah berikut memakai Playwright 1.58.2 di luar dependensi proyek, server loopback dengan `APP_URL` yang sama, serta direktori bukti lokal di luar Git. `CHROMIUM_PATH` opsional untuk browser lokal.

```sh
APP_URL=http://127.0.0.1:31743 NODE_PATH="$TOOLS/node_modules" SCREENSHOTS="$EVIDENCE" node .github/scripts/foundations-smoke.cjs
```

| Rujukan | Pemeriksaan terbatas pada preview | Hasil aktual |
|---|---|---|
| SC-10-06 · sumber desain | Frame 171774 (Foundations), 172061 (Brand), 171842 (angka), PNG lokal 01-Foundations dan mode 256606. | Dua wordmark dan favicon cocok dengan SVG resmi. 41 properti sesuai kedua mode, 31 gaya sesuai keluarga, bobot, ukuran dan tinggi baris. Lebar “12.450 km” 189,125 px pada 44/50 dibanding 190 px di freeze. Saat WOFF2 diblokir, kesembilan glif memakai DM Sans Bold. |
| SC-09-04 · DEV-QA-08 | Sistem, Terang, Gelap, perubahan OS, muat ulang, back, dua tab, profil lain, storage rusak/diblokir, tutup dan muat ulang contoh perekaman. | Lulus untuk preview. Contoh manual `390-Terang.png`, `390-Gelap.png`, Sistem `390-dark.png`. Uji tambahan dengan worker legacy aktif melewati `/workshop → /rider-preview → /workshop`. Halaman masuk tetap tersedia dan preview tidak masuk cache worker. |
| SC-09-05 · DEV-QA-08/16 | Rasio pasangan token yang diuji oleh smoke. | Minimum teks terang/gelap 5,26 dan 6,65. Minimum batas kontrol dan fokus 3,49 dan 5,41. Status dan pilihan tema punya label teks. |
| SC-09-06 · DEV-QA-16 | Tab dan panah pada kontrol tema, ring fokus dan ukuran target. | Fokus terlihat, panah mengganti pilihan dan seluruh radio mencapai 44 × 44 px. Bukti `390-focus.png`. |
| SC-09-02/08 · DEV-QA-15/16 | 320×568, 390×844, 568×320, 768×1024, 1024×768 dan 1440×900, kedua mode dengan reduced motion. | Tanpa scroll horizontal. Label Odometer di 320 px sudah diperbaiki. Cek tambahan teks 200% dengan jarak huruf/kata diperbesar di 320 px juga tanpa overflow horizontal. Berkas `{lebar}-light.png` dan `{lebar}-dark.png`. |

Perbandingan visual memakai freeze lokal read-only. Header preview menambah pemilih tema. Token warna tambahan serta simulasi perekaman berada setelah contoh radius. Susunan grid mengikuti lebar layar. Referensi spesifikasinya tetap DS V2.

Pemeriksaan awal menemukan angka tabular tertimpa deklarasi font dan label Odometer terbelah di 320 px. Keduanya diperbaiki dan memiliki pemeriksaan regresi. Saat server lokal sempat memakai origin default, refresh legacy ditolak 403. Menyamakan `APP_URL` dengan port server memulihkan alur masuk tanpa perubahan pada pemeriksaan origin.

## Integrasi dan regresi legacy

[GitHub Actions #52583402892](https://github.com/Althaf26/Motiva/actions/runs/52583402892) lulus pada source dan workflow `4e6e8e7` di branch `phase-7.3/foundations`. [Workflow](../../.github/workflows/baseline-gate.yml) memakai SHA push pada branch ini. Pembanding pra-7.3 tetap di `dbd8bff`. Perubahan khusus dokumen pengembangan tidak memicu ulang job.

- Ubuntu 24.04 x64, Node 22 dan PostgreSQL 17/PostGIS 3.5 disposable. Instalasi lockfile, build, typecheck dan 45 operasi API lulus. Suite Node lulus 46 unit, 3 DOM dan 11 integrasi DB dengan 0 gagal dan 0 skip. Seluruh 84 pemeriksaan HTTP terhadap build lulus.
- Chromium 145.0.7632.6 pada server dev terisolasi, service worker diblokir. [Smoke legacy](../../.github/scripts/baseline-smoke.cjs) di 1440×900 dengan dua profil sintetis membuktikan login rider dan bengkel, persetujuan sesi QR melalui kode tempel, penyelesaian servis dan pembacaan ulang tepat satu catatan dari histori.
- Smoke fondasi lulus untuk token, wordmark, tipografi, keyboard, penyimpanan, override, enam viewport, dua tema, hidrasi dan pemisahan route. Lebar sampel odometer pada runner tepat 190 px. Hasil lokal dan CI merujuk source aplikasi yang sama.

## Batas verifikasi

Bukti ini belum mencakup perpindahan antarmodul rider baru, login ulang rider baru, seluruh state, pengalaman perekaman nyata, dialog, keyboard virtual, zoom browser 400%, perangkat fisik atau pembaca layar. [Matriks](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) dan [lima blocker](../handoff/Motiva-Development-Backlog-V1.csv) tetap mengikuti acceptance kanonik. Belum ada signoff QA/Product, merge, atau deploy. Milestone berikutnya setelah tinjauan Altop adalah komponen dasar.
