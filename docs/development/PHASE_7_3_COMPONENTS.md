# Phase 7.3 · Komponen dasar DS V2

30 Desember 2026 · E-10h · [Source 2e4ad54](https://github.com/Althaf26/Motiva/commit/2e4ad543f57e606087ca58682df33815abd73c2e) · Branch `phase-7.3/foundations` tanpa merge.

Jalankan `npm run dev` lalu buka [Komponen dasar](http://127.0.0.1:3000/rider-preview#komponen). Referensi visual berasal dari halaman 171769 dan PNG lokal `02-Core-Components.png`. [Kontrol React](../../src/rider/components/Controls.tsx) menggunakan [CSS Modules](../../src/rider/components/controls.module.css) dan token dari paket fondasi.

- **Periksa isian** memeriksa format email di browser. Coba kosongkan email lalu isi `rider@example.test`. Uji tampil/sembunyikan kata sandi dengan teks contoh. **Atur ulang** mengembalikan mode tersembunyi.
- **Hapus contoh** membuka dialog konfirmasi. Mengonfirmasi hanya membersihkan contoh di halaman. **Pulihkan contoh** membuka kembali kolom kosong.
- **Coba lagi** memulai simulasi lokal selama 1,5 detik dengan skeleton lalu status kosong. **Ulangi simulasi** mengembalikan kondisi gagal. Tombol **Menyimpan…** dan **Ubah** adalah sampel nonaktif. [Fixture preview](../../src/app/rider-preview/ComponentPreview.tsx) tidak mengirim atau menyimpan data akun, kendaraan, atau servis.

## Bukti pengujian

Build produksi lokal pada salinan terisolasi tanpa `.env`, macOS arm64, Node 24.20.0, Next.js 16.5.3 dan Chromium 158.0.8127.18. `npm run build`, `npm run typecheck`, `npm run check:api` (45 operasi), `npm test` (46) dan `npm run test:client` (3) lulus. `python3 docs/development/verify_starter.py` memverifikasi 671 artefak freeze.

[Smoke fondasi](../../.github/scripts/foundations-smoke.cjs) menjalankan [tes komponen](../../.github/scripts/components-smoke.cjs) dengan [perintah yang sama](PHASE_7_3_FOUNDATIONS.md#bukti-lokal--30-desember-2026). Berkas gambar berada di direktori bukti lokal `components/` di luar Git.

| Skenario terkait | Hasil untuk preview |
|---|---|
| SC-09-01/02/04 | Terang dan gelap pada 320×568, 390×844, 568×320, 768×1024, 1024×768 dan 1440×900. Dialog berada dalam viewport dan halaman tanpa overflow horizontal. Lihat `{lebar}-{light,dark}.png`. |
| SC-09-03/05 | Kontrol dan aksi dialog mencapai target minimal 44 × 44 px. Tombol ringkas berisi visual 40 px dalam target 48 px. Cek lokal hover dan pressed tombol utama serta berbahaya sesuai token. |
| SC-09-06 | Email tidak valid menerima fokus dan deskripsi error. Dialog memfokuskan Batal, menahan Tab/Shift+Tab dan mengembalikan fokus saat Batal atau Escape. Cek lokal setelah konfirmasi menemukan fokus pada Pulihkan contoh, lalu email setelah pemulihan. Lihat `komponen-1440.png`, `komponen-320.png`, `dialog-320-light.png`. |
| SC-09-07 | Tampil/sembunyikan kata sandi, reset, tombol sibuk dan urutan gagal → memuat → kosong → gagal lulus. Reset awal mempertahankan mode terlihat, sudah diperbaiki dan dicakup tes regresi. Lihat `loading.png` dan `kosong.png`. |
| SC-09-08 | Cek tambahan 320×450 dengan teks 200%, jarak huruf 0,12 em dan kata 0,16 em. Lebar konten dialog dan area gulir sama, 250 px. Tombol Batal terjangkau melalui gulir vertikal. |

Cek tambahan dengan service worker lama aktif melewati `/workshop → /rider-preview#komponen → /workshop`. Form masuk bengkel tetap tersedia tanpa komponen rider.

## Integrasi

[GitHub Actions 52657354811](https://github.com/Althaf26/Motiva/actions/runs/52657354811) lulus pada `2e4ad54`. Ubuntu 24.04 x64, Node 22, PostgreSQL 17/PostGIS 3.5 disposable. Build, typecheck, kontrak API, 46 unit, 3 DOM, 11 integrasi DB dan 84 pemeriksaan HTTP lulus. Suite Node mencatat nol skip. Chromium 145.0.7632.6 menjalankan smoke fondasi dan komponen, termasuk reset kata sandi, fokus dialog dan transisi status. Dua profil sintetis melakukan login rider dan bengkel, persetujuan QR melalui kode tempel, penyelesaian servis dan pembacaan ulang tepat satu catatan di histori.

## Batas bukti

Pengujian memakai Chromium desktop dengan ukuran viewport simulasi. Keyboard virtual, pembaca layar, perangkat fisik, zoom browser 400% dan alur rider lintas modul masih memerlukan verifikasi. [Matriks skenario](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) dan [backlog](../handoff/Motiva-Development-Backlog-V1.csv) tetap kanonik. Tahap berikutnya adalah review bukti exit Phase 7.3 untuk handoff App Shell.
