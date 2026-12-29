# Motiva — Developer Handoff V1

29 Desember 2026 · Phase 6.9.5.5 · Conditional Design Freeze

## 1. Keputusan dan batas rilis

Product owner menyetujui Conditional Design Freeze pada percakapan fase ini. Wave 2 menjadi baseline desain untuk development; laporan audit asli tetap utuh dan keputusan sebelumnya untuk menahan freeze kini digantikan oleh persetujuan bersyarat ini. Tidak ada temuan PARTIAL yang dikonversi menjadi PASS. Desain FigCraft dan source aplikasi tidak diubah.

| Gate | Hasil |
|---|---|
| P0 desain | 16/16 skenario PASS (3 temuan) |
| P1/P2 desain | 14/19 temuan PASS; 5 PARTIAL |
| Matriks keseluruhan | 86 skenario: 79 PASS, 7 PARTIAL secara desain |
| Runtime | 83 NOT RUN, 3 N/A |
| Design freeze | APPROVED — conditional |
| Frontend development | Boleh direncanakan; implementasi menunggu persetujuan tahap berikutnya |
| Production release | BLOCKED sampai seluruh gate terpenuhi |

Semua lima temuan tersisa sudah dicatat sebagai backlog OPEN. Ini adalah backlog repo/workspace, tanpa klaim penugasan orang atau tiket di layanan eksternal. Pemilik peran adalah usulan; tetapkan pemilik aktual saat planning. Jangan menghapus temuan atau menganggap prototipe sebagai bukti runtime.

## 2. Sumber kanonik dan cara membaca

- Buka salinan lokal `design/phase-6/frozen/Motiva-Wave-2-V1.figcraft` dari paket freeze yang disetujui.
- Halaman 10 (ID 183316, Present 214709): kontrak transaksi dan rekonsiliasi P0.
- Halaman 11 (ID 216451, Present 260391): transisi, state error/recovery dan isi wajib Wave 2. Pilih skenario dan lebar; restart Present antar skenario.
- Design System V2 dan hi-fi masing-masing modul menentukan visual utama; halaman 07 menentukan perilaku layout. Wireframe/varian lama hanya referensi.
- Jika sumber berbeda, kontrak transaksi di halaman 10 tetap berlaku; state/transisi ditentukan halaman 11; gunakan DS V2 untuk visual. Laporkan konflik yang belum terselesaikan, jangan menerka rule bisnis.
- `Manifest.csv` mengindeks 355 state pada 320, 390, 768, 1024, 1440 px, 1.775 rujukan frame. `Motiva-Route-Map-V1.csv` menyediakan titik awal per modul. Rute pada file ini adalah usulan implementasi, bukan rute eksisting.
- `Motiva-Design-Freeze-V1.json` mencatat keputusan, checksum SHA-256 file dan evidence. File FigCraft lokal sudah dicocokkan byte-for-byte dengan arsip Wave 2. Jika file berubah, buat revisi baru dan re-audit bagian terdampak; jangan overwrite baseline.
- `Laporan.md`, `Temuan.csv`, `Motiva-Wave-2-Retest-V1.csv`, `Runtime.csv`, `Tokens.json`, `Kontras.csv` adalah salinan asli evidence. `Motiva-Handoff-Test-Matrix-V1.csv` menyambungkan backlog, target runtime dan semua test ID tanpa mengganti status pengujian.

## 3. Design-to-code contract

| Area | Ketentuan |
|---|---|
| Identitas | Switchback V2; pakai aset logo dan wordmark resmi (M berasal dari monogram); light/dark dan favicon mengikuti identitas yang dilock. Hindari gambar dekoratif baru. |
| Tipografi | DM Sans untuk interface dan Barlow untuk peran display sesuai DS V2; pastikan file font, weight, lisensi dan fallback tersedia sebelum build. File font client lama tidak menjadi bukti Barlow sudah tersedia. |
| Warna | `Tokens.json` adalah export mode Light/Dark. Petakan ke semantic CSS variables; jangan hard-code nilai warna per page. Sistem mengikuti OS. Grafik satu tone, status tetap memakai teks/ikon. |
| Layout | Hybrid responsive, desktop sidebar dan mobile bottom navigation. Pertahankan fungsi yang sama. Uji 320/390/768/1024/1440 px, portrait, landscape, keyboard, zoom dan safe area. Breakpoint CSS final dipilih berdasarkan konten saat implementasi. |
| Komponen | Satu template untuk kendaraan berbeda, bukan duplikasi per model. Gunakan Button, IconButton, Field, Select, Dialog/Sheet, Tabs/Filter, VehicleSelector, Status, ListRow, Skeleton, Empty/Error dan Chart/Table yang reusable. Nama komponen merupakan usulan. |
| Interaksi | Target minimal 44 × 44 px; compact 40 dalam target 48. Label input permanen, error inline, helper password tanpa shape tambahan. Focus terlihat, keyboard dan pembaca layar diuji pada produk. |
| State | Content skeleton untuk load awal, data lama tetap tampak saat refresh dan tandai jika stale; error lokal dan retry, blank/no-cache berbeda dari empty, disabled/submitting dan successful feedback. Tidak membuat data sukses palsu. |
| Anti AI slop | Hierarki berbasis tugas; hindari badge dekoratif, gradient berlebihan, nested card, icon tanpa fungsi, microcopy repetitif; tidak perlu memoles state yang bertentangan dengan hi-fi. |
| Aset kendaraan | Gunakan foto tahun/varian yang terverifikasi dan berizin; object-fit contain; fallback siluet netral berlabel saat belum tersedia. Jangan memakai gambar contoh sebagai fakta katalog. |

Aksesibilitas menargetkan WCAG 2.2 AA. Hasil pengukuran desain terdahulu hanya untuk pasangan warna yang diuji (teks minimum 5,513; kontrol 3,822); bukan sertifikasi atau hasil uji browser. QA-08, QA-15, QA-16 tetap OPEN.

## 4. Kontrak domain dan user flow

| Modul | Implementasi wajib |
|---|---|
| Identity | Email/password (minimal 8 karakter, tanpa syarat komposisi tambahan), verifikasi email/pemulihan melalui Resend, Google Sign-In. Tidak memerlukan nomor telepon atau OTP SMS/WhatsApp untuk autentikasi. Nomor opsional dapat dicatat di profil. Jalur Google tidak mewajibkan password; tangani akun lama, pembatalan, link expired, resend, reauth dan session expiry. |
| Onboarding | Progressive: mulai dari satu motor, boleh melanjutkan nanti; akun belum punya motor memiliki empty state yang berguna. Resume tanpa mengulang atau membuat motor ganda. |
| Garasi | Merek → model → tahun → varian → identitas/odometer → preset/review → simpan. Data pasar Indonesia, preset berbasis konfigurasi/transmisi (matic, manual, listrik); sumber pabrikan/manual harus diverifikasi. Preset custom, manual dan fallback untuk kendaraan tidak ditemukan. Archive + Restore menjaga ID dan histori; motor pengganti mendapat ID baru. |
| Konteks kendaraan | Hybrid: aktif global untuk tampilan default sesuai halaman, semua motor untuk inbox/riwayat jika relevan; perubahan harus menunjukkan motor sasaran. Pakai account_id dan vehicle_id stabil; nama panggilan, pelat dan label model bukan key. |
| Odometer | Hybrid reconciliation: manual kalibrasi, hasil trip, pembacaan sama, koreksi turun dengan alasan, meter baru dan konflik versi. Sumber data dan audit log tersimpan; review dampak sebelum commit. Transaksi sekali, idempotency key dan read-back saat konflik; server berwenang. Kebijakan meter pengganti perlu persetujuan terpisah. |
| Perawatan | Action-based per komponen (cek/bersihkan/ganti sesuai model), preset + custom interval. Hybrid scheduling berdasarkan tanggal dan/atau km, yang lebih dahulu jatuh tempo jika keduanya aktif. Conditional reset hanya tindakan yang memengaruhi interval; hasil cek/bersihkan mengikuti kontrak tindakan. Catat multi-tindakan dalam satu servis; biaya tidak dihitung ganda. Backdated service dan koreksi perlu review akibat ke jadwal. |
| Perjalanan | Manual route dari awal ke tujuan (estimasi; Google Maps primer, Geoapify backup) dan GPS tanpa tujuan (real-time saat lingkungan mendukung). Input jarak manual jika rute gagal; perjelas sumber jarak dan review; GPS pause/resume/cancel, izin, drift, gap, interrupted dan recovery; tidak otomatis menambahkan jarak tanpa konfirmasi. Trip yang sudah termasuk odometer hanya masuk histori. Jangan diam-diam memakai mode mobil saat mode motor tak tersedia. |
| Pengingat | Hybrid Default + Custom. Due dari tindakan/interval terkonfirmasi; pengaturan lead time, kanal dan izin; snooze menunda delivery, tidak menggeser tanggal/km servis. Arsip menonaktifkan reminder tanpa menghapus histori; restore hitung ulang. Retry notifikasi tidak menduplikasi delivery. |
| Profil | Grouped Settings, profil/nomor opsional, tema Sistem/Terang/Gelap, notifikasi, sesi, penghapusan akun dengan reauth dan konfirmasi sesuai kontrak. |

Data contoh R25/NMAX/CBR dan motor listrik pada desain merupakan fixture, bukan data resmi. Fitur Motiva untuk pemilik kendaraan tetap gratis. Integrasi bengkel dan paket berbayar tidak masuk scope frontend redesign ini.

## 5. Kondisi codebase sekarang (inventory, bukan hasil audit fungsi)

Workspace diperiksa 29 Desember 2026. `package.json` menunjukkan Next.js 16.5.3, React 19.2.6, TypeScript, Prisma, Leaflet, Zod, ioredis dan web-push. API Next berada di `src/app/api/v1/`, logika domain di `src/lib/`, schema `prisma/schema.prisma`, pengujian di `tests/`.

Frontend saat ini memakai skrip vanilla `client/*.js` dan `client/style.css`; `scripts/client.mjs` menghasilkan `public/motiva.html`; konfigurasi Next me-rewrite / dan /workshop ke file ini. Ini berarti React telah terpasang pada project, tetapi frontend baru tidak otomatis sudah berbasis komponen React.

| Existing | Handoff |
|---|---|
| `client/model.js`, `client/home.js`, `client/garage.js`, `client/service.js`, `client/trip.js`, `client/auth.js` | Audit payload, error, state dan flow saat menyusun adapter; jangan menyalin UI lama. |
| `src/lib/auth*.ts`, `src/lib/garage.ts`, `src/lib/service.ts`, `src/lib/trips.ts`, `src/lib/jobs*.ts` | Audit tiap kontrak domain terhadap matrix sebelum memilih reuse atau perubahan. |
| `prisma/schema.prisma` | Terdapat User, Vehicle, VehicleComponent, OdometerLog, ServiceRecord, Trip, NotificationLog, AuthSession, IdempotencyKey dll. Verifikasi dukungan field/versioning/catalog, bukan asumsi schema cukup. |
| `design-system/`, `brand/` | Ada aset desain lama; cross-check dengan DS V2/Freeze, jangan gunakan token lama sebagai otoritas. |
| `docs/client.md`, `docs/auth.md`, `docs/api.md`, `docs/garage.md`, `docs/jobs.md` | Referensi keadaan lama, termasuk OTP, Leaflet dan fitur bengkel/Pro. Tidak mengubah keputusan produk baru. |

Usulan Phase 7: migrasi frontend modular ke Next App Router/React + TypeScript di codebase yang sama, pertahankan API yang memenuhi kontrak; evaluasi migrasi bertahap versus cutover dengan tes regresi dan tanpa merusak /workshop. Keputusan stack/routing/state library dan backend migration belum disetujui. Workspace tidak terdeteksi sebagai repo Git saat pemeriksaan, sehingga freeze didokumentasikan dengan checksum; belum membuat git tag/commit. Tidak menjalankan build atau tes runtime pada fase dokumentasi ini.

## 6. Backlog development dan urutan

| ID | Prioritas | Scope | Gate |
|---|---|---|---|
| DEV-QA-08 | P1 | Global theme parity/persistence | Foundation lalu semua state |
| DEV-QA-11 | P1 | Vehicle catalog source dan integritas | Data contract sebelum Garasi/preset |
| DEV-QA-15 | P1 | Real keyboard, responsive, zoom dan reflow | Shell/forms dan setiap modul |
| DEV-QA-16 | P1 | Manual accessibility runtime | Foundation dan integrasi |
| DEV-QA-20 | P2 | Akurasi foto/crop + fallback | Setelah QA-11 dan sebelum rilis |

`Motiva-Development-Backlog-V1.csv` memuat acceptance asli, acceptance development, semua ID skenario terkait, bukti wajib, dependensi, peran usulan, status OPEN dan release gate. Ketujuh kasus partial tercakup; SC-02-06 dan SC-09-08 terkait lebih dari satu temuan. `Motiva-Catalog-Provenance-Template.csv` adalah template kosong untuk registri sumber per entri rilis; tidak mengklaim bahwa katalog diverifikasi.

### Urutan usulan pengerjaan

1. Planning: audit API + schema + autentikasi, setujui strategi migrasi, kontrak data, daftar scope dan owner; setup environment uji terisolasi.
2. Foundation: token/tema, typography, logo, app shell, routing, responsive, modal, forms, keyboard/focus, feedback dan session state. Mulai DEV-QA-08/15/16 dari sini.
3. Auth + Onboarding, kontrak katalog (DEV-QA-11), Garasi, konteks kendaraan, odometer dan integritas transaksi.
4. Perawatan + Riwayat + Catat Servis; Beranda yang membaca data terkonfirmasi.
5. Perjalanan (provider adapter, GPS dan fallback), Pengingat, Profil; integrasi efek trip/servis ke odo dan due.
6. Foto resmi/fallback (DEV-QA-20), cross-page dark/responsive/accessibility, QA skenario dan regression; signoff rilis.

Penerapan urutan disesuaikan setelah audit kode; data fixture hanya digunakan di lingkungan pengembangan.

## 7. Strategi verifikasi dan Definition of Done

- Design PASS berarti sesuai skenario yang terlihat di FigCraft, bukan fitur berjalan. Lampirkan bukti implementasi untuk semua 83 kasus runtime NOT RUN dan lakukan regresi visual terhadap 86 kasus desain.
- Uji unit: hitung due, reset kondisional, konversi jarak, rekonsiliasi odometer, preset dan state reducer. Integrasi: isolasi kendaraan/akun, idempotensi, versi/konflik, transaksi, session/authorization, delivery, provider fallback.
- Uji end-to-end dengan fixture yang dinyatakan dalam matrix; gunakan Safari iOS, Chrome Android, Chrome dan Firefox desktop sesuai target per kasus. GPS dan keyboard virtual perlu perangkat nyata; izin lokasi, suspend/background, offline dan recovery perlu dicoba aktual. Jangan menjanjikan background tracking browser terus-menerus.
- Visual: bandingkan frame berdasarkan Manifest; gunakan screenshot lima lebar + layar pendek dan semua theme/state penting; kontras dan target klik diuji pada DOM aktual.
- Accessibility: jalankan pemeriksaan otomatis sebagai pendukung, manual keyboard-only, fokus dialog, paste/password manager, pembaca layar dan alternatif tabel; verify zoom/reflow, safe area, error. Jangan menutup finding dari automated score saja.
- `npm run typecheck`, `npm test`, `npm run test:client`, `npm run test:integration`, `npm run test:http`, `npm run build` tersedia sekarang; audit ulang script setelah migrasi. Jangan jalankan tes destruktif terhadap data produksi; tambah suites React/E2E pada planning. Simpan versi build, fixture, environment, browser/device, actual, status, evidence dan tester.
- Per tiket selesai jika acceptance asli dan development teruji, seluruh kasus regresi yang terkait PASS (atau N/A yang dibenarkan dan disetujui), bukti bisa direproduksi, reviewer menyetujui. Tetap OPEN jika data/foto belum jelas; fallback harus diuji dan dicatat, bukan pengecualian diam-diam.
- Release gate: 5 backlog tertutup dengan bukti, semua runtime applicable PASS, 3 N/A diverifikasi relevansinya, P0 tidak regresi, keputusan domain terbuka disetujui, tidak ada blocker baru, signoff QA/product. Tidak ada waiver otomatis untuk P2.

## 8. Keputusan yang masih terbuka saat handoff

| Keputusan | Pemilik usulan | Kapan |
|---|---|---|
| Kebijakan meter pengganti (kumulatif awal + delta meter pemasangan dalam simulasi), validasi koreksi/konflik | Product + Backend | Sebelum transaksi odometer |
| Masa retensi draf GPS dan titik sementara, persetujuan penyimpanan jejak permanen, keamanan data lokasi dan recovery | Product + Backend | Sebelum GPS real |
| Dukungan mode motor, kuota/biaya, aturan fallback, availability provider Google/Geoapify | Product + Backend | Sebelum integrasi peta |
| Kebijakan persistensi preferensi tema lintas akun/perangkat dan override mode perekaman | Product + Frontend | Foundation |
| Cakupan entri katalog rilis, hak pakai foto, sumber interval, pemilik reviewer catalog | Product + Data | Sebelum publish katalog |
| Strategi migrasi Next/React, state/query library, URL final, kontrak API/schema, pengujian, pemilik backlog dan milestone | Product + Engineering | Phase 7 planning |

Tidak ada keputusan baru yang dianggap disetujui selain freeze bersyarat dan kewajiban backlog yang diberikan pengguna. Perubahan visual/fungsional setelah baseline wajib memiliki issue ID, alasan, review dampak, frame/scenario yang terdampak, dan persetujuan Product/QA sebelum dibakukan.

**Status akhir handoff:** baseline teridentifikasi dan terkunci secara dokumenter; backlog dan matriks sudah siap; Phase 7 Frontend Architecture & Implementation Planning menunggu persetujuan. Production release belum lulus.
