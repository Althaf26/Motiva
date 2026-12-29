# Motiva — Project Context

Versi handoff: V1 · 29 Desember 2026 · Phase 6.10. Dokumen ini adalah ringkasan orientasi. Detail kontrak, evidence dan backlog tetap berada pada dokumen kanonik di `docs/handoff/`. Mulai room baru melalui `docs/development/SESSION_BOOTSTRAP.md`.

## Produk dan pengguna

Motiva membantu pemilik motor menghindari terlambat merawat kendaraan, misalnya oli, kampas rem, busi, aki, CVT atau rantai. Tujuan inti: pengguna mengetahui tindakan perawatan berikutnya, kapan jatuh tempo berdasarkan penggunaan/waktu, mencatat servis, serta memahami jarak kendaraan tanpa harus mengunduh aplikasi. Web mobile dan desktop. Target pengendara berbagai usia yang memiliki legalitas berkendara, terutama anak muda. Aplikasi inti gratis. Integrasi bengkel dapat dikembangkan kemudian; tidak termasuk redesign ini.

Prioritas produk: kejelasan tindakan servis, data kendaraan yang benar, kepercayaan pada odometer dan reminder, workflow sederhana. Jangan menjadikan banyak dashboard/analitik atau fitur berbayar sebagai fokus baru.

## Identitas dan prinsip visual

- Full Rebranding; logo **Switchback V2** resmi (monogram M menjadi bagian wordmark yang sama). Aset di `brand/motiva-v2/`.
- Design direction D — Hybrid A + C; Motiva Everyday Care; Hybrid Product Design System V2. Gunakan karya yang dilock sebagai acuan visual, tidak membuat konsep UI generik baru.
- DM Sans Bold/Regular; font angka display Barlow **Semi Condensed** Bold sebagaimana metadata final. Monochromatic chart/satu tone per grafik. Gunakan semantic tokens, status dengan teks/ikon, desain tenang, tugas jelas, minim dekorasi.
- Hybrid Responsive Design dan WCAG 2.2 AA sebagai target; touch area minimal 44 px; desktop sidebar, mobile bottom nav; fungsi penting tidak hilang di layout sempit.
- Theme Light/Dark/System, global state hybrid, content skeleton untuk loading awal. Approval desain tidak membuktikan perilaku browser.

## Information architecture dan flow yang dilock

| Area | Tujuan dan alur ringkas |
|---|---|
| Authentication & Onboarding | Email/password + Google Sign-In; verifikasi/recovery Resend; progressive onboarding; first motor atau lanjut nanti; error/retry/resume. Password minimal 8 karakter tanpa syarat komposisi; helper teks tanpa shape; nomor telepon opsional di profil, no SMS/WhatsApp OTP. |
| Beranda | Fokus kendaraan aktif; urgensi perawatan, ringkasan odo/aktivitas dan aksi berikutnya, akses ke catat servis/perbarui odo. Grafik satu tone. |
| Perawatan | Action-based, list view dengan prioritas + hybrid detail. List → detail komponen/tindakan → catat servis/review → hasil terkonfirmasi → riwayat. Preset + custom interval; hybrid date/km scheduling dan conditional reset. |
| Garasi | Kelola kendaraan, merek → model → tahun → varian → identitas/odo → preset → review/simpan. Verified Vehicle Catalog untuk pasar Indonesia, berdasarkan tipe mesin/transmisi, sesuai tahun/varian; manual/custom/fallback. Archive + Restore menjaga histori/ID, penggantian kendaraan membuat ID baru. |
| Perjalanan | Resilient Hybrid Trip Tracking. Manual rute: asal + tujuan, estimasi jarak (Google Maps primary, Geoapify backup); manual distance jika tidak tersedia. GPS real-time jika pengguna ingin mencatat perjalanan tanpa tujuan/rute; pause/resume, review, permission/accuracy/gap/offline recovery, konfirmasi lalu catat. |
| Pengingat | Default + Custom interval dan lead time, inbox/read/unread/filter, setting izin/channel; snooze delivery saja, jadwal due tetap mengikuti perawatan. |
| Profil & Pengaturan | Grouped Settings, profil & phone opsional, tema, preferensi, lokasi/GPS, notifikasi, reauth/penghapusan akun. |
| Cross-page | Hybrid Vehicle Context: vehicle aktif global sebagai default pada page relevan, semua motor ketika diperlukan (pengingat/riwayat); identitas sasaran jelas saat mutation. |

Navigasi dan state exact mengikuti frozen design; rute implementasi pada `docs/handoff/Motiva-Route-Map-V1.csv` masih usulan.

## Aturan data lintas modul

- Hybrid Odometer Reconciliation. Jarak trip tidak boleh double-count jika sudah termasuk pembacaan meter; UI review sumber/delta dan konsekuensi, server otoritatif, transaksi idempotent, konflik read-back, audit log.
- Action-based maintenance. Cek/bersihkan/ganti punya efek sesuai kontrak tindakan; jangan reset semua interval bila salah satu tindakan dicatat. Date/km policy: ketika dua trigger aktif, yang lebih dahulu jatuh tempo. Custom/preset dan perubahan historis perlu review. Biaya multi-tindakan tidak digandakan.
- Archive + Restore. Arsip tidak menghapus histori; reminder arsip dinonaktifkan; restore periksa ulang odo/due. Kendaraan pengganti bukan edit identitas historis.
- Preset katalog tidak boleh mengklaim interval pabrikan tanpa sumber. Entri, spesifikasi, manual, gambar dan tahun/varian harus diverifikasi; fallback netral bila belum valid. Contoh kendaraan di desain hanya fixture.
- GPS web bergantung izin, sensor dan platform/browser; jangan menjanjikan background tracking tanpa batas. Lokal draft per akun/motor, tidak mengirim otomatis; kebijakan retensi dan jejak permanen masih terbuka. Provider dan mode motor perlu validasi; jangan diam-diam memakai rute mobil.
- Sistem gratis untuk rider; biaya kuota map/email dapat memengaruhi operasi, bukan keputusan berlangganan.

## Status desain/QA

**Conditional Design Freeze approved.** Wave 2 resmi baseline (bukan unconditional QA signoff). 86 skenario: 79 Design PASS, 7 Design PARTIAL; 83 Runtime NOT RUN, 3 Runtime N/A. Semua 16 P0 skenario desain PASS. Dari 19 temuan P1/P2, 14 desain PASS dan 5 PARTIAL. Backlog release-blocking: DEV-QA-08 (tema), DEV-QA-11 (katalog), DEV-QA-15 (responsive runtime), DEV-QA-16 (accessibility), DEV-QA-20 (foto). Lihat acceptance dan test ID kanonik; tidak mengubah status.

## Reality check untuk development

Existing frontend vanilla `client/*.js` + CSS, build `scripts/client.mjs` menghasilkan `public/motiva.html`, root dan /workshop rewrite di `next.config.mjs`. Next.js/React/TypeScript/Prisma sudah ada di project; bukan bukti UI baru sudah React. API `src/app/api/v1/`, business/domain logic `src/lib/`, schema `prisma/schema.prisma`, tes `tests/`. Backend lama memiliki OTP, bengkel/Pro, Leaflet; perlakukan sebagai existing code, jangan otomatis adopsi aturan produk lama atau menghapusnya.

Phase 7.1 mengaudit reuse/refactor/rebuild dan API gap secara objektif; belum memilih arsitektur final (Next App Router React/TS adalah kandidat), belum mengimplementasikan frontend. Belum mengubah schema, database, dependencies atau Git. Keputusan terbuka di `docs/development/DECISION_LOG.md`.

## Referensi utama

- Instruksi kerja: `AGENTS.md`
- Peta starter: `docs/development/README.md`
- Handoff: `docs/handoff/Motiva-Developer-Handoff-V1.md`
- Desain: `design/phase-6/frozen/Motiva-Wave-2-V1.figcraft` dan `docs/development/DESIGN_REFERENCES.md`
- Roadmap dan gate: `docs/development/FRONTEND_ROADMAP.md`
- Keputusan: `docs/development/DECISION_LOG.md`
- Backlog, matrix: `docs/handoff/Motiva-Development-Backlog-V1.csv`, `docs/handoff/Motiva-Handoff-Test-Matrix-V1.csv`
