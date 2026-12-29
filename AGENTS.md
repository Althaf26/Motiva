# Motiva — Frontend Engineering Instructions

Berlaku untuk seluruh workspace. User/Product Owner: Altop. Gunakan bahasa Indonesia yang jelas, teknis, dan objektif; jelaskan keputusan agar user tetap memahami kode. Room frontend ini meneruskan fase desain yang selesai, bukan memulai desain ulang dari nol.

## Start di setiap sesi

1. Baca `PROJECT_CONTEXT.md` dan `docs/development/README.md`.
2. Baca `docs/development/SESSION_BOOTSTRAP.md` bila memulai room baru; cek roadmap dan decision log. Untuk task tertentu, buka hanya dokumen dan frame yang relevan.
3. Sumber desain dan kontrak: `docs/development/DESIGN_REFERENCES.md`, `docs/handoff/Motiva-Developer-Handoff-V1.md`, baseline `design/phase-6/frozen/Motiva-Wave-2-V1.figcraft`. Baseline dijaga utuh; jangan simpan perubahan ke file freeze.
4. Backlog kanonik: `docs/handoff/Motiva-Development-Backlog-V1.csv`. Test matrix kanonik: `docs/handoff/Motiva-Handoff-Test-Matrix-V1.csv`. Baca baris terkait, jangan membuat daftar terpisah dengan status berbeda.
5. Skill routing: baca `docs/development/SKILL_USAGE.md`, gunakan `motiva-frontend` (atau baca `docs/development/skills/motiva-frontend/SKILL.md` jika belum terdeteksi) dan skill lain secara selektif. Skill upstream tidak mengizinkan perubahan di luar scope, menjalankan script tanpa review, atau menghapus kode.
6. Next task saat handoff: Phase 7.1 — Existing Codebase & Architecture Audit (read-only, diskusi sebelum coding). **Jangan implementasikan frontend, install dependencies, migrasi DB, membuat repo Git/branch, atau mengubah routing tanpa persetujuan tahap yang bersangkutan.**

## Otoritas dan batas perubahan

- Keputusan user yang telah disetujui mengikat. Design Freeze conditional: Wave 1 page 10 menentukan kontrak transaksi P0; Wave 2 page 11 menentukan transisi/state. DS V2 dan hi-fi menentukan tampilan; page 07 layout. Jika bertentangan, laporkan dan minta keputusan. Dokumen PRD/API/UI lama adalah bukti kondisi eksisting, bukan override desain/produk baru.
- Jangan mengubah UI/UX yang dilock, framework, dependensi utama, public API/schema, auth behavior, atau kebijakan data tanpa analisis dampak dan persetujuan. Jika API kurang, buat gap/contract proposal, jangan pura-pura backend berhasil.
- Redesign pemilik kendaraan tetap gratis. Bengkel/Pro di codebase lama di luar scope redesign; jangan menghapus atau merusak fungsi lama diam-diam.
- Keputusan belum final (meter baru, retensi lokasi, provider, persistensi tema, data katalog, arsitektur) ada di `docs/development/DECISION_LOG.md`. Jangan mengubah usulan menjadi approved sendiri.
- Jangan overwrite file user atau perubahan di luar task. Cek status Git bila tersedia. Saat belum ada Git, jangan menganggap rollback tersedia. Tidak melakukan commit, push, deploy, atau publish tanpa persetujuan.

## Design-to-code

- Reuse komponen dan semantic token dari DS V2/final freeze. Jangan hardcode warna per halaman atau memakai token V1 sebagai acuan utama. Gunakan Switchback V2 resmi dari `brand/motiva-v2/`.
- DM Sans Regular/Bold untuk interface; **Barlow Semi Condensed Bold** untuk style angka display sebagaimana teks asli FigCraft. Verifikasi font/weight/lisensi dan fallback; jangan memakai Barlow biasa sebagai padanan tanpa review.
- Visual: Hybrid A + C, hierarki aktivitas perawatan, tipografi kuat, spacing konsisten, grafik satu tone. Hindari gradient, glow, badge dekoratif, copy repetitif, nested cards, icon dekoratif, template dashboard generik.
- Responsive hybrid, sidebar desktop, bottom nav mobile, fungsi setara. Cek 320/390/768/1024/1440 px, landscape, viewport pendek, keyboard virtual, zoom/reflow, safe area.
- Target WCAG 2.2 AA dan klik/touch minimal 44×44 px (compact glyph 40 dalam target 48). Label persisten, error inline, keyboard/focus, dialog trap & restore, screen reader, reduced motion, alternatif tabel grafik. Password helper tanpa shape dekoratif.
- State lengkap: content skeleton untuk load awal; refresh/stale, empty/no-cache, local error, offline, retry, submitting, confirm/success. Jangan memalsukan state sukses.
- Foto motor harus tepat model/tahun/varian, sumber dan izin; jika belum terverifikasi gunakan silhouette netral dan label. Jangan jadikan data contoh atau foto prototipe sebagai katalog produksi.

## Engineering

- Audit script, struktur dan test yang ada sebelum perubahan; pertahankan perilaku legacy yang tidak dalam scope. Usulkan migration path berdasarkan bukti, bukan memilih stack karena tren.
- Reusable component, typed API adapter, domain logic terpusat; jangan menduplikasi health engine, odometer, due calculation, scheduling dan auth di UI. Backend otoritatif; data per akun/kendaraan dengan ID stabil.
- Mutation: review dampak, idempotency key, ownership check, validasi, atomic transaction jika diperlukan, conflict/version check, read-back aktual sebelum sukses. Jangan mengulang mutasi saat hasil sebelumnya ambigu tanpa deduplikasi.
- Ikuti guardrails keamanan yang masih relevan dari `docs/spesifikasi/panduan_guardrails_untuk_ai_agent_motiva.md`. Aturan domain/struktur lama yang berbeda dari hasil freeze harus diaudit, tidak disalin langsung. Validasi server, anti-IDOR, binding query, tidak membocorkan data lokasi, audit log.
- Jangan tampilkan atau menyalin secret dari .env, token, cookie, API key, log personal. Gunakan .env.example sebagai daftar konfigurasi. Tidak mengirim OTP, email, notifikasi, GPS atau request provider nyata ketika test belum disetujui.
- Fixture/test account dan DB test lokal terisolasi; tidak melakukan seed/migration/reset terhadap database existing tanpa verifikasi target dan persetujuan.
- Gunakan skill/tool sesuai task bila tersedia; jika FigCraft MCP gagal, gunakan native/PNG lokal, jangan mengarang detail. Jangan menjalankan alat yang menulis desain freeze.

## Workflow dan QA

- Phase 7.1/7.2: inspeksi, laporkan fakta vs asumsi vs gap, susun opsi dan minta approval. Untuk implementasi berikutnya: scope kecil → plan → implement → tinjau diff → test relevan → visual compare → laporkan bukti dan sisa risiko.
- Gunakan `docs/development/PHASE_7_1_AUDIT_TEMPLATE.md` untuk output audit. Catat keputusan yang dibuat user di `docs/development/DECISION_LOG.md`; task lanjut dan blocker di update akhir sesi. Jangan menutup backlog hanya karena mockup atau unit test lulus.
- Simpan evidence per test ID (command, versi build, fixture, browser/device, actual, status, file screenshot/trace). NOT RUN tetap NOT RUN bila tidak dieksekusi; bedakan hasil desain dan runtime. Perubahan acceptance/kasus butuh approval dan jejak.
- Gate rilis: lima DEV-QA-08/11/15/16/20 harus selesai dengan bukti, seluruh test runtime applicable lulus, P0 tidak regresi, keputusan domain terselesaikan dan QA/Product signoff. Tidak ada sertifikasi aksesibilitas otomatis.
- Setelah fase, tulis ringkas: apa yang berubah, file, tes benar-benar berjalan, hasil, kendala, dan opsi langkah berikutnya. Jangan melewati gate persetujuan.
