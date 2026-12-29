# ADR E-04a–c · Kontrak inti Trip dan Odometer

29 Desember 2026 · Phase 7.2 · Prinsip disetujui Altop

Altop menyetujui dua efek Trip dan acuan odometer absolut, revisi per kendaraan, serta cek status dan retry eksplisit. Detail kontrak dan kebijakan yang memerlukan verifikasi atau persetujuan tetap tercatat di bawah. Halaman 10 FigCraft menentukan hasil transaksi. Halaman 11 menentukan state dan pemulihan. [Decision Log](DECISION_LOG.md) · [ADR kontrak API](PHASE_7_2_API_COMPATIBILITY_DISCUSSION.md) · [Developer Handoff](../handoff/Motiva-Developer-Handoff-V1.md)

## 1. Pisahkan perjalanan dari perubahan odometer · E-04a

| Skenario | Yang tercatat | Efek pada odometer |
|---|---|---|
| Trip belum tercakup oleh pembacaan acuan | Trip 30 km dengan metode, waktu dan bukti yang tersedia | Dari 12.480 ke 12.510 km. Server menerapkan delta 30 km satu kali. |
| Trip sudah tercakup oleh pembacaan acuan | Trip 30 km tetap masuk histori. Simpan alasan bahwa jarak sudah tercakup dan referensi pembacaan saat tersedia. | Tetap 12.480 km. Delta nol. Riwayat dan ringkasan perjalanan tetap menghitung 30 km sebagai perjalanan. |
| Kalibrasi fisik sesudah trip 12,4 km | Dari 12.462,4 km, pengguna mengonfirmasi pembacaan fisik 12.500 km sebagai penyesuaian absolut. | Menjadi 12.500 km. Trip 12,4 km yang sudah masuk histori tidak diputar ulang. Trip baru 5 km yang belum tercakup menghasilkan 12.505 km. |
| Pembacaan pertama saat nilai belum diketahui | Pembacaan menjadi baseline bertanggal. | Nilai sebelumnya tetap ditandai belum diketahui. Pembacaan pertama tidak menghasilkan delta perjalanan. Usulan untuk trip sebelum baseline adalah histori saja dengan penanda efek odo tidak dapat ditentukan. |
| Pembacaan sama | Angka terkonfirmasi yang sama menghasilkan no-op terhadap jarak. | Tidak ada km tambahan. Jika nilai identik berasal dari estimasi, tawarkan konfirmasi fisik yang mencatat perubahan sumber tanpa menambah jarak. |
| Koreksi turun | Pengguna memilih koreksi, meninjau sebelum dan sesudah, dan mengisi alasan. Histori lama dipertahankan. | Guard terhadap acuan servis yang sah tetap berlaku. Jika koreksi menyentuh bukti yang bertentangan, tahan commit sampai dampaknya ditinjau. |

**Usulan pengaman.** Setelah pembacaan fisik baru atau perubahan saat form terbuka, periksa ulang apakah trip sudah tercakup. Waktu trip dan waktu pembacaan menjadi bahan review. Untuk pembacaan fisik yang waktunya mendahului penulisan jarak yang sudah diterapkan, minta pembacaan baru atau arahkan ke alur koreksi historis setelah kebijakannya disepakati. Ini mencegah pembacaan lama menimpa perjalanan yang terjadi kemudian. [SC-04-01–07](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Kontrak kode Trip](../../src/lib/trips.ts) · [Kontrak kode Odometer](../../src/lib/garage.ts)

**Batas kontrak legacy.** POST trip lama selalu menambahkan jarak. Route odo lama memakai angka absolut dan `expectedOdometer` opsional. Pertahankan pembaca dan efek legacy selama kompatibel. Usulkan operasi baru dengan pilihan efek eksplisit untuk rider baru. Untuk data yang sudah mengaktifkan kontrak tersebut, mutasi lama yang melewati verifikasi baru hanya boleh diterjemahkan jika makna dan hasilnya dapat dipertahankan. Letakkan pengamanan di backend agar tab lama tidak melewati status arsip, revisi atau sumber jarak.

## 2. Bentuk API yang perlu disepakati

Nama berikut menunjukkan isi kontrak untuk diskusi API. Nama endpoint, format transport, dan schema penyimpanan disepakati terpisah.

| Bagian | Isi minimum yang diusulkan |
|---|---|
| **Intent Trip** | `vehicleId`, jarak yang direview, metode manual/rute/GPS, sumber estimasi bila ada, waktu perjalanan atau tanggal sesuai metode, pilihan `ADD_DISTANCE` atau `HISTORY_ONLY`, dan alasan/cakupan bila dipilih. Durasi dan koordinat mengikuti apa yang memang tersedia dan disetujui. |
| **Intent Odometer** | `vehicleId`, jenis pembacaan reguler atau koreksi, angka fisik absolut, waktu observasi, sumber pembacaan dan alasan untuk koreksi. Tunjukkan penanda estimasi dan baseline jika relevan. Pergantian meter mengikuti kontrak kejadian tersendiri menurut E-04f. |
| **Hasil review** | Revisi yang direview, odometer sebelum, delta yang akan diterapkan, odometer sesudah, penanda hasil histori saja atau baseline pertama, serta ringkasan efek pada jadwal. Preview membaca data tanpa membuat trip, log odo, ataupun reminder. |
| **Commit** | Intent yang sama, revisi yang direview, dan `operationId` yang stabil untuk satu submit. Identitas akun berasal dari sesi. Jika memakai izin commit terbatas waktu, server mengikat izin itu ke akun, kendaraan, intent dan revisi. |
| **Receipt commit** | `operationId`, ID trip atau peristiwa odo bila ada, kendaraan, efek odo terapan, revisi hasil commit dan waktu commit. Untuk no-op yang diterima, tandai efek nol secara eksplisit. Detail GPS tetap di luar receipt. |
| **Baca ulang** | Snapshot mutakhir dari kendaraan, histori, jadwal dan ringkasan reminder yang terdampak. Receipt menjawab hasil operasi tertentu, sedangkan snapshot dapat lebih baru dari receipt. |

**Presisi dan waktu.** Usulkan kilometer desimal dengan presisi tetap pada kontrak baru, sebagai string desimal kanonik yang diproses server dengan Decimal. Antarmuka tetap menampilkan format Indonesia. Bentuk angka di v1 tetap kompatibel. Waktu baca meter, waktu kejadian trip dan waktu commit disimpan dengan peran berbeda. Putuskan kebijakan untuk trip manual yang hanya mempunyai tanggal sebelum menetapkan validasi endpoint. [Schema Prisma](../../prisma/schema.prisma) · [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## 3. Konflik revisi · E-04b

Gunakan revisi per kendaraan untuk perubahan yang dapat mengubah hasil review. Periksa kepemilikan dan state di server. Gunakan lock kendaraan pada jalur tulis, baca revisi setelah lock, lalu tolak dengan konflik terstruktur bila snapshot berubah. Nilai odo bisa tetap sama ketika sumber, baseline atau jadwal berubah, sehingga kesamaan angka saja kurang memadai. Revisi perlu diperbarui pada penulisan yang memengaruhi preview, termasuk tindakan bengkel, worker estimasi bila masih aktif, dan arsip/restore. Ganti konteks tampilan dan buka detail motor lain tidak memindahkan kendaraan target. [Lock legacy](../../src/lib/db.ts) · [Penulis estimasi](../../src/lib/jobs.ts) · [PostgreSQL row locks](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-ROWS)

**Contoh.** Perangkat A dan B meninjau kendaraan pada revisi R7 dengan odo 12.450 km. A menyimpan trip 12,4 km sehingga hasil resmi 12.462,4 km dan revisi menjadi R8. B mengirim **operasi baru** dari R7. Server mengembalikan konflik HTTP 409 beserta petunjuk baca ulang. B mempertahankan draft, menampilkan dampak menggunakan snapshot R8, dan meminta konfirmasi ulang. Bila request yang datang adalah **retry operasi A yang sudah commit**, receipt A dikembalikan setelah cek akses walau revisi kendaraan sudah maju. [SC-06-14, SC-08-08, SC-10-03](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [RFC 9110 §15.5.10](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.10)

## 4. Pemulihan setelah timeout · E-04c

| Keadaan | Respons aplikasi |
|---|---|
| Draft belum pernah dikirim | Pertahankan sebagai draft. Koneksi kembali dapat memuat ulang pembacaan. Pengiriman memerlukan konfirmasi pengguna. |
| Simpan diminta, ACK belum diterima | Tampilkan “Status simpan belum diketahui”. Cek status melalui baca terotorisasi dengan ID operasi. Odometer terkonfirmasi tetap mengikuti snapshot resmi. |
| Receipt menunjukkan commit | Tampilkan hasil operasi dan baca ulang snapshot terkini. Jika data yang lebih baru sudah tersedia, pertahankan versi yang lebih baru di layar. |
| Belum ada receipt dan retry masih berlaku | Status tetap belum pasti. Pengguna boleh mengulang intent dan ID yang sama hanya melalui jalur idempotensi yang berlaku. Dua submit serentak harus menghasilkan satu trip dan satu perubahan odo. |
| Masa retry habis, payload asli hilang atau status tidak dapat dipastikan | Tahan retry otomatis maupun submit dengan ID baru untuk trip yang sama. Tinjau histori dan pembacaan resmi, lalu selesaikan ambiguitas melalui alur rekonsiliasi. Tidak adanya receipt saja belum membuktikan kegagalan. |

**Masa berlaku.** Backend lama menyimpan idempotensi 24 jam dan bisa menggunakan key yang sama lagi setelah catatan kedaluwarsa. Untuk kontrak baru, pisahkan jendela retry dari retensi bukti commit. Rekomendasi awal adalah batas retry yang diterbitkan dan diperiksa server, dengan bukti commit dipertahankan setidaknya selama jendela retry. Salah satu opsi adalah izin commit sementara dari review yang tervalidasi di server, dan receipt minimal ketika operasi berhasil. Alternatifnya adalah menyimpan catatan persiapan operasi di server dengan biaya satu penyimpanan tambahan. Pemulihan lintas reload memerlukan keputusan tentang penyimpanan pengenal operasi tanpa kredensial atau jejak GPS, terikat akun, serta masa hapusnya. Durasi dan format akhir masih terbuka. [Idempotensi legacy](../../src/lib/db.ts) · [SC-06-13 dan SC-08-06](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## 5. Usulan batas rilis dan pembuktian

- **Mulai dari Trip dengan dua efek jarak, baseline pertama, dan kalibrasi fisik saat ini.** Koreksi historis dan meter pengganti mengikuti E-04e–f. Bahas pemisahan estimasi harian sebelum kendaraan legacy berpindah ke aturan baru.
- **GPS dan rute.** Hasil GPS parsial, estimasi segmen hilang atau koreksi manual harus mempertahankan asal jarak. Uji 8,4 km tercatat, 12,4 km setelah estimasi 4 km, dan 13,2 km bila total manual dipilih. Simpan ringkasan sebagai default. Penyimpanan jejak memerlukan pilihan pengguna dan kebijakan E-05. [SC-06-08 dan SC-06-15](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
- **Verifikasi bersama.** Simulasikan server commit tetapi respons hilang, juga kebalikannya ketika request belum sampai, dua submit bersamaan, receipt setelah revisi berikutnya, konfirmasi beda akun, dan cadangan worker legacy. SC-10-01 dan SC-10-03 membuktikan efek hanya mengenai kendaraan yang dituju dan konsisten dengan jadwal serta Pengingat. Cek restore snapshot sintetis dan pertahankan status QA sesuai hasil aktual. [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

Durasi retry, retensi bukti commit, koreksi historis dan aturan meter baru disetujui di [ADR kebijakan odometer E-04d–f](PHASE_7_2_ODOMETER_POLICY_DISCUSSION.md). Perlakuan estimasi harian masih dalam [pembahasan](PHASE_7_2_LEGACY_ODOMETER_ESTIMATION.md).
