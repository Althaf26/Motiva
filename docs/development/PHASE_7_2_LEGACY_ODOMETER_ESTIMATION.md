# ADR E-04g · Transisi estimasi odometer legacy

29 Desember 2026 · Phase 7.2 · APPROVED oleh Altop

Altop menyetujui penghentian penambahan estimasi harian per kendaraan saat transisi, pemakaian rata-rata untuk proyeksi jadwal, dan konfirmasi pembacaan fisik ketika angka legacy bercampur. Estimasi jarak rute dan pelengkapan segmen GPS tetap masuk review Trip dengan sumber yang dinyatakan. [Decision Log](DECISION_LOG.md) · [ADR Trip dan Odometer](PHASE_7_2_TRIP_ODOMETER_CONTRACT.md)

## 1. Perilaku legacy dan masalahnya

- Saat `autoEstimateEnabled` aktif, worker mengejar hari yang belum diproses berdasarkan `autoEstimateThrough` dan hari berkendara dalam kalender WIB. Untuk setiap hari yang dipilih, worker menambah `dailyAvgKm` langsung pada `currentOdometer`, menulis log `auto_estimate` dan mengatur `isOdometerEstimated`. Worker memakai lock kendaraan, yang mengurutkan penulisan tetapi tidak membuktikan apakah jarak fisik yang sama sudah masuk sebagai Trip. [Estimator legacy](../../src/lib/jobs.ts) · [Kalender worker](../../src/lib/jobs-policy.ts)
- Mesin perawatan memakai `currentOdometer` untuk sisa kilometer. Ia juga memakai rata-rata km/hari untuk proyeksi tanggal. Worker memakai hasil perawatan itu saat membuat dan memeriksa ulang pengingat. Karena itu, estimasi harian dapat menggeser status servis serta memicu pengingat. [Health engine](../../src/lib/health.ts) · [Pengiriman reminder](../../src/lib/jobs-outbox.ts)
- Nama sumber pada log terakhir dan flag sekarang membantu memberi label, tetapi tidak membuktikan seluruh rantai jarak. Sebagai contoh, jalur Catat Servis lama bisa memakai nilai odo saat form dibuka dan mengubah status estimasi bila angka layanan hari itu sama. Menjumlahkan semua log estimasi lalu mengurangkannya dari angka sekarang juga keliru ketika sebagian estimasi sudah digantikan pembacaan fisik. [Form servis legacy](../../client/service.js) · [Pencatatan servis legacy](../../src/lib/service.ts)

## 2. Pilihan yang dibahas

| Pilihan | Manfaat | Konsekuensi |
|---|---|---|
| Lanjutkan auto-increment untuk semua kendaraan | Pengalaman angka berjalan tetap serupa bagi pengguna lama. | Perlu membuktikan cakupan pemakaian tiap hari agar estimasi dan Trip tidak menambah jarak yang sama. Label “estimasi” saja tidak menyelesaikan hitungan ganda. |
| Matikan auto-increment untuk semua kendaraan sekaligus | Satu perilaku lebih cepat diterapkan. | Angka dan reminder pengguna lama dapat berubah mendadak. Riwayat yang telah bercampur tetap membutuhkan rekonsiliasi. |
| **Hentikan auto-increment bertahap per kendaraan** | Pertahankan perilaku kendaraan lama sampai siap. Setelah transisi, estimasi hanya membantu proyeksi jadwal, dengan sumber yang jelas. | Perlu batas transisi, konfirmasi acuan pada data campuran, dan aturan agar instalasi lama tidak mengaktifkan penambahan kembali. |

**Keputusan** — Lakukan transisi per kendaraan. Kendaraan baru memakai kebijakan baru sejak awal. Kendaraan lama yang masih berada di alur legacy tetap menjalankan pengaturan lama selama coexistence. Setelah kendaraan berpindah, worker berhenti menulis tambahan harian ke odometer. Rata-rata km/hari yang layak dapat dipakai untuk perkiraan tanggal servis dengan label estimasi. Jadwal dan preferensi legacy dipertahankan sebagai data sumber. Pemeriksaan perlu memastikan apakah hari berkendara lama sesuai untuk proyeksi atau memerlukan konfirmasi pengguna. [Strategi coexistence](ADR-E-02c-e-COEXISTENCE-RENDERING-SESSION.md)

## 3. Acuan odometer dan transisi

| Kondisi kendaraan | Penanganan yang diusulkan |
|---|---|
| Kendaraan baru | Mulai dari pembacaan pertama atau status belum diketahui. Pertahankan nol hanya jika angka tersebut dibuktikan sebagai pembacaan. |
| Kendaraan legacy dengan acuan yang dapat diverifikasi | Gunakan pembacaan fisik atau acuan sah beserta delta Trip yang telah direkonsiliasi. Buktikan rantainya konsisten sebelum mengaktifkan kebijakan baru. |
| Kendaraan legacy dengan angka campuran | Tampilkan nilai terakhir sebagai estimasi legacy beserta sumber/waktunya, jika diketahui. Minta pembacaan fisik dan review sebelum memakai angka itu sebagai acuan operasional baru. Biarkan bagian yang belum terbukti tetap tidak diketahui. |
| Kendaraan telah berpindah | Tulis odometer melalui pembacaan, koreksi, pergantian meter atau Trip yang direview. Tahan jalur worker harian dan perubahan dari klien lama yang dapat mengaktifkannya kembali. |

**Contoh fixture usulan.** Pembacaan sah terakhir 12.450 km. Estimasi harian kemudian menaikkan angka legacy menjadi 12.500 km. Saat transisi pengguna mengonfirmasi meter fisik 12.480 km. Jika tidak ada acuan servis atau riwayat sah yang bertentangan, 12.480 km menjadi acuan baru. Selisih terhadap angka legacy ditelusuri sebagai supersesi estimasi, bukan perjalanan atau koreksi negatif atas jarak yang memang telah terbukti. Trip lama yang sudah tercakup tetap di histori dengan delta nol. Trip baru 5 km yang belum tercakup menghasilkan 12.485 km. Simpan log estimasi lama dengan penanda cakupan yang diketahui. Jangan menghapus atau mengubahnya menjadi catatan jarak yang terverifikasi. [ADR rekonsiliasi](PHASE_7_2_TRIP_ODOMETER_CONTRACT.md) · [ADR koreksi berbasis bukti](PHASE_7_2_ODOMETER_POLICY_DISCUSSION.md)

**Batas transisi.** Sejajarkan penulisan acuan, revisi, dan status transisi dalam transaksi. Worker dan route legacy harus membaca batas ini dengan aturan yang sama. Hentikan catch-up sebelum mengaktifkan jalur baru pada kendaraan tersebut. Buktikan bahwa work yang sudah dijadwalkan tidak dapat menambah angka setelah batas itu, termasuk saat worker restart atau percobaan terjadi dua kali. Jangan menghidupkan ulang penambahan harian hanya karena rollback UI. [ADR kompatibilitas data](PHASE_7_2_API_COMPATIBILITY_DISCUSSION.md)

## 4. Jadwal, pengingat, dan proyeksi legacy

- **Jadwal.** Gunakan odometer efektif yang dapat ditelusuri ke acuan dan transaksi yang telah direkonsiliasi. Bedakan angka itu dari pembacaan fisik terakhir, jika keduanya berbeda. Bila bukti km belum cukup, tampilkan “Perlu pembacaan odometer” pada penilaian jarak. Jalur tanggal tetap berjalan jika buktinya tersedia. Rata-rata dipakai untuk memperkirakan kapan target km akan tercapai.
- **Pengingat.** Target km dan tanggal tetap dari satu mesin jadwal. Pengingat tanggal tetap berlaku ketika bukti kalender cukup. Perkiraan boleh mendukung pesan informatif untuk pembaruan odo sesuai kontrak pengingat. Status “Jatuh tempo” dari batas jarak memerlukan bukti yang dapat ditelusuri. Tinjau antrean notifikasi sebelum kirim setelah transisi, dan pertahankan histori delivery yang benar-benar terjadi. Jangan mengirim ulang siklus yang sama hanya karena mengganti proyeksi. [Health engine dan jadwal legacy](../../src/lib/health.ts) · [SC-07-01](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
- **Kompatibilitas.** Uji pembaca lama untuk odometer, jadwal, fleet Pro, konteks portal serta biaya per km. Laporan biaya legacy saat ini menjumlahkan delta odometer bertanda, termasuk penyesuaian estimasi. Pertahankan arti laporan lama sampai ada kontrak untuk periode dan sumber yang mencakup kedua mode. Grafik Trip pada UI baru mengambil catatan Trip sesuai kontrak Grafik. [Laporan biaya legacy](../../src/lib/reports.ts) · [SC-10-04](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## 5. Pembuktian sebelum aktivasi

Gunakan fixture untuk kendaraan bersih, kendaraan dengan data campuran, kalibrasi setelah Trip, angka fisik sama dengan estimasi, dan angka fisik lebih rendah dari estimasi namun masih cocok dengan riwayat. Tambahkan dua worker bersamaan, catch-up melintasi tanggal WIB, aktor portal yang sedang menyelesaikan servis, serta pengguna legacy yang membuka pengaturan estimasi setelah kendaraan berpindah. Periksa odometer, revisi, sumber, histori, status jadwal, antrean pengingat dan perilaku rollback. SC-04-02, SC-04-05–07, SC-07-01 dan SC-08-08 menjadi rujukan acceptance. [Test worker legacy](../../tests/integration/jobs.test.ts) · [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

Format penyimpanan, kalkulasi proyeksi menurut hari berkendara, dan kompatibilitas laporan per periode tetap masuk kontrak rinci. Penggunaan odometer oleh jadwal dan Pengingat dibahas di [kontrak Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md).
