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
| E-01b | Tahan cutover jika gate gagal. Setelah cutover, pulihkan routing rider bila satu regresi P0 terkonfirmasi. Segera batasi akses atau penulisan terdampak bila ada satu indikasi valid masalah akses atau integritas data. Tangani gangguan worker dan restore DB sesuai lapisan terdampak. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Pemicu dan tindakan rollback](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#3-rollback-per-lapisan) |
| E-01c | Target rehearsal adalah ≤5 menit untuk pembatasan dampak, ≤15 menit untuk rollback routing rider, dan ≤2 jam untuk restore serta pemeriksaan awal DB terisolasi. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Target rehearsal](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#target-rehearsal) |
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
| E-07 | Simpan pilihan tema di `localStorage` khusus rider per profil browser. Sistem menjadi default dan mengikuti perubahan OS. Terang/Gelap bertahan saat reload dan login ulang di profil yang sama. Override perekaman sementara berlaku pada sesi rekam dan berakhir saat sesi ditutup atau halaman dimuat ulang. Styling legacy `/workshop` tetap terpisah. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Kontrak tema pada freeze](../handoff/Laporan.md) · SC-09-04 / DEV-QA-08 |
| E-09 | Self-host WOFF2 resmi Barlow Semi Condensed Bold 700 v1.408 beserta SIL OFL 1.1 untuk angka display. Gunakan DM Sans Bold sebagai fallback. Buktikan paritas ukuran dan lebar angka terhadap frame freeze di browser. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Berkas font](https://github.com/jpt/barlow/blob/v1.408/fonts/woff2/BarlowSemiCondensed-Bold.woff2) · [Lisensi](https://github.com/jpt/barlow/blob/v1.408/OFL.txt) · [Referensi tipografi](DESIGN_REFERENCES.md#tokens-font-dan-asset) |
| E-10a | Terapkan tiga gate QA sebelum paket pertama, sebelum menggabungkan tiap paket, dan sebelum cutover root. Cutover mensyaratkan bukti runtime, penutupan lima blocker, rehearsal kompatibilitas dan rollback, serta signoff QA dan Product. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Strategi pengujian dan gate](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#2-strategi-pengujian) |
| E-10b | Gunakan dua environment uji. Integrasi per paket memakai DB disposable. Staging memakai satu origin HTTPS berakses terbatas dan layanan uji terpisah untuk alur lintas UI dan rehearsal cutover. Gunakan fixture sintetis dan provider mock. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Environment uji](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#environment-uji) |
| E-10c | Untuk sementara Altop memegang peran Product Owner, PIC Engineering, QA dan pemulihan data, termasuk go/no-go cutover dan peninjauan bukti tiap peran. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Penanggung jawab](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#penanggung-jawab) |
| E-10d | Sepakati urutan milestone pra-7.3 dan Phase 7.3. Luluskan baseline legacy, lanjutkan paket fondasi token, tipografi, brand dan tema, kemudian komponen dasar dan bukti QA untuk handoff App Shell. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Milestone Phase 7.3](FRONTEND_ROADMAP.md#milestone-phase-73) |
| E-10e | Jalankan integrasi per paket di GitHub Actions pada `ubuntu-24.04` x64, Node 22, dan PostgreSQL 17/PostGIS 3.5 disposable yang diakses lewat loopback. Pemeriksaan freeze memakai aset lokal dan merujuk commit source yang sama. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Environment uji](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#environment-uji) |
| E-10f | Gunakan checklist baseline pra-7.3 dan jalankan gate pada source legacy `dbd8bff` sebelum paket pertama. Altop meninjau bukti gate sebelum menyetujui eksekusi paket pertama. | APPROVED | Persetujuan Altop pada Phase 7.2 · [Checklist gate](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#checklist-gate-baseline-pra-73) |
| E-10g | Mulai paket pertama Phase 7.3 untuk token DS V2, tipografi, Switchback V2 dan tema. Altop mengizinkan commit dan push branch khusus untuk CI tanpa merge. Pertahankan `/` dan `/workshop` selama coexistence. | APPROVED | Persetujuan Altop setelah [gate baseline](PHASE_7_2_BASELINE_TEST_ROLLBACK.md#hasil-gate-baseline) · [Bukti paket fondasi](PHASE_7_3_FOUNDATIONS.md) |
| E-10h | Lanjutkan Phase 7.3 untuk tombol, input, dialog dan status memuat, kosong serta error. Jalankan tes dan CI di branch khusus, pertahankan portal bengkel dan tunda merge. | APPROVED | Persetujuan Altop setelah paket fondasi · [Bukti komponen dasar](PHASE_7_3_COMPONENTS.md) |
| E-11a | Satu jadwal otoritatif per tindakan. Pertahankan satuan interval. Untuk bulan kalender, gunakan hari terakhir bulan tujuan jika tanggal asal tidak tersedia. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) |
| E-11b | Tindakan selesai mereset acuannya sendiri. Reset lintas tindakan memerlukan aturan eksplisit pada komponen yang sama dan tampil di review. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) |
| E-11c | Satu item Pengingat per siklus tindakan. Lead, snooze, read state dan delivery terpisah dari target servis. Siklus terdampak ditutup setelah tindakan selesai. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) |
| E-11d | Lead time default 300 km atau 7 hari. Batasi masing-masing pemicu hingga 20% dari interval efektifnya. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR lead time dan reset](PHASE_7_2_LEAD_TIME_RESET_POLICY.md) |
| E-11e | Reset lintas tindakan hanya aktif untuk aturan terverifikasi pada komponen dan konfigurasi yang sesuai. Bila belum terverifikasi, hanya acuan tindakan yang benar-benar selesai yang diperbarui. | APPROVED | Persetujuan Altop, 29 Des 2026 · [ADR lead time dan reset](PHASE_7_2_LEAD_TIME_RESET_POLICY.md) |

## Pending decisions / engineering proposals

| ID | Pertanyaan / usulan | Status | Gate |
|---|---|---|---|
| E-01 | Tentukan lokasi arsip artefak desain, target pemulihan produksi dan batas kehilangan data berdasarkan rehearsal. Target rehearsal mengikuti E-01c dan PIC sementara mengikuti E-10c. | OPEN | [Diskusi baseline, pengujian dan rollback](PHASE_7_2_BASELINE_TEST_ROLLBACK.md) |
| E-02 | Detail implementasi sesi, versi TanStack Query, konfigurasi cache berdasarkan pengukuran, dan evaluasi kebutuhan library form kompleks | OPEN | 7.2 dan sebelum fondasi terkait |
| E-03 | Endpoint dan DTO per fitur, detail schema dan ownership, jadwal penghentian akses `/legacy` dan detail operasional cutover dari hasil rehearsal | OPEN | 7.2 dan sebelum fitur terkait |
| E-04 | Detail perhitungan proyeksi menurut hari berkendara, pemetaan DTO dan kompatibilitas laporan legacy per periode | OPEN | [ADR estimasi odometer legacy](PHASE_7_2_LEGACY_ODOMETER_ESTIMATION.md) |
| E-05 | Retensi GPS local draft/titik sementara, persetujuan permanent trace, recovery dan privacy | OPEN | sebelum 7.9 |
| E-06 | Dukungan mode motor, biaya/quota/API restrictions, provider failover policy | OPEN | sebelum map integration |
| E-08 | Scope katalog rilis, spesifikasi/interval/izin gambar verified, reviewer dan manual fallback | OPEN | sebelum 7.6/publish |
| E-10 | Tentukan host dan akses staging, tooling browser, serta detail fixture dan mock. Host integrasi mengikuti E-10e. | OPEN | [Diskusi baseline, pengujian dan rollback](PHASE_7_2_BASELINE_TEST_ROLLBACK.md) |
| E-11 | Verifikasi aturan riil per model/varian, pengulangan delivery, DTO dan kompatibilitas servis rider dan portal | OPEN | [ADR lead time dan reset](PHASE_7_2_LEAD_TIME_RESET_POLICY.md) |

## Template catatan berikutnya

Tanggal · phase · decision ID · status (proposal/approved/rejected/superseded) · context/bukti · opsi dan dampak · keputusan user · acceptance/test IDs · files/frame IDs · owner · follow-up. Jika arah baru mengganti keputusan lama, jangan menghapus sejarah; tandai superseded dan buat revisi.

## Persetujuan masuk Phase 7.2

29 Desember 2026 · E-02a · APPROVED oleh Altop melalui balasan hasil audit. Migrasi dilakukan bertahap dengan pengalihan root rider di tahap akhir. Portal bengkel masuk cakupan regresi. Detail stack, rute, kontrak dan kontrol cutover dibahas per keputusan di [Phase 7.2 Architecture Discussion](PHASE_7_2_ARCHITECTURE_DISCUSSION.md).

Checkpoint Phase 7.1 mencatat tujuh skill terdeteksi, lima backlog OPEN dan 83 skenario runtime NOT RUN. Git belum tersedia untuk workspace ini. Verifikasi DB, browser, autentikasi FigCraft MCP dan aset web Barlow tetap tercatat dalam audit.
