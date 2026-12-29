# ADR E-04d–f · Jendela retry, koreksi historis dan pergantian meter

29 Desember 2026 · Phase 7.2 · APPROVED oleh Altop

Altop menyetujui retry 24 jam, retensi bukti commit 30 hari, koreksi historis berbasis bukti dan rumus kumulatif pergantian meter. Detail DTO, format penyimpanan dan estimasi legacy masuk pembahasan berikutnya. [ADR Trip dan Odometer](PHASE_7_2_TRIP_ODOMETER_CONTRACT.md) · [Decision Log](DECISION_LOG.md)

## 1. Jendela retry dan retensi bukti commit · E-04d

| Kebijakan | Keputusan | Dampak |
|---|---|---|
| Jendela retry untuk operasi yang sama | **24 jam** sejak server menerbitkan ID operasi yang siap dikirim setelah review. Server menetapkan batas absolut dan memeriksanya sebelum menerima penulisan baru. | Membuka waktu pemulihan koneksi atau sesi dalam satu hari. Waktu tidak diperpanjang oleh retry atau cek status. Review yang kedaluwarsa dan belum pernah dikirim dapat dibuat ulang. |
| Pencarian bukti commit | **30 hari** sejak commit untuk receipt minimal yang terotorisasi. Gunakan pencarian hanya-baca meski jendela retry telah habis. | Memberi waktu untuk memeriksa simpan setelah perangkat lama offline. Uji volume dan pembersihan receipt dalam rehearsal. |
| Histori Trip, Odometer dan koreksi | Data domain dan auditnya mengikuti kebijakan masing-masing. | Jadwal purge receipt operasional berdiri sendiri. Histori yang menjadi bukti servis, pergantian meter atau rekonsiliasi tetap tunduk pada kontrak data dan aturan penghapusan akun. |

Angka 24 jam mengambil durasi idempotensi legacy sebagai acuan. Kode lama menghitung kedaluwarsa dari penyimpanan hasil dan dapat menerima kembali key setelah catatan hilang. Kontrak baru memakai batas server untuk menolak penulisan baru dengan identitas operasi kedaluwarsa, termasuk sesudah receipt dibersihkan. Altop memilih 30 hari untuk pemulihan pascacommit. Alternatif 7 hari mengurangi penyimpanan dengan waktu pemeriksaan yang lebih singkat. [Idempotensi legacy](../../src/lib/db.ts) · [Cleanup worker](../../src/lib/jobs.ts)

- Receipt minimal berisi ID operasi, jenis hasil, referensi kendaraan yang diperlukan untuk scope, ID trip atau peristiwa odo, revisi hasil commit dan waktu commit. Jika UI membutuhkan delta atau nilai hasil, ambil dari proyeksi yang diizinkan pada akun tersebut. Receipt tidak memuat koordinat, payload mentah, foto meter, teks alasan, atau kredensial. Cek sesi dan cakupan akses saat membaca.
- Setelah timeout, periksa receipt. Jika commit ditemukan, baca ulang keadaan mutakhir. Dalam jendela retry, hasil yang belum pasti hanya dapat diulang lewat submit eksplisit dengan ID dan intent asli. Setelah jendela berakhir, operasi yang tidak ditemukan tetap perlu rekonsiliasi histori. Patuhi status itu walau pengguna berganti perangkat atau melakukan reload.
- Tegakkan batas retry pada keputusan server yang konsisten dengan lock transaksi. Percobaan yang diterima sebelum batas bisa selesai setelahnya. Selama proses itu belum menghasilkan receipt, tampilkan bahwa hasil belum diketahui. Buktikan perilaku tepat di batas waktu, dua submit bersamaan, putus koneksi sesudah commit, dan pembacaan receipt setelah purge. Untuk pemulihan lintas reload, penyimpanan pengenal lokal harus terikat akun, punya masa hapus, dan tunduk pada kebijakan draft lokasi E-05. [SC-06-13 dan SC-08-06](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## 2. Aturan koreksi historis · E-04e

Case SC-04-03 menunjukkan kesalahan input 15.000 km yang dikoreksi menjadi 13.000 km dengan alasan dan preview jadwal. Kode legacy sudah menahan koreksi yang menurunkan angka melewati acuan servis terkonfirmasi. Gunakan pengamanan itu ketika mengevaluasi kompatibilitas. Pisahkan kalibrasi hari ini, revisi kejadian lama, dan penambahan bukti historis. [Kode koreksi sekarang](../../src/lib/garage.ts) · [Frame Koreksi 233119](../../design/phase-6/frozen/evidence/png/233119.png)

| Kasus | Perilaku dan pemeriksaan |
|---|---|
| Angka terkini salah input | Pilih pembacaan yang salah, isi angka hasil koreksi dan alasan. Review nilai sebelum/sesudah, histori dan target jadwal yang berubah. Append peristiwa koreksi yang mereferensikan data asli. Pembatalan tanpa efek ke data. |
| Memperbaiki pembacaan lama dengan bukti yang lengkap | Tampilkan waktu kejadian asli, waktu koreksi dan dampak dari titik itu menuju pembacaan absolut sah berikutnya. Hitung ulang efek dari transaksi yang relevan dengan urutan deterministik. Uji bahwa trip yang sudah tercakup atau histori saja tetap demikian. Pertahankan pembacaan absolut berikutnya jika buktinya independen dan masih konsisten. |
| Memasukkan pembacaan lama yang baru ditemukan | Gunakan sebagai bukti sejarah dengan waktu efektif pada masa itu. Periksa apakah sejalan dengan pembacaan dan pergantian meter terdekat. Tampilkan dampaknya dalam preview sebelum ada perubahan pada angka hari ini. |
| Data lama ambigu atau bertentangan | Tahan penerapan jika cakupan trip tidak dapat dibuktikan, estimasi bercampur dengan fisik, revisi berubah, atau hasil menyalahi pembacaan/servis sah. Tampilkan acuan yang bertentangan dan minta bukti tambahan. Bukti lama yang belum terverifikasi tetap berstatus belum diketahui. |

**Contoh deterministik.** Pembacaan awal yang salah tercatat 15.000. Setelahnya ada satu trip +40 km yang diketahui perhitungannya dan belum tercakup oleh acuan awal. Jika pembacaan awal dikoreksi menjadi 13.000, proyeksi sementara menjadi 13.040 km. Jika ada pembacaan fisik independen 13.060 yang lebih baru, nilai efektif setelah titik itu tetap 13.060. Koreksi memengaruhi histori dan, jika acuan jadwal ikut berubah, proyeksi perawatan dihitung kembali dari bukti yang sah pada waktu terkait. Koreksi tidak menghasilkan trip negatif atau menghapus peristiwa asli. Pertahankan riwayat delivery yang sah dan hitung jadwal pengiriman berikutnya dari proyeksi terkini.

**Batas rilis yang diusulkan.** Buka koreksi sederhana pada pembacaan yang salah selama acuan berikutnya bisa dibuktikan dan tidak ada konflik yang belum selesai. Untuk sejarah yang tidak dapat direkonstruksi dengan yakin, tawarkan pemeriksaan konflik alih-alih menebak aturan urutan. Verifikasi juga bahwa receipt Trip yang telah terkonfirmasi tetap melaporkan hasil pada waktu commit, sementara pembacaan ulang menunjukkan proyeksi hasil koreksi. [SC-04-03, SC-04-06 dan SC-05-10](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Migrasi status bukti legacy](../../prisma/migrations/202612270001_maintenance_evidence/migration.sql)

## 3. Pergantian meter · E-04f

Catat pergantian sebagai kejadian tersendiri untuk kendaraan yang sama. Hubungkan pembacaan meter lama di saat dilepas dengan angka awal meter baru saat dipasang. Konfirmasi waktu pemasangan dan angka meter baru saat dibaca. Simpan histori, acuan servis, dan identitas kendaraan. [Frame Speedometer baru 233241](../../design/phase-6/frozen/evidence/png/233241.png) · [Frame Detail penggantian 233280](../../design/phase-6/frozen/evidence/png/233280.png)

> **Jarak kumulatif = jarak kumulatif saat pemasangan + (angka meter baru sekarang − angka meter baru saat dipasang).**

- **Fixture frozen.** Meter lama dilepas pada 15.000 km sebagai acuan kumulatif. Meter baru mulai 0 km dan kini 25 km. Preview dan hasil terkonfirmasi menunjukkan **15.025 km**.
- **Meter pengganti mulai di angka nonnol.** Dengan acuan kumulatif 15.000 km, meter baru mulai 200 km dan kini 225 km, hasilnya tetap **15.025 km**. Angka awal meter pengganti tidak menambah jarak kendaraan.
- **Pergantian kedua.** Jika meter yang dilepas sudah pernah diganti, petakan angka mentahnya melalui histori meter untuk memperoleh jarak kumulatif saat dilepas. Gunakan angka kumulatif itu sebagai acuan pemasangan berikutnya. Riwayat servis tetap merujuk jarak kendaraan yang kumulatif.
- **Konflik, bukti kosong dan overlap.** Tahan commit bila pembacaan awal, acuan kumulatif, unit atau waktu pemasangan tidak dapat dipastikan, atau nilai saat ini lebih kecil dari nilai pemasangan tanpa penjelasan yang valid. Jangan mengasumsikan nilai awal nol. Tinjau jarak dari trip atau estimasi yang telah diterapkan sejak pemasangan. Pembacaan fisik yang lebih baru menetapkan apa yang sudah tercakup dan trip tersebut tetap ada di histori, tanpa menambah jarak lagi.

Pergantian meter mengikuti review revisi dan receipt yang sama. Preview menunjukkan nilai lama, nilai awal meter baru, bacaan saat ini, dan jarak kumulatif. Konfirmasi menyimpan riwayat pergantian dan hasil proyeksi secara atomik. Uji ganti kedua, angka awal nonnol, pembacaan kosong, waktu yang bertabrakan dengan trip, dan retry setelah commit. [SC-04-04 dan SC-08-08](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## Pembahasan berikutnya

Perlakuan estimasi harian legacy yang sudah masuk odometer, penggunaan rata-rata pemakaian, dan dampaknya ke jadwal serta pengingat dibahas di [Estimasi odometer legacy](PHASE_7_2_LEGACY_ODOMETER_ESTIMATION.md). Status desain dan runtime mengikuti matrix kanonik.
