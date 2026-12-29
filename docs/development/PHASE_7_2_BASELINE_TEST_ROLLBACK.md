# Motiva · Baseline Git, strategi pengujian dan rollback

29 Desember 2026 · Phase 7.2 · Usulan E-01 dan E-10

Arah arsitektur dan kontrak yang telah dipilih tercatat di Decision Log. Dokumen ini menyediakan pilihan sumber Git, pembuktian kesiapan, dan latihan rollback untuk persetujuan. [Decision Log](DECISION_LOG.md) · [Roadmap](FRONTEND_ROADMAP.md)

## 1. Baseline Git

Pemeriksaan lokal menemukan Git 2.50.1. `git rev-parse --show-toplevel` gagal di workspace Motiva. Pencarian metadata lokal dan daftar repo milik akun GitHub yang terhubung belum memberi kandidat repo resmi Motiva. Pemeriksaan akun tersebut terbatas pada repo dengan afiliasi pemilik. Folder dan sidik jari audit merekam keadaan source saat diperiksa. Identitas commit dan remote harus ditetapkan sebelum mengandalkannya untuk rollback.

| Jika tersedia | Arah yang disarankan | Bukti sebelum memakai baseline |
|---|---|---|
| Repo sumber resmi yang dikonfirmasi Altop | Cocokkan checkout resmi di lokasi terpisah dengan source lokal. Bedakan perubahan lokal sah dari perubahan upstream. Gunakan commit terverifikasi sebagai awal dan bawa perubahan lokal secara eksplisit. | Repo dan commit disepakati, diff ditinjau, cakupan source lengkap, build dan suite relevan dapat diulang. |
| Folder lokal adalah sumber saat ini | Siapkan cadangan source yang aksesnya dibatasi, lalu setelah persetujuan buat baseline Git lokal dari inventaris file yang sudah direview. Gunakan commit/tag baseline untuk merujuk versi legacy sebelum pengembangan. | Snapshot cocok dengan source, daftar file yang masuk Git direview, salinan pemulihan bisa dibuka dari lokasi lain, bukti baseline ditautkan ke commit. |

**Rekomendasi** — Tetapkan source resmi jika memang ada. Jika folder lokal adalah sumber yang hendak diteruskan, gunakan baseline Git lokal sebelum coding. Remote privat dapat dibahas jika kolaborasi lintas mesin dibutuhkan. Untuk cadangan setelah commit, `git bundle` dapat memuat commit dan refs yang dipilih dan diuji dengan pembukaan ulang. File di luar Git dan basis data memerlukan salinan terpisah. [Dokumentasi Git Bundle](https://git-scm.com/docs/git-bundle) · [Kesiapan lokal](LOCAL_READINESS.md)

- Inventaris Git mencakup source, lockfile, migrasi, fixture sintetis, aset yang diperlukan untuk build, ADR serta dokumentasi handoff dan acceptance. Review `.gitignore` dan daftar stage agar file konfigurasi lokal, kredensial, dump, log pribadi, dependensi dan output build tidak ikut. `.env.example` tetap dapat menyediakan nama variabel. [Git ignore](../../.gitignore) · [Build context](../../.dockerignore)
- Simpan paket freeze FigCraft dan evidence besar sebagai artefak terverifikasi dengan checksum yang sudah ada. Usulan awal adalah menyimpan indeks, prosedur pemulihan, dan checksum di Git, serta menyimpan bundel freeze utuh pada lokasi yang ditentukan bersama. Checkout untuk QA desain perlu memasang kembali bundel ke jalur kanonik sebelum menjalankan verifier. Alternatifnya, masukkan artefak yang disetujui ke repo jika portabilitas satu checkout lebih penting dari ukuran. [Referensi desain](DESIGN_REFERENCES.md)
- Untuk baseline rilis, catat commit, lockfile, versi Node/npm, artefak build, versi migrasi, konfigurasi rute dan worker, serta keputusan fitur yang mengubah hasil transaksi. Kode rollback harus dapat ditemukan dan dibangun kembali dari metadata itu.

## 2. Strategi pengujian

**Kondisi sekarang.** Node 24.20.0 dan npm 12.2.2 tersedia. Dockerfile menargetkan Node 22. CLI Playwright Python dan cache Chromium ditemukan. Docker, Colima, Podman dan CLI PostgreSQL/Redis tidak ditemukan di PATH saat cek. Status layanan, kompatibilitas binary di perangkat, dan akses ke environment staging masih belum terbukti. Jadikan runtime deployment yang dikonfirmasi sebagai baseline pengujian utama. Gunakan Node lokal sebagai pemeriksaan tambahan. [Dockerfile](../../Dockerfile) · [Package manifest](../../package.json)

| Lapisan | Usulan pemeriksaan | Bukti yang diharapkan |
|---|---|---|
| Source dan build legacy | Jalankan verifier, `npm run check:api`, typecheck, unit suite, build, serta `npm run test:client` setelah persetujuan lingkungan. | Kontrak route lama, build reproduktif dan regresi UI lama. jsdom membuktikan perilaku DOM yang diuji. Sesuaikan runner HTTP agar mempertahankan pemeriksaan legacy di jalur yang masih legacy setelah cutover. |
| Integrasi backend dan HTTP | Pakai PostgreSQL/PostGIS disposable dengan data sintetis. Jalankan suite integrasi dan HTTP setelah isolasi diverifikasi. Cakup dua akun, dua tab, timeout pascacommit, replay ID operasi, terminal expiry, arsip, QR, koreksi, reset dan deduplikasi reminder. | Penulisan atomik, pembacaan ulang, versi dan ownership sesuai kontrak. Gunakan jam/kalendar terkendali untuk batas akhir bulan, retry, dan lead time. |
| Browser rider dan portal | Usulkan Playwright Node/TypeScript sebagai runner E2E jangka panjang. Validasi sesi lintas tab, rute lama, back/reload, QR, tab dengan service worker lama, offline, push mock dan perbandingan layar frozen. CLI Python lokal dapat dipakai sebagai opsi awal untuk pemeriksaan terbatas setelah lingkungan disetujui. | Evidence dengan commit, fixture, engine dan versi browser, viewport, tema, hasil aktual, screenshot atau trace yang aman. |
| Perangkat dan aksesibilitas | Uji Safari iOS dan Chrome Android pada perangkat, serta browser desktop sesuai matrix. Uji kamera, GPS, izin, keyboard virtual, landscape, zoom/reflow, suara pembaca layar bila relevan, fokus dialog dan PWA terpasang. | Bukti perilaku perangkat nyata. Playwright WebKit berguna untuk cakupan otomatis dan tetap perlu pemeriksaan Safari yang ditargetkan. |

[Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Browser Playwright](https://playwright.dev/docs/browsers#webkit)

**Lingkungan dan efek samping.** Gunakan salinan kerja atau checkout uji bersih, database dan role uji terpisah, fixture sintetis, serta provider email, peta, notifikasi dan geolocation mock. Docker Compose adalah satu opsi untuk reproduksi PostGIS/Redis bila tooling disetujui. Instalasi PostgreSQL terpisah atau runner uji yang diotorisasi dapat dipakai bila memenuhi isolasi yang sama. Runner integrasi sekarang dapat memuat `.env`, lalu migrate dan seed terhadap target uji. Runner HTTP juga membuat dan membersihkan fixture. Verifikasi target database, role, koneksi eksternal dan variabel yang diteruskan sebelum menjalankannya. `test:client` dan build menulis artefak aplikasi. [Runner integrasi](../../scripts/integration.mjs) · [Runner HTTP](../../tests/http.ts) · [Compose lokal](../../compose.local.yaml)

**Ukuran keberhasilan.** Jalankan regresi legacy sebelum perubahan dan setelah tiap paket migrasi. Mulai dari P0 Trip/Odometer, Perawatan/Pengingat, arsip, isolasi kendaraan/akun dan QR. Gunakan 86 SC-ID kanonik tanpa mengubah acceptance. Rilis memerlukan bukti runtime untuk semua kasus applicable, validasi tiga N/A dan lima backlog release-blocking. Simpan hasil per SC-ID. Status audit sebelumnya tetap 83 runtime NOT RUN dan 3 N/A. [Backlog kanonik](../handoff/Motiva-Development-Backlog-V1.csv)

## 3. Rollback per lapisan

| Gejala | Tindakan yang diusulkan | Pemeriksaan setelahnya |
|---|---|---|
| Rute baru, fokus atau render rider rusak | Balikkan entry/routing rider ke build legacy yang cocok. Pertahankan worker transisi dan backend yang memahami schema saat ini. | Periksa `/`, `/workshop`, `/legacy` bila tersedia, notifikasi lama, tab lama dan login. |
| Mutasi baru memberi hasil salah, terjadi duplikasi atau ada konflik akses | Hentikan mutasi pada domain terdampak. Pertahankan baca aman dan status operasi. Identifikasi transaksi terkonfirmasi versus pending, lalu perbaiki maju menggunakan bukti dan aturan koreksi. | Periksa receipt, revisi, odo, jadwal, reminder dan histori. Hindari re-enable penulis estimasi legacy pada kendaraan yang sudah berpindah. |
| Worker, cache atau pengiriman bermasalah | Hentikan delivery baru bila perlu. Kembalikan versi worker yang kompatibel dan periksa klaim serta delivery yang sudah diterima provider sebelum retry. Pertahankan jalur notifikasi lama selama masa transisi. | /workshop dapat memuat dokumen yang benar, jadwal lama tidak dikirim ulang, izin dan status inbox konsisten. |
| Kerusakan data yang membutuhkan restore | Restore cadangan terverifikasi ke database baru yang terisolasi. Bandingkan dengan operasi yang terjadi setelah snapshot. Bahas rekonsiliasi dan pengalihan setelah data diperiksa. | Cek migrasi, jumlah baris, ID dan histori sampel, konsistensi aturan ukur, receipt yang masih berlaku, serta transaksi setelah snapshot. |

[ADR kontrak API dan rollback](PHASE_7_2_API_COMPATIBILITY_DISCUSSION.md) · [ADR transisi service worker](PHASE_7_2_ROUTING_CUTOVER_DISCUSSION.md) · [Dokumentasi PostgreSQL pg_restore](https://www.postgresql.org/docs/current/app-pgrestore.html)

**Rehearsal yang disarankan.** Buat data sintetis di versi legacy, ambil cadangan, jalankan migrasi aditif di salinan, lalu buat Trip dan Servis dengan jalur baru. Latih rollback entry rider sambil mempertahankan backend kompatibel. Ulangi dengan worker dari versi lama yang masih terdaftar pada browser, termasuk login portal, QR, dan klik push. Restore cadangan ke database terisolasi secara terpisah dan catat transaksi yang hanya ada di versi sesudah snapshot. Ukur waktu pemulihan, tentukan target waktu dan batas kehilangan data bersama Altop berdasarkan hasil. Pisahkan prosedur rollback UI dari prosedur pemulihan DB.

**Urutan dan peran usulan.** Altop menetapkan source dan scope. Engineering menyiapkan baseline yang bisa dipulihkan, lalu QA dan engineering mencatat hasil legacy di environment uji. Engineering dan pemilik data melatih kompatibilitas dan restore sebelum pengalihan root. QA dan Altop meninjau regresi portal, kasus P0 dan lima blocker sebelum signoff. Pemilik aktual, milestone bertanggal dan target pemulihan dibahas setelah kondisi lingkungan terverifikasi.

## Keputusan untuk Altop

1. Pilih repo sumber resmi bila ada atau rencanakan baseline Git lokal dari workspace sekarang. Persetujuan arah Git dan izin membuat repo, commit, tag atau remote dapat dicatat dengan lingkup terpisah.
2. Setujui lapisan uji legacy, integrasi PostGIS terisolasi, Playwright Node/TypeScript sebagai kandidat runner, dan perangkat fisik untuk gate rilis. Tentukan penyedia environment uji setelah inventaris alat.
3. Setujui rehearsal rollback UI terlebih dahulu dengan backend kompatibel, penghentian mutasi terdampak untuk masalah integritas, serta restore DB di lingkungan terpisah sebagai latihan pemulihan data. Tetapkan pemilik dan target pemulihan setelah rehearsal yang disetujui.
