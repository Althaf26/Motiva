# Phase 7.4 · Sesi dan coexistence

Paket E-10k menyediakan [shell sesi rider](http://127.0.0.1:3000/rider-preview/sesi) saat server development berjalan. Masuk melalui aplikasi legacy lalu buka shell dari origin yang sama. Katalog DS V2 tersedia di `/rider-preview`. Portal mitra tersedia di `/workshop`. [Batas rute dan acceptance](PHASE_7_4_FIRST_PACKAGE_DISCUSSION.md)

- [Shell](../../src/app/rider-preview/sesi/SessionShell.tsx) merender status awal anonim, memulihkan sesi rider di browser, dan mengarahkan sesi mitra ke portal. Web Locks dan storage yang dapat digunakan diperlukan untuk pemulihan preview. Pemeriksaan storage memastikan penanda logout yang belum selesai dapat bertahan saat reload. Jika pemeriksaan gagal, preview tetap anonim.
- [Koordinasi legacy](../../client/model.js) dan [alur autentikasi lama](../../client/auth.js) memakai lock origin `motiva-refresh` untuk operasi sesi. BroadcastChannel dan satu penanda tanpa kredensial di localStorage mengoordinasikan login dan logout. Logout menutup tampilan pribadi dan membuang sesi UI. Bearer sesi asal hanya dipegang oleh operasi pencabutan selama masih dapat dicoba manual.
- [Pencabutan sesi asal](../../src/app/api/v1/auth/session/revoke/route.ts) memilih sesi dari bearer terverifikasi. Operasi ini idempoten dan bebas perubahan cookie, sehingga akun pengganti tidak ikut keluar. Reconnect tidak menjalankan ulang pencabutan. [Kontrak](PHASE_7_4_SESSION_REVOCATION_DISCUSSION.md)

## Verifikasi lokal

Build produksi, typecheck, 46 unit, 3 tes DOM dan indeks 46 operasi API lulus pada salinan terisolasi di macOS arm64 dengan Node 24.20.0. `verify_starter.py` memverifikasi 671 artefak freeze. Build Next.js 16.5.3 menandai shell sesi sebagai rute statis.

Pada build lokal, Chromium 158.0.8127.18 dengan fixture respons menunjukkan 503 menampilkan retry dan 401 setelah retry menampilkan status belum ada sesi. Pemeriksaan visual mencakup desktop terang dan fallback anonim di 320×568 pada tema gelap. Fixture tersebut terpisah dari integrasi auth nyata di CI.

## Integrasi GitHub Actions

[Run 52661148798](https://github.com/Althaf26/Motiva/actions/runs/52661148798) lulus di source `e253f47`, Ubuntu 24.04 x64, Node 22, PostgreSQL 17/PostGIS 3.5 disposable dan Chromium 145.0.7632.6. Build, typecheck, 46 operasi API, 46 unit, 3 DOM, 11 integrasi DB dan 84 pemeriksaan HTTP lulus.

| Rujukan | Hasil |
|---|---|
| E-02m–p | [Smoke dua tab](../../.github/scripts/session-smoke.cjs) menahan respons refresh legacy, memeriksa antrean lock untuk refresh kedua serta untuk logout, dan memastikan UI lama ditutup. Setelah commit dengan respons logout hilang, reconnect menghasilkan nol retry dan klik manual mendapat konfirmasi. Reload setelah logout offline tetap menampilkan status tertunda. Login mitra berikutnya dipulihkan sebagai sesi bengkel. |
| E-02o | Integrasi DB mencabut sesi berdasarkan bearer sambil membawa cookie sesi pengganti. Dua permintaan pencabutan mendapat ACK yang sama tanpa mengirim cookie. Cookie sesi pengganti masih dapat direfresh. Akses dengan bearer sesi asal ditolak. |
| SC-08-01/04/07, SC-09-02/03/06 dan E-02q | Dua tab tanpa Web Locks tampil anonim dan tidak mengirim permintaan auth. Enam viewport dan dua tema meluluskan pengukuran target CTA, fokus dan lebar halaman. Hasil ini terbatas pada shell. |
| Coexistence | Smoke login rider dan bengkel, persetujuan QR, penyelesaian servis dan pembacaan ulang satu catatan lulus. Uji tambahan dengan worker lama aktif membuka portal sebelum dan sesudah shell, serta memeriksa bahwa rute shell dan refresh tidak tersimpan di Cache Storage. |

Run awal berhenti di fixture OTP ketika smoke QR dan smoke sesi mencoba alamat yang sama dalam jeda pengiriman ulang. Run akhir memakai alamat sintetis terpisah di DB disposable dan aturan OTP aplikasi yang sama.

## Batas verifikasi

Pengujian ini berfokus pada shell, siklus sesi dan regresi legacy. Navigasi modul, konteks kendaraan, cache data rider, pengujian perangkat fisik dan pembaca layar mengikuti paket terkait. Browser dengan dokumen legacy dari sebelum pembaruan dan rehearsal service worker saat cutover tetap menjadi cakupan gate transisi. Status backlog dan matriks kanonik tetap mengikuti acceptance masing-masing.
