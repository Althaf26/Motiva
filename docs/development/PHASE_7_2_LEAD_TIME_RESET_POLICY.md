# ADR E-11d–e · Lead time default dan aturan reset per komponen

29 Desember 2026 · Phase 7.2 · APPROVED oleh Altop

Altop menyetujui lead time default 300 km atau 7 hari yang dibatasi 20% dari interval efektif setiap pemicu, serta reset lintas tindakan hanya untuk aturan yang sudah terverifikasi. Verifikasi aturan produksi untuk tiap model dan varian tetap berada pada pekerjaan katalog E-08. [ADR Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) · [Decision Log](DECISION_LOG.md)

## 1. Lead time default

**E-11d** — Gunakan **300 km atau 7 hari**, mengikuti angka fixture SC-07-01/02, dengan batas maksimum **20% dari panjang interval efektif** bagi setiap pemicu. Angka ini merupakan kebijakan pemberitahuan Motiva. Jadwal dan interval servis tetap berasal dari aturan tindakan yang disetujui. Batas proporsional menghindari pengingat yang langsung layak dikirim setelah servis ketika intervalnya pendek. [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Frame pengaturan lead 250267](../../design/phase-6/frozen/evidence/png/250267.png)

| Aspek | Aturan yang diusulkan |
|---|---|
| Pemicu jarak | Lead default adalah yang lebih kecil antara 300 km dan 20% interval km. Bulatkan ke bawah sesuai presisi kontrak jarak. Berlaku jika target dan odometer yang relevan memiliki bukti. |
| Pemicu tanggal | Lead default adalah yang lebih kecil antara 7 hari dan 20% selisih jumlah hari kalender dari acuan efektif ke tanggal target, dibulatkan ke bawah. Hitung setelah menerapkan aturan akhir bulan. Target dalam bulan tetap memakai bulan kalender. |
| Dua pemicu | Item dalam satu siklus dapat menjadi layak dikirim saat salah satu batas lead terverifikasi tercapai. Jika keduanya terpenuhi, gabungkan alasannya dalam satu item. Tampilkan status Perawatan berdasarkan jadwal dan kualitas bukti yang sama. |
| Custom dan kembali ke default | Boleh mengubah lead per tindakan untuk pemicu yang aktif. Usulkan nilai nol berarti pengingat pada batas jatuh tempo. Matikan delivery melalui preferensi terpisah. Validasi custom yang mencapai atau melebihi panjang interval dan tampilkan error dengan batas yang berlaku, tanpa mengganti nilai input secara diam-diam. Pilihan kembali ke default menghapus override lead setelah pengguna mengonfirmasi. |
| Bukti parsial | Jika satu pemicu belum dapat dihitung, evaluasi yang bisa dibuktikan. Sebutkan dasar pengingat yang tersedia dan tampilkan bahwa status jadwal masih parsial bila berlaku. Jika keduanya belum dapat dievaluasi, gunakan “Perlu data” pada antarmuka. |
| Perubahan sesudah servis | Lead dihitung kembali dari jadwal efektif berikutnya. Menyimpan servis, mengubah lead atau membuka aplikasi tidak perlu menggandakan pengiriman satu siklus. Evaluasi kembali item pending sesuai izin dan snooze. |

| Interval fixture | Lead default hasil usulan |
|---|---|
| 2.000 km dan 2 bulan, acuan 10.300 km pada 12 November 2026 | Target tetap **12.300 km atau 12 Januari 2027**. Pemberitahuan mulai layak pada **12.000 km atau 5 Januari 2027**. |
| 500 km atau 10 hari | Default menjadi **100 km atau 2 hari**. |
| Tanggal saja dengan interval 4 hari | Pembulatan 20% ke bawah memberi nol hari, sehingga pengingat mulai layak saat jatuh tempo. |

**Trade-off.** Batas 20% mengurangi item yang langsung layak setelah sebuah tindakan selesai. Tampilkan lead efektif di Pengaturan dan uji fixture interval pendek serta panjang. Threshold 10%/30% pada worker lama adalah klasifikasi legacy. Adaptasikan delivery kendaraan yang sudah berpindah agar threshold lama dan lead baru tidak mengirim paralel pada siklus yang sama. [SC-05-02, SC-07-01 dan SC-07-02](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Threshold worker legacy](../../src/lib/jobs-policy.ts)

## 2. Kebijakan reset per komponen saat rilis

**E-11e** — Default produksi menggunakan **reset acuan tindakan yang benar-benar selesai**. Sebuah tindakan harus tersedia untuk konfigurasi kendaraan dan memang memiliki jadwal. Inspeksi yang selesai dapat memperbarui jadwal inspeksi jika jadwal itu ada. Temuan “perlu ganti” belum berarti pekerjaan ganti selesai. Perubahan lintas tindakan memerlukan aturan terverifikasi untuk komponen dan konfigurasi yang cocok. Tabel ini memetakan kelompok preset legacy ke kebijakan aplikasi. Interval, pekerjaan yang perlu dilakukan dan frekuensi pabrikan memerlukan verifikasi tersendiri. [17 preset legacy](../../prisma/presets.json) · [Template provenance katalog](../handoff/Motiva-Catalog-Provenance-Template.csv) · [DEV-QA-11](../handoff/Motiva-Development-Backlog-V1.csv)

| Kelompok komponen | Reset ketika pekerjaan dicatat | Efek lintas tindakan pada rilis awal |
|---|---|---|
| Oli mesin dan busi | Ganti yang selesai memperbarui jadwal Ganti komponen tersebut. Periksa memperbarui jadwal Periksa jika dikonfigurasi. | Jadwal tindakan lain tetap tanpa aturan yang tervalidasi. |
| Filter udara | Bersihkan yang selesai memperbarui jadwal Bersihkan. Ganti memperbarui jadwal Ganti. | Ganti → Bersihkan adalah contoh **opsional dalam fixture**, diaktifkan per entri hanya setelah sumber dan cakupan aturan diverifikasi. Dalam fixture Bersihkan, jadwal Ganti tetap. |
| Kampas depan, kampas belakang, minyak rem, ban depan dan ban belakang | Tindakan selesai memperbarui jadwalnya pada item yang dipilih. | Komponen depan dan belakang punya identitas sendiri. Jika dua komponen dikerjakan, catat dua item dalam satu kunjungan tanpa menggandakan biaya. |
| Rantai & gir, V-belt CVT, sabuk penggerak listrik | Catat tindakan pada komponen dan konfigurasi yang benar. Periksa, Bersihkan, Setel atau Ganti hanya tersedia jika ditetapkan untuk entri itu. | Satu tindakan tidak mengubah jadwal tindakan lain secara otomatis. Gunakan aturan eksplisit untuk konfigurasi yang dibuktikan. |
| Cairan radiator, filter bensin, aki, baterai traksi, motor penggerak, kipas pendingin | Terapkan pola tindakan selesai yang sama sesuai katalog. | Baik pemeriksaan maupun penggantian menjaga jadwal tindakan lain sampai ada aturan terverifikasi. |

Fixture frozen memberi dua hasil yang valid saat Ganti Filter pada 12.450 km. Tanpa aturan eksplisit, Bersihkan tetap **13.250 km**. Jika rule Ganti → Bersihkan berlaku, Bersihkan menjadi **16.450 km** dan review menampilkan alasan. Target Ganti pada kedua fixture adalah **24.450 km**. Dua cabang tersebut menguji mekanisme dan tidak memverifikasi konfigurasi kendaraan produksi. [Frame tanpa reset lintas tindakan](../../design/phase-6/frozen/evidence/png/233642.png) · [Frame dengan reset lintas tindakan](../../design/phase-6/frozen/evidence/png/233693.png) · [SC-05-05](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## 3. Bentuk aturan pengecualian dan bukti

- **Cakupan.** Aturan wajib punya identitas versi, komponen spesifik, tindakan asal dan tujuan, entri/konfigurasi teknis yang berlaku, sumber yang dapat diperiksa dan penanggung jawab verifikasi. Jika belum ada bukti atau komponen manual, gunakan jadwal tindakan yang sudah dikonfirmasi pengguna tanpa aturan lintas tindakan bawaan.
- **Efek.** Aturan mengubah acuan jadwal tindakan tujuan. Ia tidak mengganti interval custom, membuat catatan pekerjaan palsu, atau mereset komponen lain. Terapkan relasi satu langkah. Efek turunan tidak boleh memicu rantai reset baru. Jika pengguna melakukan tindakan tujuan secara langsung dalam kunjungan yang sama, gunakan bukti langsung dan satu pembaruan siklus untuk tindakan itu.
- **Versi dan histori.** Simpan rujukan aturan saat transaksi berlangsung. Adopsi preset baru mengikuti review eksplisit. Histori lama dihitung ulang memakai aturan yang berlaku pada peristiwa asal, kecuali koreksi yang memang disetujui mengubah dasar tersebut. Pertahankan bukti versi, alasan dan ringkasan dampak. Entri umum diberi label sesuai sumbernya.
- **Verifikasi.** Uji tepat di batas lead, kedua pemicu bersamaan, interval pendek, data parsial, custom, snooze, dan perubahan aturan ketika ada pengiriman pending. Uji juga filter dengan dan tanpa reset, grup dua komponen, aksi ganda pada satu komponen, perubahan versi preset serta penulisan melalui portal bengkel. Status QA mengikuti matrix dan hasil runtime. [ADR E-11a–c](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) · [Backlog kanonik](../handoff/Motiva-Development-Backlog-V1.csv)

## Pembahasan lanjutan

Daftar aturan lintas tindakan per model dan varian masuk pekerjaan verifikasi katalog E-08. Penamaan DTO dan detail pengulangan delivery tetap terbuka.
