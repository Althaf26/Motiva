# Motiva · Baseline Git, strategi pengujian dan rollback

Phase 7.2 · E-01a–c dan E-10a–f disetujui Altop

Arah arsitektur, pembagian environment uji, host integrasi, PIC sementara, target rehearsal, dan urutan milestone telah disetujui. Host staging dan target pemulihan produksi masih dalam pembahasan. [Decision Log](DECISION_LOG.md) · [Milestone Phase 7.3](FRONTEND_ROADMAP.md#milestone-phase-73)

## 1. Baseline Git

Commit awal `dbd8bff` di `main` menjadi acuan source legacy sesuai E-01a. Untuk rehearsal rollback, siapkan artefak build legacy dan buktikan kompatibilitasnya dengan backend, worker, dan skema saat cutover. [Commit baseline](https://github.com/Althaf26/Motiva/commit/dbd8bff33e8a5245d20f6dfd5b652ec7f12f6c37)

- Inventaris Git mencakup source, lockfile, migrasi, fixture sintetis, aset yang diperlukan untuk build, ADR serta dokumentasi handoff dan acceptance. Review `.gitignore` dan daftar stage agar file konfigurasi lokal, kredensial, dump, log pribadi, dependensi dan output build tidak ikut. `.env.example` tetap dapat menyediakan nama variabel. [Git ignore](../../.gitignore) · [Build context](../../.dockerignore)
- Indeks dan checksum freeze tersedia di Git. Bundel FigCraft dan bukti desain disimpan terpisah sesuai E-01a. Checkout untuk QA desain perlu memulihkan salinan terotorisasi ke jalur kanonik sebelum menjalankan verifier. Lokasi arsip jangka panjang masih terbuka. [Referensi desain](DESIGN_REFERENCES.md)
- Untuk baseline rilis, catat commit, lockfile, versi Node/npm, artefak build, versi migrasi, konfigurasi rute dan worker, serta keputusan fitur yang mengubah hasil transaksi. Kode rollback harus dapat ditemukan dan dibangun kembali dari metadata itu.

## 2. Strategi pengujian

**Gate disetujui melalui E-10a.**

| Gate | Syarat lulus |
|---|---|
| Sebelum paket pertama | Build, typecheck, kontrak API, unit test dan regresi legacy lulus. Rekam bukti pembanding untuk login rider, `/workshop`, dan QR. Verifikasi isolasi DB dan provider sebelum runner migrasi dan seed dijalankan. |
| Sebelum menggabungkan tiap paket | Semua SC-ID terdampak dan regresi legacy terkait lulus. Buktikan efek transaksi melalui DB dan pembacaan ulang API. Cakup timeout pascacommit, replay ID operasi, konflik revisi, isolasi akun dan kendaraan, reset per tindakan, serta deduplikasi pengingat sesuai perubahan. |
| Sebelum mengalihkan `/` | Semua 83 kasus runtime applicable lulus, 3 N/A dikonfirmasi, seluruh P0 bebas regresi dan DEV-QA-08/11/15/16/20 selesai dengan bukti. Rehearsal mencakup service worker, `/workshop`, QR dua sisi, tautan lama, push, dan rollback dengan data yang ditulis rider baru. QA dan Altop memberi signoff sebelum pengalihan. |

**Inventaris tooling.** Node 24.20.0, npm 12.2.2 dan CLI Playwright Python tersedia saat pemeriksaan. Dockerfile menargetkan Node 22. Docker, Colima, Podman dan CLI PostgreSQL/Redis tidak ditemukan di PATH. Akses staging dan kemampuan menjalankan layanan uji perlu diverifikasi. [Dockerfile](../../Dockerfile) · [Package manifest](../../package.json)

### Environment uji

| Environment | Cakupan sesuai E-10b |
|---|---|
| Integrasi per paket | GitHub Actions `ubuntu-24.04` x64 sesuai E-10e. Pakai checkout bersih, Node 22 sesuai Dockerfile dan PostgreSQL 17/PostGIS 3.5 disposable dengan role khusus dan port DB yang diakses lewat loopback. Sediakan dua akun rider, satu akun bengkel, kendaraan aktif dan arsip, serta provider mock. Simpan verifikasi freeze lokal dengan identitas revisi source yang sama. |
| Staging menjelang cutover | Satu origin HTTPS berakses terbatas untuk rider, `/workshop`, dan API. Gunakan DB, Redis dan worker khusus staging, data sintetis dan provider mock. Cakup sesi, QR, tab lama, service worker, PWA dan rehearsal rollback pada browser serta perangkat fisik. |

| Lapisan | Usulan pemeriksaan | Bukti yang diharapkan |
|---|---|---|
| Source dan build legacy | Jalankan verifier, `npm run check:api`, typecheck, unit suite, build, serta `npm run test:client` setelah persetujuan lingkungan. | Kontrak route lama, build reproduktif dan regresi UI lama. jsdom membuktikan perilaku DOM yang diuji. Sesuaikan runner HTTP agar mempertahankan pemeriksaan legacy di jalur yang masih legacy setelah cutover. |
| Integrasi backend dan HTTP | Pakai PostgreSQL/PostGIS disposable dengan data sintetis. Jalankan suite integrasi dan HTTP setelah isolasi diverifikasi. Cakup dua akun, dua tab, timeout pascacommit, replay ID operasi, terminal expiry, arsip, QR, koreksi, reset dan deduplikasi reminder. | Penulisan atomik, pembacaan ulang, versi dan ownership sesuai kontrak. Gunakan jam/kalendar terkendali untuk batas akhir bulan, retry, dan lead time. |
| Browser rider dan portal | Usulkan Playwright Node/TypeScript sebagai runner E2E jangka panjang. Validasi sesi lintas tab, rute lama, back/reload, QR, tab dengan service worker lama, offline, push mock dan perbandingan layar frozen. CLI Python lokal dapat dipakai sebagai opsi awal untuk pemeriksaan terbatas setelah lingkungan disetujui. | Evidence dengan commit, fixture, engine dan versi browser, viewport, tema, hasil aktual, screenshot atau trace yang aman. |
| Perangkat dan aksesibilitas | Uji Safari iOS dan Chrome Android pada perangkat, serta browser desktop sesuai matrix. Uji kamera, GPS, izin, keyboard virtual, landscape, zoom/reflow, suara pembaca layar bila relevan, fokus dialog dan PWA terpasang. | Bukti perilaku perangkat nyata. Playwright WebKit berguna untuk cakupan otomatis dan tetap perlu pemeriksaan Safari yang ditargetkan. |

[Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Browser Playwright](https://playwright.dev/docs/browsers#webkit)

**Lingkungan dan efek samping.** Gunakan salinan kerja atau checkout uji bersih, database dan role uji terpisah, fixture sintetis, serta provider email, peta, notifikasi dan geolocation mock. Docker Compose adalah satu opsi untuk reproduksi PostGIS/Redis bila tooling disetujui. Instalasi PostgreSQL terpisah atau runner uji yang diotorisasi dapat dipakai bila memenuhi isolasi yang sama. Runner integrasi sekarang dapat memuat `.env`, lalu migrate dan seed terhadap target uji. Runner HTTP juga membuat dan membersihkan fixture. Verifikasi target database, role, koneksi eksternal dan variabel yang diteruskan sebelum menjalankannya. `test:client` dan build menulis artefak aplikasi. [Runner integrasi](../../scripts/integration.mjs) · [Runner HTTP](../../tests/http.ts) · [Compose lokal](../../compose.local.yaml)

**Ukuran keberhasilan.** Jalankan regresi legacy sebelum perubahan dan setelah tiap paket migrasi. Mulai dari P0 Trip/Odometer, Perawatan/Pengingat, arsip, isolasi kendaraan/akun dan QR. Gunakan 86 SC-ID kanonik tanpa mengubah acceptance. Rilis memerlukan bukti runtime untuk semua kasus applicable, validasi tiga N/A dan lima backlog release-blocking. Simpan hasil per SC-ID. Status audit sebelumnya tetap 83 runtime NOT RUN dan 3 N/A. [Backlog kanonik](../handoff/Motiva-Development-Backlog-V1.csv)

### Checklist gate baseline pra-7.3

| Pemeriksaan | Bukti yang akan direkam |
|---|---|
| Source dan isolasi | Catat commit source `dbd8bff`, revisi workflow, Node/npm, dan versi image. Verifikasi bahwa `TEST_DATABASE_URL` menuju DB disposable loopback, terpisah dari dev dan produksi. Pastikan PostGIS dan pgcrypto tersedia, role uji dapat membuat schema fixture, serta data dan konfigurasi penyedia produksi tidak ikut ke job. |
| Build dan suite legacy | Jalankan `npm ci`, `npm run check:api`, `npm run build`, `npm run typecheck`, `npm test`, dan `npm run test:client`. Rekam hasil per langkah, termasuk kasus gagal atau terlewati. Pemeriksaan API membuktikan pemetaan metode dan rute, sedangkan jsdom membuktikan perilaku DOM pada kasus yang diuji. |
| Integrasi DB dan HTTP | Setelah isolasi dan build terverifikasi, jalankan `npm run test:integration` dan `npm run test:http` dengan DB disposable. Runner melakukan migrasi dan seed. Rekam health `ready`, respons rute legacy, dan hasil kasus otorisasi serta transaksi yang dicakup. |
| Smoke browser | Pakai dua konteks browser terpisah dengan akun rider dan bengkel sintetis. Verifikasi login dan akses `/workshop`. Buat sesi QR, tempel kode pada rider, setujui akses untuk kendaraan uji, selesaikan servis, dan baca ulang histori. OTP uji hanya pada app loopback dengan DB disposable. Suite HTTP memakai sesi fixture dan memeriksa rute, sehingga bukti login dan interaksi QR dicatat dari smoke browser. |
| Freeze dan persetujuan masuk | Verifikasi bundel freeze secara lokal dan tautkan hasil ke revisi baseline. Satukan log runner, fixture, bukti browser, hasil aktual, serta kasus `FAIL` atau `NOT RUN`. Altop memeriksa bukti gate baseline dan memberi persetujuan eksekusi paket pertama setelah gate lulus. |

Checklist disetujui melalui E-10f. Matriks runtime Phase 7.12 dan lima backlog release-blocking mengikuti gate cutover pada E-10a. [Skrip proyek](../../package.json) · [Runner HTTP](../../tests/http.ts) · [Alur QR legacy](../workshop.md)

### Hasil gate baseline

**Pemeriksaan teknis lulus** pada source `dbd8bff33e8a5245d20f6dfd5b652ec7f12f6c37` dan workflow `79ebbbfbb6b845aa33457f982568638f2b60f83b`. Runner Ubuntu x64 memakai Node 22 dan DB disposable PostgreSQL 17/PostGIS 3.5. [Run GitHub Actions](https://github.com/Althaf26/Motiva/actions/runs/52581136781)

| Pemeriksaan | Hasil aktual |
|---|---|
| Instalasi, build, typecheck dan kontrak API | Lulus. Indeks API mencocokkan 45 operasi. |
| Unit, DOM legacy, integrasi DB dan HTTP | 46 unit, 3 DOM, 11 integrasi, dan 84 pemeriksaan HTTP lulus. Suite Node mencatat 0 gagal dan 0 skip. |
| Smoke browser legacy | Chromium 145.0.7632.6, 1440×900, dua profil terisolasi dan fixture sintetis. Login rider dan `/workshop`, persetujuan QR dengan kode tempel, penyelesaian servis, dan satu catatan yang terbaca ulang di histori lulus. |
| Integritas freeze lokal | `python3 docs/development/verify_starter.py` lulus pada ekspor commit `dbd8bff` dengan aset freeze lokal yang dipulihkan. Terverifikasi 671 artefak, termasuk 654 PNG, serta checksum native `d0d63665ecd9f9609c077d17db0e5b25474fba63dcc6d6166c669540571b157e`. |

Altop menyetujui pelaksanaan [paket fondasi](PHASE_7_3_FOUNDATIONS.md) melalui E-10g. Bukti ini menjadi pembanding legacy untuk gate paket. Status skenario runtime kanonik mengikuti bukti per SC-ID pada fase yang relevan.

## 3. Rollback per lapisan

**Pemicu dan tindakan disetujui melalui E-01b.**

| Pemicu | Tindakan | Pemeriksaan setelahnya |
|---|---|---|
| Gate gagal sebelum pengalihan | Tahan cutover. Perbaiki penyebab dan ulangi pemeriksaan terdampak. | Verifikasi bukti gate sebelum mengalihkan `/`. |
| Satu regresi P0 terkonfirmasi setelah cutover pada login, alur inti rider, `/workshop`, atau QR | Pulihkan routing rider ke build legacy yang sudah lulus rehearsal dengan skema aktif. Pertahankan backend dan service worker kompatibel. | Ulangi smoke test login, portal, QR, tab lama, dan klik push. |
| Satu indikasi valid akses lintas akun, simpan ganda, atau hasil transaksi salah | Segera batasi akses atau penulisan terdampak. Pertahankan pembacaan aman dan akses terotorisasi ke status operasi. Rekonsiliasi memakai bukti commit sebelum membuka kembali penulisan. | Periksa receipt, revisi, odometer, jadwal, pengingat, dan histori. Kendaraan yang sudah transisi tetap menggunakan aturan odometer baru. |
| Worker mengirim ganda atau cache menukar dokumen portal dan rider | Jeda delivery yang terdampak dan cek pengiriman yang sudah diterima provider sebelum retry. Untuk cache yang tertukar, pulihkan worker kompatibel dan rollback routing bila portal masih terganggu. | Verifikasi `/workshop` memuat dokumen yang benar, pengiriman tetap satu kali per event, dan inbox konsisten. |
| Kerusakan data membutuhkan restore | Pulihkan cadangan terverifikasi ke DB terisolasi. Rekonsiliasi transaksi setelah snapshot dan verifikasi data sebelum mempertimbangkan pengalihan DB. | Cek migrasi, ID dan histori, konsistensi aturan ukur, receipt yang masih berlaku, serta transaksi setelah snapshot. |

Cacat lokal yang tidak menghambat alur inti atau mengancam data dapat diperbaiki di versi aktif.

[ADR kontrak API dan rollback](PHASE_7_2_API_COMPATIBILITY_DISCUSSION.md) · [ADR transisi service worker](PHASE_7_2_ROUTING_CUTOVER_DISCUSSION.md) · [Dokumentasi PostgreSQL pg_restore](https://www.postgresql.org/docs/current/app-pgrestore.html)

**Rehearsal yang disarankan.** Buat data sintetis di versi legacy, ambil cadangan, jalankan migrasi aditif di salinan, lalu buat Trip dan Servis dengan jalur baru. Latih rollback entry rider sambil mempertahankan backend kompatibel. Ulangi dengan worker dari versi lama yang masih terdaftar pada browser, termasuk login portal, QR, dan klik push. Restore cadangan ke database terisolasi dan identifikasi transaksi setelah snapshot untuk rekonsiliasi. Gunakan hasil rehearsal untuk membahas target pemulihan produksi bersama Altop.

### Target rehearsal

| Tindakan | Target E-01c | Akhir pengukuran |
|---|---|---|
| Batasi akses, mutasi, atau delivery terdampak | ≤5 menit sejak indikasi valid | Pembatasan jalur terdampak terverifikasi. |
| Rollback routing rider | ≤15 menit sejak regresi P0 terkonfirmasi | Build legacy kompatibel aktif. Smoke test login, `/workshop`, dan QR lulus. |
| Restore DB terisolasi | ≤2 jam sejak keputusan restore | Cadangan pulih, integritas dasar lulus, dan transaksi setelah snapshot teridentifikasi untuk rekonsiliasi. |

Rekonsiliasi dan verifikasi data menjadi syarat sebelum pengalihan DB. Target produksi dan batas kehilangan data dibahas setelah rehearsal.

### Penanggung jawab

Altop sementara memegang semua peran sesuai E-10c. Pada peran Engineering, Altop menyiapkan environment dan build pemulihan serta menjalankan tindakan insiden. Pada peran QA, Altop memeriksa bukti dan smoke test. Pada peran pemilik data, Altop memimpin restore dan rekonsiliasi. Pada peran Product Owner, Altop mengambil keputusan go/no-go dan menyetujui pembukaan kembali alur setelah bukti pemulihan cukup.

## Keputusan yang masih terbuka

1. Tentukan host dan akses staging, runner browser, serta detail fixture dan provider mock.
2. Tentukan lokasi arsip freeze jangka panjang. Tinjau target pemulihan produksi dan batas kehilangan data setelah rehearsal.
