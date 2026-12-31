# Frontend Implementation Roadmap V1

Fase 7 mengubah desain menjadi produk yang bisa diuji. Altop menyetujui modernisasi bertahap dengan controlled cutover di tahap akhir setelah audit Phase 7.1. Phase 7.2 membahas pilihan teknis per keputusan. Lihat [decision log](DECISION_LOG.md) dan [bahan diskusi Phase 7.2](PHASE_7_2_ARCHITECTURE_DISCUSSION.md).

| Phase | Fokus | Output dan exit gate | Status masuk |
|---|---|---|---|
| 7.1 | Existing Codebase & Architecture Audit | Inventaris code/API/data/test/legacy; reuse-refactor-rebuild; gap matrix terhadap freeze; kesiapan local env/Git; opsi migrasi dengan trade-off; rekomendasi dan persetujuan user | AUDIT SELESAI |
| 7.2 | Frontend Architecture & Technology Selection | ADR stack, route/group, rendering, state/query/form/validation, shared API/contract, ownership, error/offline, migration/rollback, test strategy/baseline; owner dan milestone disetujui | Baseline lulus · keputusan terbuka mengikuti gate masing-masing |
| 7.3 | Design System Implementation | DS V2 semantic token + type/font/logo, primitives nyata, states, theme modes, keyboard/44px/reduced motion, component previews dan regression; mulai DEV-QA-08/15/16 | [Exit gate teknis disetujui](PHASE_7_3_EXIT_REVIEW.md) |
| 7.4 | App Shell & Global State | Navigation, shell responsive, hybrid vehicle context, session, refresh/cache/empty/offline, dialog/sheet/focus; route structure sesuai ADR | [Paket sesi lulus CI](PHASE_7_4_SESSION_IMPLEMENTATION.md) · [Pembahasan navigasi, kendaraan dan cache](PHASE_7_4_NAVIGATION_VEHICLE_CACHE_DISCUSSION.md) |
| 7.5 | Authentication & Onboarding | Email/password recovery/verification, Google, progressive, zero vehicle, secure sessions; audit gap auth lama dan uji tanpa akun ganda | PLANNED |
| 7.6 | Garasi & Vehicle Catalog | Data model/year/variant dan source provenance, preset/custom, context, archive/restore, odometer reconciliation; mulai DEV-QA-11/20 | PLANNED |
| 7.7 | Perawatan & Riwayat | List priority, action detail, schedule, conditional reset, multi-action catat servis, riwayat, konflik dan efek terkonfirmasi | PLANNED |
| 7.8 | Beranda | Data real dari transaksi/odo/due, prioritas tindakan, chart 1 tone, navigasi; lintas kendaraan dan load/empty/error | PLANNED |
| 7.9 | Perjalanan & GPS | Provider abstraction Google/Geoapify, rute manual, GPS tanpa tujuan, izin/accuracy/offline/recovery, double-count protection, review/commit dan histori | PLANNED |
| 7.10 | Pengingat & Notifikasi | Hybrid reminder, lead time, status/inbox/filter, snooze, permission/delivery dan efek arsip/restore | PLANNED |
| 7.11 | Profil & Pengaturan | Grouped settings, nomor opsional, theme, preferensi, sesi/reauth, delete flow; paritas cross-page | PLANNED |
| 7.12 | Integration Testing & Final QA | Test matrix 86, semua runtime applicable, lima backlog release-blocking, visual responsive/light/dark/a11y, legacy regressions, review produktivitas dan signoff | PLANNED |

API integration, responsive dan aksesibilitas menyertai setiap feature, bukan baru dilakukan pada fase akhir. Backend gap yang memblokir fitur harus dipecah menjadi pekerjaan backend/contract dan dikoordinasikan sebelum implementasi terkait. Scope dan penomoran dapat disesuaikan lewat keputusan user. Jangan memperkirakan durasi tanpa audit.

## Pemilihan skill

Gunakan `SKILL_USAGE.md` untuk routing task. Custom motiva-frontend menjaga freeze; skill engineering hanya dipakai ketika relevan dan tidak mengubah gate fase, framework atau dependency yang belum disetujui.

## Urutan dependency

- Audit → ADR → design system + application shell → auth/onboarding → garasi/vehicle context/odometer → maintenance → beranda data-backed → trip/reminder/profile → QA. Pekerjaan katalog dan aksesibilitas bisa dimulai melalui foundation setelah approval.
- Lima temuan conditional freeze tidak diulang sebagai desain baru. Acceptance dan release gate tetap pada `../handoff/Motiva-Development-Backlog-V1.csv`.
- Strategi bertahap disetujui di E-02a. Phase 7.2 menentukan coexistence /workshop, kontrol cutover, kompatibilitas data dan rollback.
- Setelah Phase 7.1, buat catatan keputusan ADR hanya untuk opsi yang benar-benar dipilih. Tidak perlu memasang semua tooling sebelum kebutuhan terbukti.

## Milestone Phase 7.3

Altop menyetujui urutan milestone melalui E-10d dan pelaksanaan paket pertama melalui E-10g. [Test gate](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#2-strategi-pengujian)

| Milestone | Bukti selesai |
|---|---|
| Pra-7.3 · baseline legacy | Host integrasi tersedia, isolasi DB dan mock terverifikasi, dan gate sebelum paket pertama lulus. Simpan bukti build, typecheck, kontrak API, unit test dan regresi login rider, `/workshop`, serta QR. |
| 7.3 · paket pertama | Preview foundation menampilkan token semantik DS V2, tipografi frozen, Switchback V2, serta tema Terang/Gelap/Sistem dengan CSS custom properties dan CSS Modules sesuai E-02i. |
| 7.3 · komponen dasar | Preview dengan fixture sintetis menunjukkan tombol, input dengan label dan error, dialog, serta state loading, kosong, dan error. |
| Exit 7.3 · handoff App Shell | Preview dibandingkan dengan frame freeze pada viewport yang disepakati. Bukti keyboard, fokus, target sentuh, reduced motion dan reflow terkait DEV-QA-08/15/16 dicatat. Penutupan backlog mengikuti acceptance kanonik lintas halaman. |

## Definition of Ready untuk mulai coding

- User menyetujui scope dan acceptance task.
- Architecture/contract yang dibutuhkan disetujui; backend gap jelas.
- Referensi frame exact, token, states, data fixture dan test cases diketahui.
- Environment aman, rollback/version control siap; target DB/non-production diverifikasi.
- Tidak ada keputusan bisnis terbuka yang mengubah perilaku task.

## Definition of Done per task

- UI sesuai frame + DS V2, states lengkap; backend nyata atau fixture yang dinyatakan; tidak ada fake-success.
- Component reuse, tipe, error/validation, ownership dan transaksi aman.
- Test relevan benar-benar dieksekusi; dokumentasikan hasil termasuk failure/NOT RUN. Screenshot visual mobile/desktop dan dark/state relevan; komponen aksesibel (manual keyboard/focus + alat pendukung).
- Diff kecil, tidak mengubah scope lain, traceable ke ticket/scenario. Tidak ada P0 regression. User review bila memerlukan desain/kontrak yang berbeda.
- Update backlog/matrix hanya setelah bukti dan review; simpan baseline Wave 2 asli. Lulus task tidak berarti siap production.

## Release gate

Lima backlog OPEN wajib ditutup dengan bukti sesuai acceptance. Seluruh 83 skenario runtime applicable dari baseline harus lulus, 3 N/A dikonfirmasi dan 86 skenario desain bebas regresi. Keputusan domain serta signoff QA/Product tetap diperlukan. Tidak ada waiver otomatis untuk P2. Detail pada Developer Handoff.
