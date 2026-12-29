# Motiva

Motiva terdiri dari aplikasi web pengendara, portal bengkel, API, basis data, dan proses pengingat. Paket ini menggunakan tampilan prototipe HTML yang sudah dibuat. Jalankan melalui server agar formulir, sesi, dan penyimpanan bekerja.

## Baseline Git

Baseline awal mencakup aplikasi legacy, migrasi, data seed fiktif, serta dokumen arsitektur dan handoff. Dua berkas `.env.example` adalah template konfigurasi lokal, dengan kolom kredensial penyedia dibiarkan kosong. Simpan konfigurasi aktif dan data lokal di luar Git.

Bundel FigCraft dan bukti desain tersimpan terpisah. Untuk menjalankan `python3 docs/development/verify_starter.py` pada checkout baru, salin artefak freeze yang disetujui ke `design/phase-6/frozen/` sesuai [referensi desain](docs/development/DESIGN_REFERENCES.md).

## Coba di komputer sendiri

Gunakan **Node.js 22.14+** beserta npm dan **Docker Compose 2.23.1+** dengan kontainer Linux. Pada Windows, nyalakan Docker Desktop lebih dahulu. Klon repositori atau ekstrak paket lokal, lalu buka terminal di folder `Motiva` yang berisi `package.json`. Gunakan direktori baru tanpa berkas `.env` dari proyek lain. Pastikan port 3000, 55432 dan 56379 tersedia. Instalasi awal perlu jaringan untuk mengunduh paket dan image.

```sh
npm ci
npm run setup:local
npm run dev
```

Pada terminal kedua di folder yang sama, jalankan proses terjadwal.

```sh
npm run worker
```

Buka **http://localhost:3000**. Gunakan alamat tersebut agar origin sesuai dengan konfigurasi. Pilih login email, masukkan alamat di bawah, klik **Kirim kode OTP**, lalu salin kode uji enam angka yang muncul di halaman. Tidak ada pesan yang dikirim dalam mode ini.

| Peran | Alamat uji | Lokasi | Data |
| --- | --- | --- | --- |
| Pengendara Pro | `raka@example.test` | `/` | Yamaha NMAX 155 dan Honda CBR150R, catatan odometer, servis dan perjalanan |
| Pengelola bengkel | `mitra@example.test` | `/workshop` | Bengkel contoh di Kemang, Jakarta Selatan |

Gunakan jendela privat atau profil browser kedua untuk mencoba dua peran sekaligus. Untuk melihat garasi kosong, gunakan alamat fiktif lain berakhiran `@example.test`. Akun baru berperan sebagai pengendara Free. Untuk pencarian mitra contoh, gunakan lintang `-6.26` dan bujur `106.81`.

**Mode lokal hanya untuk data fiktif.** Kode OTP uji memungkinkan akses ke identitas apa pun di basis data lokal. Skrip membuat `.env` dengan kunci acak, menjalankan PostgreSQL dan Redis di loopback, menyiapkan basis data `motiva` dan `motiva_test`, memasang migrasi, memuat preset lalu membuat akun demo. Simpan `.env` selama volume lokal masih dipakai. Pembuatan kunci baru tidak mengubah kata sandi pada volume yang telah berjalan.

Untuk berhenti, tekan Ctrl+C di kedua terminal lalu jalankan `docker compose -f compose.local.yaml stop`. Untuk memulai kembali, jalankan `docker compose -f compose.local.yaml up -d --wait` lalu mulai web dan worker lagi. Data disimpan di volume. Jika Docker tidak tersedia, ikuti opsi PostgreSQL mandiri di bawah.

## Alur yang bisa dicoba

1. Masuk sebagai pengendara. Tinjau urutan komponen, zona motor, sisa kilometer dan tanggal jatuh tempo. Ganti kendaraan aktif untuk melihat riwayat yang terpisah.
2. Masukkan angka odometer pada NMAX, lalu catat penggantian satu komponen dengan tanggal hari ini dan odometer yang sama. Sisa umurnya kembali ke 100%. Tindakan pemeriksaan dan pembersihan tidak mengganti acuan.
3. Catat perjalanan. Periksa perubahan jarak, riwayat, keausan tiap komponen, serta ekspor PNG. Analitik biaya dan PDF tersedia untuk akun Pro.
4. Di jendela bengkel, buat sesi QR. Gunakan kamera atau kode sesi pada jendela pengendara. Periksa identitas bengkel dan motor yang dipilih. Pemilik menentukan izin. Akses berakhir setelah dicabut, servis selesai, atau 15 menit sejak sesi dibuat.
5. Periksa `http://localhost:3000/api/v1/health`. Status `ready` mengonfirmasi basis data, PostGIS dan preset. Periksa worker serta penyedia pengiriman secara terpisah.

## Isi paket

| Bagian | Implementasi dan panduan |
| --- | --- |
| Backend | Next.js App Router dan TypeScript, [indeks 45 operasi API](docs/api.md), [akun dan sesi](docs/auth.md) |
| Data | PostgreSQL 17, PostGIS, pgcrypto, Prisma, SQL di `prisma/migrations` dan 17 preset di `prisma/presets.json` |
| Garasi | [Empat tipe motor, enam zona, odometer, OCR dan kondisi komponen](docs/garage.md) |
| Servis | [Riwayat, biaya, PDF, perjalanan dan keausan](docs/records.md) |
| Kemitraan | [Direktori, sesi QR, pelanggan dan pendaftaran mitra](docs/workshop.md) |
| Operasional | [Pengaturan Pro oleh operator](docs/pro.md), [ringkasan armada per akun](docs/fleet.md) |
| Pengingat | [Worker dan Web Push](docs/jobs.md), [adaptor email dan WhatsApp](integrations/notify/README.md) |
| Aplikasi | [Kode klien, perangkat dan PWA](docs/client.md), sumber di `client/` dan hasil di `public/motiva.html` |
| Produksi | [Docker Compose, migrasi, cadangan dan pemulihan](docs/deploy.md) |
| Acuan | [Empat berkas Markdown sumber](docs/spesifikasi/) dan [catatan keputusan implementasi](docs/implementasi.md) |

## PostgreSQL mandiri tanpa Docker

Pada mesin pengembangan, siapkan dua database PostgreSQL 17 lokal dengan PostGIS 3.5 dan pgcrypto terpasang. Gunakan peran yang dapat membuat tabel dan skema untuk uji integrasi. Salin `.env.example` ke `.env` dan isi `DATABASE_URL`, `TEST_DATABASE_URL` dengan nama database berbeda, serta `JWT_SECRET` acak minimal 32 byte. Buat kunci dengan `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Kosongkan `REDIS_URL` bila Redis tidak dipakai. Untuk demo lokal terisolasi, tetapkan `OTP_DEV_MODE=true`, `APP_URL=http://localhost:3000` dan `NOTIFICATION_DELIVERY_ENABLED=false`.

```sh
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
npm run db:demo
npm run dev
```

Mulai `npm run worker` di terminal kedua. Di lingkungan produksi, lewati `db:demo` dan gunakan pengaturan pada panduan produksi.

## Verifikasi mandiri

Jalankan perintah berikut setelah instalasi di atas. Untuk menghindari penulisan ulang berkas build saat server berjalan, hentikan web dan worker terlebih dahulu. Biarkan PostgreSQL menyala.

```sh
npm run check:api
npm test
npm run test:client
npm run build
npm run typecheck
npm run test:integration
npm run test:http
```

Dua perintah terakhir memakai `TEST_DATABASE_URL` lokal khusus pengujian, menjalankan migrasi dan memuat preset. Tes HTTP memulai server produksi sementara di port lokal acak. Seluruh pengiriman eksternal dimatikan selama uji tersebut. Tes klien memakai DOM simulasi. Untuk satu siklus worker pada basis data demo, jalankan `npm run worker -- --once`.

## Sebelum produksi

Pasang kredensial di sisi server, aktifkan salah satu opsi login nyata, siapkan HTTPS, dan validasi batas pemakaian penyedia. Server produksi selalu menonaktifkan tampilan OTP uji. Verifikasi perangkat fisik, izin notifikasi, pengiriman nyata ke akun uji yang disetujui, pemulihan cadangan, serta beban yang diharapkan. Periksa interval preset terhadap panduan kendaraan yang akan didukung. Jangan menyebarkan berkas `.env`, basis data pengguna atau cadangan di repositori.

