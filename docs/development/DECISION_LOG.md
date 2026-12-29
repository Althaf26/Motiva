# Motiva Decision Log

V1 · 29 Desember 2026. APPROVED berarti keputusan produk/user yang telah disepakati dalam percakapan/final handoff; PROPOSED adalah usulan engineering; OPEN adalah keputusan yang belum final. Jangan mengubah status tanpa user approval dan catatan bukti. Log ini index keputusan, kontrak detail di PROJECT_CONTEXT dan handoff.

## Approved / locked

| ID | Decision | Status | Reference |
|---|---|---|---|
| D-01 | Fokus pengingat dan tracking perawatan kendaraan; web responsive, rider gratis; bengkel untuk pengembangan lanjutan | APPROVED | Product discovery, Phase 1–3 |
| D-02 | Design direction D (Hybrid A+C), full rebrand, Switchback V2 | APPROVED | Phase 4; brand |
| D-03 | Hybrid Product Design System V2, font asli FigCraft, grafik satu tone | APPROVED | Phase 5, 6.9.3 |
| D-04 | Perawatan action-based opsi C: List View, hybrid detail, preset + custom interval | APPROVED | Phase 6.3 |
| D-05 | Vehicle Catalog Indonesia; make/model/year/variant, preset menurut konfigurasi; foto akurat per tahun | APPROVED | Phase 6.4 |
| D-06 | Resilient Hybrid Trip Tracking: manual route estimate + GPS tanpa tujuan; Google Maps primary, Geoapify backup | APPROVED | Phase 6.5, scenario audit |
| D-07 | Pengingat Default + Custom, snooze delivery tanpa menggeser due | APPROVED | Phase 6.6, scenario audit |
| D-08 | Grouped Profile Settings (phone opsional) | APPROVED | Phase 6.7 |
| D-09 | Email Authentication + Google Sign-In + Resend; Progressive Onboarding; password minimum 8 character tanpa syarat komposisi, helper tanpa shape | APPROVED | Phase 6.8 |
| D-10 | Hybrid Vehicle Context dan cross-page consistency | APPROVED | Phase 6.9.2 |
| D-11 | Hybrid Responsive, WCAG 2.2 AA target, 44px touch | APPROVED | Phase 6.9.4 |
| D-12 | Hybrid Odometer Reconciliation, Hybrid Maintenance Scheduling + Conditional Reset | APPROVED | Phase 6.9.5.2 |
| D-13 | Hybrid Verified Vehicle Catalog + Archive/Restore | APPROVED | Phase 6.9.5.2 |
| D-14 | Hybrid Global State Management, content skeleton | APPROVED | Phase 6.9.5.2 |
| D-15 | Conditional Design Freeze Wave 2; lima partial masuk backlog dan wajib ditutup sebelum rilis | APPROVED | Phase 6.9.5.5 |
| D-16 | Pisahkan room UI/UX dan room Frontend Engineering lokal, siapkan starter kit sebelum audit | APPROVED | Phase 6.10 |
| D-17 | Enam skill engineering tambahan dan custom motiva-frontend, penggunaan selektif | APPROVED | Phase 6.10 Starter Kit V2 |
| E-01a | Gunakan repositori GitHub public `Althaf26/Motiva` untuk commit baseline awal pada `main`. Simpan konfigurasi aktif, kredensial, dump database, dan bundel FigCraft di luar Git. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Diskusi baseline, pengujian dan rollback](PHASE_7_2_BASELINE_TEST_ROLLBACK.md) |
| E-02a | Modernisasi frontend rider bertahap dengan coexistence dan controlled cutover di tahap akhir | APPROVED | Persetujuan Altop setelah audit Phase 7.1, 29 Des 2026 |
| E-02b | Next.js App Router, React dan TypeScript dalam proyek Motiva yang sama | APPROVED | Persetujuan Altop pada Phase 7.2, 29 Des 2026 · [ADR E-02b](ADR-E-02b-FRONTEND-STACK.md) |
| E-02c | Coexistence satu origin melalui prefix rider sementara di lingkungan uji, dengan portal legacy di `/workshop` | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-02c–e](ADR-E-02c-e-COEXISTENCE-RENDERING-SESSION.md) |
| E-02d | Render shell dan skeleton, lalu pulihkan sesi dan muat data akun di browser | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-02c–e](ADR-E-02c-e-COEXISTENCE-RENDERING-SESSION.md) |
| E-02e | Sesi API v1 bersama dengan satu identitas aktif per profil browser selama coexistence | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-02c–e](ADR-E-02c-e-COEXISTENCE-RENDERING-SESSION.md) |
| E-02f | React Context untuk sesi dan konteks kendaraan pada shell, URL untuk konteks yang dapat ditautkan, state lokal atau reducer per fitur | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-02f–i](ADR-E-02f-i-STATE-CACHE-FORM-DS-V2.md) |
| E-02g | TanStack Query untuk cache baca di memori dengan scope akun dan kendaraan, serta adapter untuk submit transaksi eksplisit | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-02f–i](ADR-E-02f-i-STATE-CACHE-FORM-DS-V2.md) |
| E-02h | Form HTML, FormData dan Zod pada batas server. Reducer menangani alur kompleks. React Hook Form dievaluasi bila kebutuhan form dinamis terbukti. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-02f–i](ADR-E-02f-i-STATE-CACHE-FORM-DS-V2.md) |
| E-02i | CSS custom properties dari token semantik DS V2 dan CSS Modules dengan cakupan pada rider | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-02f–i](ADR-E-02f-i-STATE-CACHE-FORM-DS-V2.md) |
| E-03a | URL rider sesuai tabel E-03a, Beranda di `/` setelah cutover, konteks kendaraan eksplisit pada tautan detail yang membutuhkannya, dan portal mitra di `/workshop` | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-03a–c](PHASE_7_2_ROUTING_CUTOVER_DISCUSSION.md) |
| E-03b | Pemetaan hash lama di browser, termasuk `/legacy` sementara untuk fungsi rider lama yang diperlukan | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-03a–c](PHASE_7_2_ROUTING_CUTOVER_DISCUSSION.md) |
| E-03c | Perbarui service worker sebelum cutover. Verifikasi portal, QR, push, PWA dan rollback sebelum mengalihkan root. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-03a–c](PHASE_7_2_ROUTING_CUTOVER_DISCUSSION.md) |
| E-03d | Pertahankan kontrak API v1 yang kompatibel. Gunakan perluasan aditif jika aman dan operasi baru untuk perubahan makna. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-03d–f](PHASE_7_2_API_COMPATIBILITY_DISCUSSION.md) |
| E-03e | Gunakan review, ID operasi wajib dan pemeriksaan revisi pada transaksi berisiko, commit atomik, cek status setelah timeout dan baca ulang data otoritatif. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-03d–f](PHASE_7_2_API_COMPATIBILITY_DISCUSSION.md) |
| E-03f | Evolusi data secara aditif dengan satu jalur tulis otoritatif, adaptasi pembaca dan proteksi tulis legacy, serta rollback UI dengan backend yang kompatibel. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR E-03d–f](PHASE_7_2_API_COMPATIBILITY_DISCUSSION.md) |
| E-04a | Pisahkan jarak Trip dari delta odometer. Sediakan efek tambah jarak dan histori saja. Gunakan pembacaan fisik yang telah direview sebagai acuan absolut. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Trip dan Odometer](PHASE_7_2_TRIP_ODOMETER_CONTRACT.md) |
| E-04b | Gunakan revisi per kendaraan dan pemeriksaan revisi di backend untuk efek dari rider, portal, dan worker yang memengaruhi hasil review. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Trip dan Odometer](PHASE_7_2_TRIP_ODOMETER_CONTRACT.md) |
| E-04c | Setelah timeout, periksa status operasi dan izinkan retry eksplisit dengan ID serta intent yang sama dalam jendela yang ditegakkan server. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Trip dan Odometer](PHASE_7_2_TRIP_ODOMETER_CONTRACT.md) |
| E-04d | Retry eksplisit hingga 24 jam sejak server menerbitkan identitas operasi. Bukti commit minimal dapat dibaca selama 30 hari sejak commit oleh pengguna yang berwenang. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR kebijakan odometer](PHASE_7_2_ODOMETER_POLICY_DISCUSSION.md) |
| E-04e | Koreksi historis ditambahkan sebagai peristiwa yang merujuk bukti asli. Hitung ulang dari bukti yang sah dan tahan commit saat acuan bertentangan. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR kebijakan odometer](PHASE_7_2_ODOMETER_POLICY_DISCUSSION.md) |
| E-04f | Saat ganti meter, gunakan jarak kumulatif saat pemasangan ditambah selisih bacaan meter baru dari angka awal pemasangan. Pertahankan ID kendaraan dan histori meter. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR kebijakan odometer](PHASE_7_2_ODOMETER_POLICY_DISCUSSION.md) |
| E-04g | Hentikan penambahan estimasi harian ke odometer per kendaraan saat transisi. Gunakan rata-rata untuk proyeksi jadwal. Simpan histori estimasi dan minta pembacaan fisik bila acuan legacy bercampur. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR estimasi odometer legacy](PHASE_7_2_LEGACY_ODOMETER_ESTIMATION.md) |
| E-11a | Satu jadwal otoritatif per tindakan. Pertahankan satuan interval. Untuk bulan kalender, gunakan hari terakhir bulan tujuan jika tanggal asal tidak tersedia. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) |
| E-11b | Tindakan selesai mereset acuannya sendiri. Reset lintas tindakan memerlukan aturan eksplisit pada komponen yang sama dan tampil di review. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) |
| E-11c | Satu item Pengingat per siklus tindakan. Lead, snooze, read state dan delivery terpisah dari target servis. Siklus terdampak ditutup setelah tindakan selesai. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) |
| E-11d | Lead time default 300 km atau 7 hari. Batasi masing-masing pemicu hingga 20% dari interval efektifnya. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR lead time dan reset](PHASE_7_2_LEAD_TIME_RESET_POLICY.md) |
| E-11e | Reset lintas tindakan hanya aktif untuk aturan terverifikasi pada komponen dan konfigurasi yang sesuai. Bila belum terverifikasi, hanya acuan tindakan yang benar-benar selesai yang diperbarui. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR lead time dan reset](PHASE_7_2_LEAD_TIME_RESET_POLICY.md) |

## Pending decisions / engineering proposals

| ID | Pertanyaan / usulan | Status | Gate |
|---|---|---|---|
| E-01 | Tentukan penyimpanan arsip artefak desain dan mekanisme rollback per lapisan. Sumber baseline mengikuti E-01a. | OPEN | [Diskusi baseline, pengujian dan rollback](PHASE_7_2_BASELINE_TEST_ROLLBACK.md) |
| E-02 | Detail implementasi sesi, versi TanStack Query, konfigurasi cache berdasarkan pengukuran, dan evaluasi kebutuhan library form kompleks | OPEN | 7.2 dan sebelum fondasi terkait |
| E-03 | Endpoint dan DTO per fitur, detail schema dan ownership, jadwal penghentian akses `/legacy` dan detail operasional cutover dari hasil rehearsal | OPEN | 7.2 dan sebelum fitur terkait |
| E-04 | Detail perhitungan proyeksi menurut hari berkendara, pemetaan DTO dan kompatibilitas laporan legacy per periode | OPEN | [ADR estimasi odometer legacy](PHASE_7_2_LEGACY_ODOMETER_ESTIMATION.md) |
| E-05 | Retensi GPS local draft/titik sementara, persetujuan permanent trace, recovery dan privacy | OPEN | sebelum 7.9 |
| E-06 | Dukungan mode motor, biaya/quota/API restrictions, provider failover policy | OPEN | sebelum map integration |
| E-07 | Persist tema lintas akun/perangkat, recording override, OS changes | OPEN | 7.3 |
| E-08 | Scope katalog rilis, spesifikasi/interval/izin gambar verified, reviewer dan manual fallback | OPEN | sebelum 7.6/publish |
| E-09 | Font web Barlow Semi Condensed Bold exact version/license dan DM Sans parity | OPEN | 7.3 |
| E-10 | Lingkungan uji, tooling browser, akun dan DB uji, provider mock, pemilik backlog, dan milestone | OPEN | [Diskusi baseline, pengujian dan rollback](PHASE_7_2_BASELINE_TEST_ROLLBACK.md) |
| E-11 | Verifikasi aturan riil per model/varian, pengulangan delivery, DTO dan kompatibilitas servis rider dan portal | OPEN | [ADR lead time dan reset](PHASE_7_2_LEAD_TIME_RESET_POLICY.md) |

## Template catatan berikutnya

Tanggal · phase · decision ID · status (proposal/approved/rejected/superseded) · context/bukti · opsi dan dampak · keputusan user · acceptance/test IDs · files/frame IDs · owner · follow-up. Jika arah baru mengganti keputusan lama, jangan menghapus sejarah; tandai superseded dan buat revisi.

## Persetujuan masuk Phase 7.2

29 Desember 2026 · E-02a · APPROVED oleh Altop melalui balasan hasil audit. Migrasi dilakukan bertahap dengan pengalihan root rider di tahap akhir. Portal bengkel masuk cakupan regresi. Detail stack, rute, kontrak dan kontrol cutover dibahas per keputusan di [Phase 7.2 Architecture Discussion](PHASE_7_2_ARCHITECTURE_DISCUSSION.md).

Checkpoint Phase 7.1 mencatat tujuh skill terdeteksi, lima backlog OPEN dan 83 skenario runtime NOT RUN. Git belum tersedia untuk workspace ini. Verifikasi DB, browser, autentikasi FigCraft MCP dan aset web Barlow tetap tercatat dalam audit.
