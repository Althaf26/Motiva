# Keputusan implementasi dan batas pengujian

Versi 1.0.0, 20 Desember 2026. Empat dokumen sumber ada di direktori `spesifikasi/`. Gunakan `prisma/schema.prisma` dan migrasi SQL untuk pemasangan. Potongan skema pada dokumen sumber tidak mencakup tabel dan indeks tambahan yang dipakai versi ini.

## Pemetaan kebutuhan

| Modul PRD | Yang tersedia | Batas pemakaian |
| --- | --- | --- |
| A · Akun dan garasi | OTP email/WhatsApp, verifikasi token Google, sesi, beberapa motor, empat tipe transmisi, 17 preset | Akun baru Free. Operator memberikan Pro dan peran mitra secara terpisah. Tidak ada penagihan otomatis. |
| B · Kesehatan | Status jarak dan waktu, prediksi jatuh tempo, informasi komponen, gejala, pengingat | Angka dihitung dari interval dan acuan yang dicatat. Preset contoh perlu divalidasi untuk setiap model. |
| C · Odometer | Pembacaan manual, koreksi terkonfirmasi, estimasi terjadwal, OCR Pro, perjalanan GPS | OCR memerlukan Google Cloud Vision. GPS berjalan selama halaman aktif. Periksa pembacaan aktual secara berkala agar jarak estimasi dan perjalanan yang sama dapat dikoreksi. |
| D · Visualisasi | Tampilan HTML dengan enam zona interaktif dan status dari server | Visualisasi WebGL 3D belum dibuat. Desain berikutnya menunggu arahan. |
| E · Servis dan biaya | Tindakan per komponen, penggantian, pemulihan acuan, biaya bulanan dan tahunan, Rp/km, PDF | Biaya per km menggunakan perubahan odometer yang tercatat. Huruf di luar cakupan fon PDF standar dapat diganti karakter pengganti. |
| F · Bengkel | Lokasi PostGIS, peta Leaflet, QR dan kode manual, izin sementara, pembatalan, servis terverifikasi, riwayat | Sesi 15 menit. Pemeriksaan status setiap empat detik saat halaman terlihat. Peta membutuhkan koneksi ke penyedia ubin. |
| G · Perjalanan | Catatan manual dan GPS, GeoJSON opsional, keausan historis, ekspor PNG vertikal dan transparan | Ekspor berlangsung di perangkat. Rute tersedia bagi pemilik yang memilih untuk menyimpannya. |
| Fase lanjutan | API perawatan armada dalam satu akun Pro dan analisis biaya | Organisasi multiakun, pengemudi, delegasi armada, dan layar khusus armada belum termasuk. |

## Alasan teknis

- **Klien.** Next.js menyajikan aplikasi HTML, CSS dan JavaScript yang memakai aset visual prototipe. Alamat utama dan portal bengkel memakai origin yang sama dengan API. Service worker khusus menyimpan aset publik. Data akun, akses bengkel dan penulisan memerlukan koneksi. Perubahan luring tidak diantrikan secara permanen.
- **Integritas.** `src/lib/api.ts` memvalidasi parameter dan isi sebelum akses basis data. `src/lib/db.ts` mengunci kendaraan untuk setiap perubahan yang berisiko bertabrakan. Pada operasi yang mendukung pengulangan, hasil dan catatan idempotensi disimpan bersama dalam transaksi PostgreSQL. Kunci berlaku 24 jam dan terikat akun, metode, jalur serta isi. Redis menyimpan preset selama lima menit. Saat Redis tidak tersedia, aplikasi mengambil data dari PostgreSQL.
- **Perhitungan.** `src/lib/health.ts` dipakai bersama oleh dasbor, portal, pengingat, ringkasan armada dan penghitungan keausan. Odometer menyimpan dua angka desimal agar perjalanan 0,01 km tetap tercatat. Biaya disimpan sebagai bilangan bulat rupiah. Kalender menggunakan WIB. Penggantian hanya menggeser acuan jika tanggal dan angka odometer keduanya tidak mundur. Riwayat yang dihapus memicu penghitungan ulang acuan.
- **Privasi.** Sesi QR memakai token acak yang disimpan dalam bentuk digest. Server memeriksa izin dan kedaluwarsa setiap kali membaca atau menyelesaikan servis. Data yang dibagikan dibatasi pada kendaraan dan komponen terkait. Hindari pencatatan URL yang memuat token pada proksi, CDN dan pemantauan eksternal. Foto odometer dikirim untuk OCR setelah validasi tanpa arsip permanen di Motiva.
- **Pengiriman.** Worker menjalankan estimasi pukul 00.30 WIB dan pengingat pukul 08.00 WIB. Pemeriksaan kedaluwarsa berjalan tiap lima menit. Antrean persisten mencatat ambang, kanal, siklus servis dan upaya pengiriman. Respons penerimaan provider tidak menjamin pesan terbaca. Adaptor email dan WhatsApp dijalankan terpisah dari Compose utama.

## Bukti uji lokal

Salinan kode diekstrak ke folder bersih, dipasang dengan `npm ci` dan dibangun kembali. Lingkungan uji menggunakan Node.js 24, PostgreSQL 17, PostGIS 3.5 dan pgcrypto. Pengujian menggunakan data fiktif.

| Pemeriksaan | Hasil |
| --- | --- |
| Pemeriksaan statis metode dan jalur | 34 dari 34 operasi yang diminta dan 11 operasi tambahan. Pemeriksaan ini memverifikasi keberadaan rute. |
| TypeScript dan build produksi | Lulus |
| Unit dan adaptor | 45 lulus |
| Klien dengan DOM simulasi dan respons tiruan | 2 lulus |
| Integrasi dengan PostgreSQL dan PostGIS | 11 lulus, termasuk pemisahan akun, QR, kedaluwarsa, pengiriman ulang, pengingat dan transaksi bersamaan |
| Pemeriksaan HTTP atas server produksi lokal | 70 lulus, termasuk penolakan permintaan tanpa hak akses dan OTP produksi tanpa penyedia |
| Login pengembangan untuk dua peran | OTP, profil, pembaruan sesi, pembacaan garasi atau data bengkel dan logout berhasil |
| Formulir dengan server pengembangan | DOM simulasi berhasil masuk ke dua peran, menampilkan data PostgreSQL dan keluar |
| Cache Redis 8.0.2 lokal | Preset tersimpan dengan masa berlaku lima menit. Layanan tetap mengembalikan 12 preset matic yang sama sesudah Redis dihentikan. Compose menargetkan Redis 7. |
| Worker satu putaran | Berhasil dengan kanal pengiriman dinonaktifkan |

Pengujian yang masih diperlukan meliputi eksekusi Docker Compose, kunci Google, Web Push nyata, email atau WhatsApp nyata, GPS dan kamera perangkat fisik, uji beban serta pemulihan cadangan produksi. Sebelum meluncurkan layanan, jalankan pemeriksaan tersebut di lingkungan staging dengan konfigurasi terpisah.

