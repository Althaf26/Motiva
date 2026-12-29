# ADR E-11a–c · Kontrak inti Perawatan dan Pengingat

29 Desember 2026 · Phase 7.2 · Prinsip disetujui Altop

D-04, D-07 dan D-12 menetapkan kontrak produk. Altop menyetujui representasi jadwal per tindakan, aturan akhir bulan, reset lintas tindakan eksplisit, dan satu item Pengingat per siklus. Halaman 10 mengatur hasil transaksi. Halaman 11 mengatur state dan review. [Decision Log](DECISION_LOG.md) · [Developer Handoff](../handoff/Motiva-Developer-Handoff-V1.md)

## 1. Satu jadwal untuk setiap tindakan

Satu tindakan terjadwal memiliki identitas stabil pada komponen kendaraan, misalnya Ganti Oli, Bersihkan Filter, dan Ganti Filter. Backend memiliki aturan interval, acuan, bukti, target dan status tindakan. Antarmuka membaca proyeksi yang sama untuk Beranda, Perawatan, dan Pengingat. Worker membaca jadwal yang sama ketika memeriksa apakah delivery layak dikirim.

| Bagian kontrak | Aturan |
|---|---|
| Identitas | Acuan pada kendaraan, komponen dan tindakan. Nama label atau posisi di daftar dapat berubah tanpa memindahkan histori. |
| Pemicu | Bisa km, kalender, atau keduanya. Jika keduanya aktif, batas pertama yang tercapai berlaku dalam satu siklus. Interval kalender menyimpan satuan aslinya, termasuk hari dan bulan. |
| Acuan | Tanggal dan odometer kumulatif pada tindakan efektif terakhir, dengan sumber dan bukti per pemicu. Pemicu yang sengaja dinonaktifkan berbeda dari pemicu aktif yang datanya belum lengkap. |
| Preset dan custom | Nilai custom yang sah berlaku sampai pengguna meninjau dan mengonfirmasi kembali ke preset. Preview menampilkan sumber dan versi preset atau custom, satuan, dan target sebelum/sesudah. Perubahan nilai interval dari tanggal terakhir mempertahankan acuan tindakan. |
| Status | Batas yang diketahui dan sudah dilewati dapat menetapkan **Terlewat**. Jika batas aktif lain masih belum diketahui, laporkan **Perlu data/parsial** dan tampilkan batas yang diketahui. Jika semua data yang dibutuhkan tersedia, tepat di ambang berarti **Jatuh tempo** dan melewati berarti **Terlewat**. Proyeksi tanggal dari rata-rata pemakaian ditampilkan terpisah dari status yang sudah terbukti. |

**Aritmetika kalender.** Simpan tanggal servis sebagai tanggal bisnis yang konsisten dengan kalender WIB legacy, dan timestamp audit terpisah. Dua bulan kalender dari 28 Desember 2026 menghasilkan 28 Februari 2027. Jika tanggal asal tidak ada pada bulan tujuan, pilih hari terakhir bulan tujuan, misalnya 31 Januari + 1 bulan menjadi 28 atau 29 Februari. Hitung dari tanggal tindakan efektif, termasuk ketika interval diubah. [Kalender worker legacy](../../src/lib/jobs-policy.ts) · [SC-05-01, SC-05-02, SC-05-07 dan SC-05-08](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## 2. Reset bersyarat dan catatan servis

Catatan kunjungan menyimpan item tindakan yang sungguh dilakukan. Tindakan terjadwal yang selesai mengubah acuannya sendiri. Perubahan acuan tindakan lain membutuhkan aturan **eksplisit** pada komponen yang sama, dengan identitas versi dan alasan yang tampil di review. Reset turunan dicatat sebagai efek aturan, sehingga histori tidak menampilkan pekerjaan tambahan yang sebenarnya tidak dilakukan. Penggantian komponen tidak menyetel ulang jadwal komponen yang berbeda.

| Fixture desain | Sebelum | Sesudah |
|---|---|---|
| Bersihkan filter di 12.450 km | Target bersihkan 13.250 km dan ganti 13.450 km | Bersihkan **16.450 km**, ganti **13.450 km**. |
| Ganti filter di 12.450 km, tanpa aturan ikut reset | Target bersihkan 13.250 km | Ganti **24.450 km**, bersihkan tetap **13.250 km**. |
| Ganti filter di 12.450 km, dengan aturan eksplisit ikut reset bersihkan | Target bersihkan 13.250 km | Ganti **24.450 km**, bersihkan **16.450 km** melalui efek aturan yang diperlihatkan sebelum simpan. |
| Ganti oli di 12.462,4 km pada 28 Des, interval 2.000 km atau 2 bulan | Target oli lama 12.300 km atau 12 Januari | Oli **14.462,4 km atau 28 Februari 2027**. Siklus oli lama selesai. Jadwal filter tetap. |

[Frame ganti tanpa reset 233642](../../design/phase-6/frozen/evidence/png/233642.png) · [Frame ganti dengan reset 233693](../../design/phase-6/frozen/evidence/png/233693.png) · [Frame bersihkan 233808](../../design/phase-6/frozen/evidence/png/233808.png) · [SC-05-03–06](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

- **Kontrak review.** Tampilkan identitas kendaraan, revisi, odometer dan tanggal servis, daftar tindakan aktual, efek langsung dan turunan, target sebelum/sesudah, siklus pengingat yang terdampak dan satu total biaya kunjungan. Pemeriksaan tambahan yang tidak menyelesaikan tindakan terjadwal hanya menjadi histori. Untuk aksi yang juga menerima reset turunan dalam kunjungan yang sama, usulkan satu pembaruan acuan dengan prioritas bukti tindakan yang benar dilakukan, dan catat aturan yang ikut berlaku.
- **Commit dan rekalkulasi.** Simpan kunjungan, item, bukti sebelum/sesudah, revisi, jadwal dan perubahan status pengingat dalam transaksi yang sama atau dengan proyeksi yang memiliki jaminan pembacaan konsisten. Catat kebutuhan delivery di outbox dalam commit yang sama. Worker memrosesnya setelah commit. Edit, hapus atau backdate memicu hitung ulang tindakan terdampak dari histori efektif dan aturan yang berlaku saat peristiwa dicatat. Simpan riwayat koreksi, hitung ulang interval custom terbaru terhadap acuan yang sah, dan minta review bila urutan tanggal/odo bertentangan. Hapus catatan servis tidak menurunkan odometer fisik. [Servis legacy dan replay](../../src/lib/service.ts) · [SC-05-09, SC-05-10 dan SC-08-08](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
- **Kompatibilitas.** Saat ini validator dan indeks SQL membatasi satu item per komponen dalam satu kunjungan. Proyeksi legacy juga memakai satu pasang acuan komponen dan route penyelesaian QR memakai layanan servis yang sama. Operasi baru perlu membedakan tindakan pada komponen yang sama, mempertahankan satu biaya kunjungan, dan melewatkan writer portal melalui aturan domain yang sama. Nilai acuan lama hanya dapat menjadi acuan baru jika bukti tindakannya cocok. Periksa PDF, histori portal, Pro dan tampilan legacy sebelum mengaktifkan penulisan baru. [Indeks servis legacy](../../prisma/migrations/202612200001_initial/migration.sql) · [Complete QR](../../src/app/api/v1/workshop/handover/sessions/%5Btoken%5D/complete/route.ts) · [Migrasi bukti](../../prisma/migrations/202612270001_maintenance_evidence/migration.sql)

## 3. Pengingat mengikuti siklus tindakan

Pisahkan jadwal Perawatan, item di inbox Pengingat, dan percobaan pengiriman. Jadwal menyediakan target dan status. Item inbox mengacu ke siklus tindakan, dengan state read/unread dan snooze. Delivery memakai lead efektif, kanal, izin dan waktu kirim. Perubahan pada read/unread, lead atau snooze tidak mengubah target servis.

| Peristiwa | Efek pada Pengingat |
|---|---|
| Batas km atau tanggal masuk lead time | Ciptakan satu item logis untuk tindakan dalam siklus berjalan. Jika kedua batas bertepatan, tampilkan kedua alasan pada item yang sama. Lead default dan custom dihitung dari target yang sama. Nilai contoh 300 km / 7 hari pada matrix tetap fixture. |
| Snooze | Ubah kapan tindakan pengiriman berikutnya boleh berjalan. Target dan status Terlewat tetap terlihat. Periksa jadwal, izin, arsip dan status terbaru ketika snooze berakhir. |
| Catat tindakan selesai | Tutup siklus terdampak, invalidasi delivery lama yang belum dikirim, dan bentuk jadwal berikutnya dari acuan baru. Pertahankan histori delivery yang sudah terjadi. Tindakan lain mempertahankan siklusnya, kecuali aturan reset eksplisit menyatakannya ikut berubah. |
| Ubah interval atau koreksi histori | Jika acuan efektif sama, usulkan memperbarui target dalam siklus yang sama, lalu mengevaluasi ulang pengiriman pending. Jika acuan efektif berubah, hitung ulang siklus terkait. Bila edit/hapus mengaktifkan kembali acuan lama, periksa riwayat delivery sebelum membuat pengiriman baru. |
| Arsip dan restore | Arsip menghentikan delivery dan mengeluarkan tindakan dari pengingat aktif sambil mempertahankan histori. Saat restore, hitung ulang target dan status berdasarkan data yang sah. Pertahankan riwayat dan cegah pengiriman ulang yang hanya dipicu oleh perpindahan status arsip. |
| Izin push ditolak atau offline | Inbox tetap menjadi kanal dalam aplikasi. Tampilkan status offline dengan data lama yang aman atau keadaan tanpa cache. Izin browser hanya menentukan apakah push tersedia. |

**Deduplikasi dan pengiriman yang sedang berjalan.** Worker legacy memakai gabungan komponen, kanal, threshold dan tanggal acuan. Dua tindakan pada komponen yang sama dan tanggal yang sama membutuhkan identitas yang lebih presisi. Usulkan satu identitas siklus berdasarkan tindakan dan bukti efektif, disertai identitas delivery untuk tujuan dan kanal tertentu yang stabil saat retry. Beberapa perangkat bisa menerima push yang sama sesuai kebijakan izin. Gunakan identitas provider bila didukung. Periksa lagi status siklus saat akan mengirim. Jika provider sudah menerima permintaan sebelum servis selesai, catat hasil sebenarnya dan baca status terkini ketika notifikasi diklik. Uji race ini dengan provider mock dan respons ambigu. [NotificationLog legacy](../../prisma/schema.prisma) · [Pemeriksaan sebelum delivery](../../src/lib/jobs-outbox.ts)

[Frame Snooze 250452](../../design/phase-6/frozen/evidence/png/250452.png) memperlihatkan target **12.300 km atau 12 Januari 2027** dan status **Terlewat 150 km** tetap sama setelah waktu kirim digeser. Pakai SC-07-01–06, SC-03-06, SC-03-08, serta SC-10-01–02 untuk verifikasi lintas modul. [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## Pembahasan lanjutan

Default lead time dan persyaratan verifikasi aturan reset produksi disetujui di [ADR kebijakan E-11d–e](PHASE_7_2_LEAD_TIME_RESET_POLICY.md). Nama endpoint, schema penyimpanan, pengulangan notifikasi dan kebijakan audit tetap dicatat sebagai detail yang terbuka.
