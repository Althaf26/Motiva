# Roadmap backend Motiva dan frontend V2

Mulai dari Beranda V2, lanjut ke Perawatan, Garasi, Perjalanan, dan Pengaturan. Setiap layar selesai setelah kontrak API, perubahan backend, dan pengujian alurnya lulus. Audit backend mencakup akun, kendaraan, servis, perjalanan, bengkel, armada, dan worker. Portal bengkel dan fitur armada diuji pada alur yang ada. [Desain Beranda V2](../design/phase-6/Motiva-Beranda-V2.zip) · [Design system](../design-system/README.md) · [Inventaris API](api.md)

## Hasil eksekusi 27 Desember 2026

**Status rilis ditahan pada tahap 5.** Seluruh tes otomatis lokal lulus pada Next.js 16.5.3, Node 24.20.0, PostgreSQL 17.12 dan PostGIS 3.5. Bukti produksi, perangkat fisik, dan penyedia eksternal masih diperlukan. Build produksi lokal menggunakan ID `Th1KskVi2sgOHCjnUUB_f`.

| Tahap | Bukti dan keputusan |
| --- | --- |
| 0 · Baseline dan dependensi | Pada 16.3.4 dan sesudah pembaruan ke 16.5.3, 11 tes integrasi dan 70 pemeriksaan HTTP awal lulus. Audit awal menandai satu paket kritis dan lima paket tinggi di dependensi produksi. Pembaruan Zod 4.6.7, jsdom 27.0.1 dan override khusus `@prisma/config` untuk effect 3.22.6 serta deepmerge-ts 8.0.3 melengkapi pembaruan Next.js. Audit akhir penuh dan produksi mencatat nol temuan. Instalasi `npm ci`, validasi Prisma dan generate juga diuji pada salinan bersih. |
| 1 · Beranda | Pada data lama yang sama, empat respons kendaraan berukuran total 28.800 byte diganti satu respons dashboard 18.833 byte saat membuka Beranda. Ukuran tersebut mengecualikan profil dan daftar motor. Riwayat lengkap dimuat sesuai kebutuhan. Uji Chrome mencakup login, ganti motor, dan jaringan terputus. Respons terlambat, data tanpa acuan, dan pengulangan simpan diuji lewat DOM simulasi. |
| 2 · Data kendaraan | Migrasi `202612270001_maintenance_evidence` diuji pada skema kosong dan salinan data sebelum migrasi. Empat dari 24 komponen memiliki bukti penggantian sesuai tanggal serta odometer. Dua puluh lainnya menunggu konfirmasi. Tes meliputi koreksi odometer, pemilihan motor utama bersamaan, penggantian mundur, dan penghapusan servis. |
| 3 · Modul lain | Pengingat menggunakan aturan yang sama dengan Beranda. Daftar motor mendukung pengingat lintas kendaraan. Web Push membawa tautan ke komponen. Di Chrome, perjalanan manual dan GPS simulasi tanpa penyimpanan rute berhasil. Dua sesi browser memverifikasi pembuatan QR, masukan kode, izin, akses mitra, pencabutan dan logout. Tes regresi mencakup ekspor, OCR, armada dan pengiriman tiruan. |
| 4 · Keamanan lokal | 45 operasi terpetakan, 46 tes unit/adaptor, 3 tes klien, 11 tes integrasi dan 84 pemeriksaan HTTP lulus. Build dan TypeScript lulus. Tes mencakup pemisahan akun, peran, cookie dan origin, sesi sekali pakai, validasi, rahasia OTP, privasi GPS, serta penolakan akses QR kedaluwarsa. Cache Chrome berisi empat aset publik. Tinjauan HTTPS, CSP dengan penyedia aktif, log proxy, dan izin infrastruktur di staging masih terbuka. |
| 5 · Simulasi rilis lokal | Cadangan sebelum migrasi berhasil dibaca kembali oleh versi aplikasi sebelumnya. Setelah migrasi, restore ke database terpisah mempertahankan 2 motor, 5 servis, 4 perjalanan, 39 log odometer, dan 2 migrasi. Aplikasi baru berhasil membaca hasil restore. Redis tidak tersedia dan 12 preset matic tetap terbaca lewat PostgreSQL. |

### Pengukuran lokal

Empat klien paralel memakai data demo pada server produksi lokal yang sudah dipanaskan. Target lokal ditetapkan sebelum pengujian, dengan p95 di bawah 500 ms untuk baca, 750 ms untuk tulis, dan nol error. Tetapkan kembali target dan volume sesuai lingkungan staging.

| Skenario | Jumlah | p95 | Error |
| --- | ---: | ---: | ---: |
| Baca dashboard | 100 | 14 ms | 0 |
| Kirim odometer dengan kunci berbeda | 40 | 22 ms | 0 |
| Kirim ulang dengan satu kunci | 40 | 10 ms | 0 |

Jumlah log odometer bertambah dari 37 menjadi 78, sesuai dengan 40 operasi unik dan satu operasi yang diulang. Satu siklus worker dengan kanal pengiriman dinonaktifkan selesai dalam 30 ms dengan target lokal 5 detik. Antrean kosong saat pengukuran. Jeda pengiriman pada antrean berisi pekerjaan perlu diukur di staging.

### Menjalankan ulang di Mac ini

PostgreSQL berjalan di loopback port 55432. Database aplikasi demo `motiva` dan database tes `motiva_test` terpisah. Konfigurasi lokal, skrip, cadangan sintetis, dan log pemeriksaan berada di `~/.local/share/motiva-test/`. Bila server sudah berhenti, jalankan `~/.local/share/motiva-test/start.sh`. Jalankan perintah berikut dari direktori proyek dengan web dan worker pengembangan berhenti.

```sh
npm run check:api
npm test
npm run test:client
npm run build
npm run typecheck
npm run test:integration
npm run test:http
npm audit
```

Gunakan satu penyedia PostgreSQL lokal pada port tersebut. Bila beralih ke Compose, hentikan instans uji ini dengan `~/.local/share/motiva-test/pg/bin/pg_ctl -D ~/.local/share/motiva-test/data stop`. Masing-masing instans memakai direktori data sendiri.

### Sisa verifikasi sebelum rilis

1. Ulangi matriks keamanan di staging dengan HTTPS, reverse proxy, worker, Redis, dan kebijakan log yang akan dipakai. Validasi hak database serta proses migrasi pada platform tujuan.
2. Verifikasi izin kamera dan pemindaian QR optik, GPS, serta instalasi PWA pada perangkat fisik. Uji OTP, Google, OCR, Web Push, email dan WhatsApp untuk kanal yang akan diaktifkan dengan penerima uji yang disetujui.
3. Ukur beban dan jeda antrean staging. Latih rollback dan pemulihan pada infrastruktur tujuan. Catat hasil persetujuan alur pengguna sebelum deployment, lalu jalankan pemeriksaan pascarilis.

## Tahapan pelaksanaan

| Tahap | Pekerjaan | Syarat selesai |
| --- | --- | --- |
| **0. Baseline dan dependensi** | Siapkan PostgreSQL 17 dan PostGIS pada database khusus pengujian. Jalankan migrasi, seed, dan seluruh suite. Uji pembaruan Next.js lebih dulu. Tangani advisori Prisma, Zod, dan dependensi tes dalam perubahan terpisah agar regresi bisa dilacak. | Baseline HTTP dan database dapat diulang. Versi Next.js yang diperbarui lulus build, tes aplikasi, dan audit ulang. Setiap temuan dependensi tersisa punya dampak dan status tercatat. |
| **1. Beranda V2** | Tetapkan kontrak motor aktif, pembaruan odometer, prioritas perawatan, jadwal berikutnya, dan aktivitas terakhir. Tambahkan data ke kontrak `/api/v1` secara kompatibel. Ukur permintaan dan ukuran respons sebelum menentukan kebutuhan endpoint ringkasan. | Beranda desktop dan mobile memakai data nyata. Kasus garasi kosong, ganti motor cepat, riwayat kosong, data parsial, sesi berakhir, dan jaringan terputus teruji. |
| **2. Perawatan, garasi, dan servis** | Rapikan validasi rute, akses berdasarkan pemilik, serialisasi angka, dan transaksi. Catat asal acuan servis. Migrasikan data lama berdasarkan bukti yang tersedia. Uji pembuatan motor, pemilihan motor utama, koreksi odometer, pencatatan servis mundur, dan pemulihan acuan saat catatan dihapus. | Satu motor utama bila garasi terisi. Penggantian memperbarui acuan komponen sesuai aturan. Inspeksi, pembersihan, dan penyetelan tercatat sesuai jenisnya. Data lama lolos uji upgrade dan tetap bisa dibaca klien lama selama transisi. |
| **3. Perjalanan, pengingat, dan modul lain** | Uji simpan perjalanan manual dan GPS, riwayat keausan, serta pilihan penyimpanan rute. Selaraskan pengingat dengan pengaturan dan kondisi aktual di worker. Uji regresi autentikasi, OCR, biaya, PDF, armada, direktori bengkel, dan izin QR. | Percobaan ulang penyimpanan memakai kunci operasi yang sama dan menghasilkan satu catatan. Rute GPS terjaga sesuai izin. Pengingat, penyedia, serta akses Pro dan bengkel sesuai kontrak. |
| **4. Pengujian keamanan** | Tinjau kode, dependensi, konfigurasi produksi, dan kontrol akses. Jalankan matriks tes di staging dengan data sintetis. Masukkan tes regresi untuk kontrol yang diperbaiki. | Setiap kontrol punya hasil dan bukti. Temuan kritis dan tinggi yang berlaku sudah ditutup dan diuji ulang. |
| **5. Staging, rilis, dan final** | Jalankan skenario ujung ke ujung di desktop dan perangkat mobile. Uji beban, kegagalan Redis dan provider, kesiapan worker, migrasi data lama, pemulihan cadangan, dan rollback. Setelah syarat rilis terpenuhi, cek kesehatan aplikasi dan alur utama pada deployment. | Build dan suite lulus, metrik memenuhi target staging, alur utama disetujui, dan laporan final memuat versi, bukti, temuan, status rilis, dan masalah yang masih terbuka. |

Tahap 0 berjalan paralel dengan implementasi visual Beranda. Gabungkan Beranda ke alur pengguna setelah kontrak dan tes tahap 1 lulus. Gunakan fixture yang sama di tes backend dan frontend untuk kasus perawatan, odometer, serta ganti kendaraan.

## Kontrak pertama untuk Beranda V2

| Bagian desain | Sumber saat ini | Pekerjaan dan kasus penerimaan |
| --- | --- | --- |
| Motor aktif dan odometer | `GET /vehicles`, `GET /vehicles/:vehicleId/dashboard`, `GET .../odometer/logs` | Tetapkan sumber dan waktu pembaruan dari log yang relevan. Bedakan pembacaan, penambahan dari perjalanan, dan estimasi. Respons kendaraan sebelumnya yang tiba belakangan tidak boleh menimpa kendaraan aktif. |
| Perlu perhatian dan jadwal berikutnya | `GET /vehicles/:vehicleId/dashboard`, `src/lib/health.ts` | Susun status perawatan di server dari batas km, batas kalender, dan bukti acuan. Batas terlewati tampil **Terlewat**, tepat batas tampil **Jatuh tempo hari ini**. Terapkan ambang mendekati jadwal yang terdokumentasi dan pisahkan batas kalender dari prediksi berdasarkan pemakaian harian. Urutan dan hitungan konsisten di Beranda dan Perawatan. |
| Bukti servis awal | Acuan dasar di `src/lib/garage.ts`, riwayat di `GET .../service-records` | Pembuatan motor saat ini mengisi acuan dasar dari odometer awal dan tanggal pembuatan. Tambahkan penanda asal acuan sebelum Beranda menampilkan **Belum diketahui** atau estimasi parsial. Untuk data lama, pertahankan asal **belum diketahui** jika bukti tidak memadai. Batas yang diketahui dan sudah terlewati tetap tampil. |
| Aktivitas terakhir | Log odometer, servis, dan perjalanan | Sepakati urutan dengan zona WIB dan pemecah seri yang stabil. Tentukan apakah satu perjalanan yang juga menulis log odometer tampil sebagai satu aktivitas. Kirim ringkasan terbatas sesuai kebutuhan Beranda dan kecualikan geometri rute. |
| Catat servis dan perbarui odometer | `POST .../service-records`, `POST .../odometer` | Hubungkan formulir ke kendaraan yang dipilih. Gunakan ulang `Idempotency-Key` untuk pengulangan operasi yang sama. Pada konflik odometer, tampilkan data terbaru beserta masukan pengguna agar koreksi bisa dikonfirmasi. Perbarui ringkasan setelah server menyatakan penyimpanan berhasil. |
| Pengingat | `PATCH /me/preferences`, langganan push, worker | Selaraskan indikator dengan sumber datanya. Jika ikon membuka pusat pengingat lintas kendaraan, tetapkan data per kendaraan, jangkar ke komponen, dan aturan dibaca. Bedakan terjadwal, diterima penyedia, dan status yang belum dikonfirmasi. |

Ambang mendekati jadwal mengikuti batas awal 30% yang sudah digunakan Motiva. Satu acuan yang diketahui tetap dapat memicu peringatan. Jika bukti hanya sebagian dan batas itu masih jauh, tampilkan **Belum diketahui** beserta nilai yang tersedia. Pemeriksaan hak Pro berlaku pada OCR, analitik, PDF dan armada. Aktivitas perjalanan atau servis ditampilkan sekali. Pengingat ditandai telah dilihat selama sesi klien, sedangkan status pengiriman berasal dari worker. [Kontrak Beranda](garage.md) · [Pengingat](jobs.md)

## Matriks pengujian keamanan

Gunakan kontrol OWASP ASVS 5.0 yang relevan dan kategori risiko API sebagai acuan peninjauan. Catat versi build, lingkungan, kasus uji, hasil aktual, dan bukti yang telah menyamarkan data sensitif. [OWASP ASVS 5.0](https://github.com/OWASP/ASVS/releases/tag/v5.0.0_release) · [OWASP API Security Top 10](https://owasp.org/API-Security/editions/2023/en/0x11-t10/)

| Area | Kondisi yang harus terbukti |
| --- | --- |
| Akun dan sesi | OTP kedaluwarsa mengikuti kontrak, hanya dapat dipakai satu kali, dan batas permintaan bekerja. Refresh, logout, dan login beberapa tab konsisten. Mode OTP uji nonaktif di produksi. Origin dan atribut cookie sesuai konfigurasi HTTPS. |
| Kepemilikan dan peran | Dua akun sintetis hanya dapat membaca dan mengubah kendaraan serta turunannya sesuai haknya. Uji daftar, detail, mutasi, ekspor, dan akses Pro pada batas kedaluwarsa. |
| QR bengkel | Hanya mitra yang berhak dapat memakai izin yang diberikan. Sesi kedaluwarsa atau dicabut menolak baca dan tulis. Respons mitra mengecualikan rute GPS, catatan pribadi, dan identitas yang tidak diperlukan. |
| Input dan batas resource | Payload, ukuran foto OCR, batas daftar, koordinat, dan satuan odometer divalidasi. Tinjau kueri SQL berparameter, render teks pengguna, kebijakan CSP dengan frontend baru, dan pesan error yang diterima klien. |
| Data sensitif | Token, OTP, foto OCR, dan koordinat pribadi dikecualikan dari log dan cache publik. Periksa respons API serta service worker setelah login, logout, dan ganti akun. |
| Worker dan infrastruktur | Uji pemulihan pekerjaan tertunda, deduplikasi, dan retry terbatas lewat fixture internal. Tinjau izin database, rahasia, kebijakan proxy, pemisahan webhook, konfigurasi worker, dan advisori dependensi langsung serta transitif. |

## Bukti final dan syarat rilis

- [x] `check:api`, unit, klien, build, TypeScript, integrasi PostgreSQL/PostGIS, dan HTTP produksi lulus pada versi yang sama. Skenario utama mencakup login, ganti motor, catat servis, koreksi odometer, simpan perjalanan, pengingat, dan QR bengkel.
- [x] Pada dua akun dan beberapa kendaraan, data, status, dan mutasi tetap konsisten saat permintaan bersamaan atau diulang. Migrasi lulus dari database kosong dan salinan data lama yang disanitasi.
- [ ] Uji desktop dan perangkat mobile lulus untuk izin GPS, kamera, dan PWA. Penyedia yang akan diaktifkan, seperti OTP, OCR, dan Web Push, diverifikasi melalui akun serta perangkat uji.
- [ ] Catat profil beban dan target staging sebelum pengujian. Arsipkan latensi p95, tingkat error, dan jeda antrean untuk Beranda, operasi tulis, dan worker. Uji pemulihan layanan dan transaksi setelah gangguan.
- [ ] Tidak ada bug pemblokir atau temuan keamanan kritis/tinggi yang berlaku dan masih terbuka. Setiap temuan lain memiliki dampak, prioritas, dan keputusan rilis yang tercatat.
- [ ] Cadangan benar-benar dipulihkan di lingkungan terisolasi. Langkah rollback aplikasi dan pemulihan data diuji. Setelah deployment, verifikasi `/api/v1/health`, login, alur baca dan tulis utama, serta status worker. [Panduan deployment dan pemulihan](deploy.md)
