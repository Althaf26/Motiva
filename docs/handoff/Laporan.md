# Motiva · Hasil Design Refinement Wave 2

29 Desember 2026 · Phase 6.9.5.4

**Keputusan QA — Tahan design freeze.** Seluruh 19 temuan P1/P2 telah diperiksa ulang. Empat belas memenuhi bukti desain yang diuji. Lima masih memerlukan bukti tambahan. Dari 70 skenario, 63 PASS dan 7 PARTIAL pada tingkat desain. Satu temuan bisa terkait beberapa skenario.

## Cara meninjau

Buka Motiva-Wave-2-V1.figcraft. Di halaman 11, jalankan Present dari frame 260391. Pilih kelompok dan lebar. Mulai ulang prototipe saat berganti skenario. Setiap cabang merupakan simulasi terpisah. Form memakai nilai contoh yang sudah diisi. Sebagian state error dan hasil alternatif diakses langsung dari indeks.

- Temuan.csv mencakup bukti lama, kriteria asli, keputusan per temuan dan rujukan skenario.
- Motiva-Wave-2-Retest-V1.csv mempertahankan seluruh 86 kasus. Enam belas hasil desain Wave 1 dibawa tanpa perubahan. Kolom Runtime tetap 83 NOT RUN dan 3 N/A.
- Manifest.csv memetakan 355 state ke lima lebar. Gunakan kolom ID untuk mencari frame. Folder png berisi sampel ekspor aplikasi dengan ID sebagai nama file. trace.json memuat teks, tujuan dan pengecekan per lebar, termasuk cabang yang tidak diekspor sebagai PNG.
- present.json mencatat 31 pemeriksaan langsung pada Present, termasuk indeks, contoh viewport dan frame acuan. legacy.json dan endlog.txt mencatat pemeriksaan tautan lama. Tokens.json dan Kontras.csv memuat mode tema dan rasio kontras pasangan terukur.
- Runtime.csv mengusulkan penanggung jawab berdasarkan peran dan target perangkat. Belum ada penugasan kepada individu.

## Hasil per temuan

| ID | Prioritas | Hasil desain | Bukti dan batas |
|---|---|---|---|
| QA-04 | P1 | PASS | Registrasi, verifikasi dan setup terpisah. Frame 180268 mengarah ke Daftar, Lupa kata sandi dan Bantuan. Frame 180706 menuju tahun. |
| QA-05 | P1 | PASS | Frame 181786 dan alur GPS menyediakan jeda, batal, tinjau dan koreksi. Jarak manual dapat hanya masuk riwayat. |
| QA-06 | P1 | PASS | Frame 175686 terhubung ke semua detail, filter prioritas, tambah komponen dan servis. Dua tindakan memakai satu biaya. |
| QA-07 | P1 | PASS | Form 150635, 150708, 142276 dan 142349 membuka tinjauan dan aksi simpan. Buka semua pengingat setelah memperbarui CBR. |
| QA-08 | P1 | PARTIAL | Dua mode di Motiva · Interface. Frame 104011 kembali ke Beranda gelap. Mode Sistem, seluruh kombinasi state dan persistensi perlu verifikasi lebih lanjut. |
| QA-09 | P1 | PASS | Dua pasang tombol 100378/100380 dan 102889/102891 masing-masing punya celah vertikal 12 px. Target berbeda, keyboard memerlukan runtime. |
| QA-10 | P1 | PASS | Nama dan pelat dapat diganti, arsip dapat dipulihkan dengan pemeriksaan odometer, penggantian kendaraan dimulai dari merek. |
| QA-11 | P1 | PARTIAL | Contoh hanya data simulasi. Fallback netral, interval perlu data. Sumber model, varian, foto dan buku servis belum disetujui untuk rilis. |
| QA-12 | P1 | PASS | Pembacaan awal, kalibrasi, pembacaan sama, kesalahan, koreksi dengan alasan dan penggantian meter memiliki state terpisah. |
| QA-13 | P1 | PASS | Jalur verifikasi Google tidak mewajibkan kata sandi. Versi email dan kombinasi tersedia pada indeks 01. |
| QA-14 | P1 | PASS | Skeleton dan refresh enam modul, error lokal, status simpan, draf, offline dan sesi berakhir. Uji gangguan aktual dan submit ganda tetap wajib. |
| QA-15 | P1 | PARTIAL | Viewport 320×568, 390×844, 568×320 dan 320×330 memiliki rentang horizontal nol. Verifikasi keyboard virtual, zoom dan reflow masih terbuka. |
| QA-16 | P1 | PARTIAL | Label status, alternatif tabel, fokus dan pedoman dialog tersedia. Perlu uji aksesibilitas manual pada produk. |
| QA-17 | P1 | PASS | Manifest memakai ID frame untuk lima lebar. Halaman 10 dan 11 memegang kontrak perubahan. Layout lama hanya referensi. |
| QA-18 | P2 | PASS | Frame 177548 dan grafik Wave 2 memakai 22–28 Desember. Sel–Sen berjumlah 248 km dan 260,4 km sesudah GPS. |
| QA-19 | P2 | PASS | 40 px visual berada di dalam area 48 px. Target aktif dipindai dari data geometri. |
| QA-20 | P2 | PARTIAL | Siluet netral digunakan pada varian 2022 dan 2025. Foto kandidat lama belum dapat dibandingkan dengan foto rilis yang tervalidasi. |
| QA-21 | P2 | PASS | Contoh 00:24:18 dan 00:32:18 tersedia pada lima lebar. Timer aktif berhenti saat dijeda. |
| QA-22 | P2 | PASS | Konteks NMAX, CBR dan R25 memakai judul, identitas, odometer, prioritas, servis dan navigasi dengan urutan sama. |

## Skenario yang masih terbuka

- SC-02-06 · Sumber foto per model dan tahun belum terverifikasi.
- SC-09-04 · Sampel tema lintas modul tersedia. Paritas seluruh state gelap belum terbukti.
- SC-09-08 · Teks panjang di 320 px telah diuji, pembesaran aktual dan jarak teks belum diuji.
- SC-09-09 · Konsistensi fallback terlihat. Pasangan foto resmi dan crop per tahun belum dapat dibandingkan.
- SC-09-06 · Interaksi keyboard, fokus setelah dialog dan Escape belum dapat dibuktikan.
- SC-09-07 · Tabel dan nama kontrol tersedia. Semantik pembaca layar serta dukungan paste memerlukan implementasi.
- SC-09-02 · Empat viewport dicek lewat Present. Keyboard perangkat hanya disimulasikan dengan memperpendek area pandang.

## Kontrak penggunaan desain

1. Gunakan pola visual Design System V2 dan halaman hi-fi masing-masing modul untuk tampilan lengkap. Halaman 10 memegang hasil transaksi dan rekonsiliasi P0. Halaman 11 menentukan transisi, isi penting dan state khusus Wave 2. Referensi 07 menjelaskan susunan layout. Wireframe, arsip, dan variasi lama tidak menentukan rute. Jika dua sumber berbeda, jangan mengganti hasil transaksi terkonfirmasi dengan data awal dari halaman lain.
2. Gunakan satu template per fungsi dengan konteks vehicle_id dan account_id. Model, pelat dan nama panggilan hanya label. Pertahankan ID saat koreksi atau restore, buat baru untuk motor pengganti. Catat peristiwa servis dan jarak sekali per transaksi. Setelah konflik baca ulang versi terbaru sebelum mencoba lagi. Simulasi meter baru memakai jarak kumulatif awal ditambah selisih meter sekarang dan meter ketika dipasang. Kebijakan ini perlu persetujuan produk.
3. Kontrak katalog memakai ID entri, merek, model, pasar ID, tahun, varian, konfigurasi, sumber spesifikasi dan versi preset. Contoh R25 2022/2025, CBR 2021, NMAX 2022 dan motor listrik adalah data uji. Foto lama belum punya bukti hak pakai atau kecocokan tahun. Sebelum rilis simpan URL pemilik, izin, tahun, varian, tanggal pemeriksaan, nama pemeriksa, serta dokumen dan halaman pedoman perawatan. Gunakan siluet dan status belum terverifikasi jika salah satu syarat belum dipenuhi. Pertahankan rasio foto, gunakan object-fit contain, jangan menyimpulkan tahun dari bentuk motor. Preset umum hanya memuat tindakan, angka simulasi bukan rekomendasi pabrikan.
4. Terang dan Gelap memakai mode Light/Dark pada Motiva · Interface. Sistem mengikuti preferensi perangkat. Simpan pilihan dan pulihkan saat reload. Mode perekaman mengikuti aplikasi kecuali pengguna memilih override sementara. Uji semua keadaan termasuk peta, overlay, error dan status offline. Pada pasangan terukur, rasio minimum teks 5,513 dan kontrol 3,822. Pengukuran didasarkan pada warna solid dan latar terkait, tanpa sertifikasi WCAG.
5. Pertahankan area klik 44 × 44 px atau lebih. Compact 40 adalah tampilan dalam area 48. Desktop memakai navigasi samping dan mobile memakai navigasi bawah. Form panjang dapat digulir vertikal. Pastikan inset bawah, keyboard dan area aman tidak menutup fokus. Periksa 320×568, 390×844, 568×320 dan simulasi area 320×330 pada frame 262561, 262598, 262635 dan 262672.
6. Gunakan label input persisten, hubungkan error melalui aria-describedby dan aria-invalid, fokuskan kesalahan pertama. Izinkan paste serta pengelola kata sandi. Tombol mata memakai nama Tampilkan atau Sembunyikan kata sandi dan aria-pressed. Beri nama tombol ikon, aria-current pada navigasi, label checkbox dan status aktif. Pada dialog gunakan judul yang dirujuk, modal, fokus awal Batal, Tab berputar di dialog, Escape membatalkan dan mengembalikan fokus ke pemicu. Hindari fokus di balik dialog. Gunakan status live sopan untuk simpan, alert untuk kegagalan mendesak dan aria-busy saat memuat. Jangan umumkan tiap detik GPS. Sediakan ringkasan grafik dan tabel dengan header tanggal dan kilometer. Fokus keyboard harus tampak di kedua tema.
7. Draf GPS bersifat lokal per akun dan motor, tanpa kirim otomatis. Bersihkan titik sementara setelah konfirmasi atau pembatalan sesuai kebijakan retensi yang masih harus ditentukan. Jejak permanen perlu persetujuan. Uji provider motor secara terpisah. Bila mode motor tidak tersedia jangan mengganti ke mobil tanpa persetujuan.

## Metode dan batas pengujian

Pemeriksaan dilakukan pada file FigCraft tersimpan, dengan 70 skenario × 5 lebar desain. Terdapat 19.615 pemeriksaan termasuk pemeriksaan berulang atas nilai, jalur, indeks, ukuran dan state. Pemeriksaan geometri terhadap frame skenario dan indeks tidak menemukan irisan antarteks atau antartarget aktif, maupun target aktif di bawah 44 px. Empat frame uji gulir terpisah sengaja memiliki konten di bawah lipatan. Present mencatat rentang gulir horizontal nol dan rentang vertikal 117, 0, 365 dan 355 px secara berurutan. Sampel render diperiksa visual. Tautan diuji dari metadata interaksi tersimpan, tanpa klaim semua tombol diklik atau digunakan pada perangkat nyata. Perbandingan dengan Wave 1 tidak menemukan perubahan pada teks, posisi, ukuran atau tautan di halaman P0.

Belum ada uji autentikasi sungguhan, izin OS, sensor GPS, penyedia peta, persistensi, pengiriman notifikasi, transaksi backend, keyboard fisik, pembaca layar, zoom browser ataupun sesi pengguna. Hasil PASS berlaku untuk representasi desain pada jalur yang diuji. Selesaikan daftar PARTIAL dan tetapkan pemilik uji sebelum persetujuan akhir.
