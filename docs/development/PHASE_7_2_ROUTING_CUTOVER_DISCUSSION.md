# ADR E-03a–c · URL rider, tautan lama dan transisi portal

29 Desember 2026 · Phase 7.2 · APPROVED oleh Altop

Altop menyetujui URL final rider, pemetaan hash lama termasuk `/legacy` sementara, dan pembaruan service worker sebelum cutover. Ketiganya mengikuti keputusan coexistence satu origin dengan API serta sesi v1. [Decision log](DECISION_LOG.md) · [ADR coexistence, rendering dan sesi](ADR-E-02c-e-COEXISTENCE-RENDERING-SESSION.md)

## 1. URL final · E-03a

Gunakan URL berbahasa Indonesia dari Route Map. Tempatkan halaman di bawah prefix sementara selama coexistence. Setelah cutover, hilangkan prefix dan gunakan susunan yang sama. Pertahankan `/workshop` sebagai pintu masuk mitra dan `/api/v1/*` sebagai jalur API bersama. [Route Map dan rujukan frame](../handoff/Motiva-Route-Map-V1.csv)

| Area | URL setelah cutover |
|---|---|
| Beranda | `/` |
| Autentikasi | `/masuk`, `/daftar`, `/verifikasi`, `/lupa-password`, `/reset-password` |
| Onboarding | `/onboarding` |
| Perawatan | `/perawatan`, `/perawatan/[componentId]`, `/perawatan/riwayat`, `/perawatan/catat` |
| Garasi | `/garasi`, `/garasi/tambah`, `/garasi/[vehicleId]`, `/garasi/[vehicleId]/odometer` |
| Perjalanan | `/perjalanan`, `/perjalanan/rute`, `/perjalanan/gps`, `/perjalanan/[tripId]` |
| Pengingat | `/pengingat`, `/pengingat/pengaturan` |
| Profil dan Pengaturan | `/profil`, `/pengaturan` |
| Portal mitra | `/workshop` |
| Kompatibilitas rider | `/legacy` sementara untuk fungsi rider lama yang diperlukan, termasuk direktori dan scan/consent QR. Tetapkan masa pakai dari hasil audit penggunaan dan paritas. |

**Konteks kendaraan.** Untuk deep link yang memerlukan dua ID, sertakan kendaraan secara eksplisit. Contoh `/perawatan/[componentId]?kendaraan=[vehicleId]`. Query ini menentukan konteks tampilan. Backend tetap memeriksa kepemilikan kedua resource. Parameter yang hilang pada tautan lama ditangani dengan daftar Perawatan dan pilihan motor yang sah atau resolusi server yang terotorisasi bila kontrak mendukungnya. Untuk mutasi, pakai ID kendaraan dan revisi yang sudah ditinjau dalam draft. Nama kendaraan, pelat, koordinat, token sesi dan data form pribadi berada di luar parameter navigasi umum.

**Alternatif yang dibahas** adalah URL bersarang, misalnya `/garasi/[vehicleId]/perawatan/[componentId]`. Scope kendaraan lebih eksplisit, dengan biaya perubahan terhadap peta rute yang sudah dirancang. Keputusan memakai URL modul dan konteks kendaraan eksplisit ketika tautan menunjuk satu motor. [Kontrak teknis](TECHNICAL_CONSTRAINTS.md)

## 2. Pemetaan tautan legacy · E-03b

Terapkan pemetaan pada browser setelah cutover. Permintaan HTTP tidak membawa fragment setelah `#`, sehingga konfigurasi redirect server saja tidak dapat mengenali halaman legacy yang dimaksud. Untuk hash yang dikenal pada root, gunakan penggantian entri riwayat sekali agar tombol Kembali tidak berputar pada tautan yang sudah dipetakan. Batasi sasaran pada daftar internal yang dikenal. Uji akses langsung, URL dengan query, reload, back/forward dan perpindahan dari notifikasi. [Router legacy](../../client/home.js) · [MDN URI fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment)

| Tautan lama pada root | Sasaran setelah cutover | Alasan |
|---|---|---|
| `/#home` | `/` | Beranda rider. |
| `/#garage` | `/garasi` | Garasi semua kendaraan. |
| `/#parts` | `/perawatan` | Daftar tindakan dan komponen. |
| `/#service` | `/perawatan/riwayat` | Layar lama memuat daftar servis dan akses mencatat servis. Verifikasi kedua fungsi masih dapat dijangkau. |
| `/#trips` | `/perjalanan` | Perjalanan dan histori. |
| `/#shops` | `/legacy#shops` selama fungsi direktori dipertahankan | Direktori rider berbeda dari portal mitra. QR rider tetap dapat diakses melalui HTML legacy, lewat entri yang disepakati. |
| `/#portal` | `/workshop` | Portal dan pemeriksaan role mitra. |
| `/#reminder/[vehicleId]/[componentId]` | `/perawatan/[componentId]?kendaraan=[vehicleId]` | Tampilkan komponen yang dirujuk notifikasi setelah sesi dan akses diperiksa. |
| Fragment tidak dikenal | Gunakan perilaku Beranda untuk hash legacy yang invalid | Pertahankan anchor halaman yang valid. Pastikan parser hanya menangani pola milik Motiva. |

**Tautan pengingat.** Jika pengguna belum masuk, lanjutkan sasaran internal yang tervalidasi setelah login. Jika kendaraan atau komponen tidak tersedia, arsip, atau aksesnya tidak sah, tampilkan pesan umum dan arahkan ke `/pengingat`. Mengikuti tautan membuka konteks sasaran tanpa mengubah motor utama secara persisten. Perubahan motor utama tetap merupakan aksi eksplisit. Payload producer sementara tetap memakai format lama supaya notifikasi tetap dipahami worker dan klien lama selama transisi. Evaluasi perubahan payload setelah kompatibilitas kedua arah teruji. [Pemrosesan pengingat legacy](../../client/home.js) · [Pengirim Web Push](../../src/lib/jobs-outbox.ts)

`/workshop` langsung dan bookmark seperti `/workshop#portal` tetap ditangani aplikasi legacy; pemetaan root tidak mencegatnya. QR lama memuat kode sesi yang dipindai atau ditempel. Pertahankan alur consent, pencabutan dan penyelesaian dengan API v1. Verifikasi juga akses Pro yang masih digunakan sebelum menentukan cakupan pintu masuk sementara `/legacy`. [Alur bengkel](../../client/shop.js) · [Dokumentasi QR dan portal](../workshop.md)

## 3. Transisi service worker untuk /workshop · E-03c

**Masalah aktual.** Worker yang terpasang dari `/sw.js` memasukkan respons sukses untuk `/` dan `/workshop` ke kunci yang sama, yaitu `/motiva.html`. Jika browser yang masih memakai worker lama membuka rider baru di `/`, HTML rider dapat mengisi slot yang dipakai sebagai fallback portal. Cache Storage mengikuti logika worker. Menyetel header HTTP cache saja tidak mengubah logika tersebut. [Worker saat ini](../../public/sw.js) · [MDN Cache](https://developer.mozilla.org/en-US/docs/Web/API/Cache)

| Tahap | Usulan dan kriteria verifikasi |
|---|---|
| **1. Rilis worker kompatibel lebih dahulu** | Perbarui registrasi yang sama di `/sw.js` saat root masih legacy. Batasi cache pada aset publik yang diizinkan. Gunakan network-only untuk dokumen rider dan respons API/auth. Usulkan `/workshop` melalui jaringan dengan fallback offline yang eksplisit. Bila fallback shell portal dibutuhkan, cache hanya shell anonim legacy pada kunci terpisah. Pertahankan klik notifikasi lama serta identitas manifest PWA yang sekarang `/`. |
| **2. Uji perpindahan dengan klien lama yang masih aktif** | Uji worker lama aktif, worker baru waiting dan aktif, tab lama, reload, offline dan ikon PWA terpasang. Worker baru harus kompatibel dengan dokumen portal yang sudah terbuka. Perubahan controller tidak memaksa reload form, scanner atau transaksi yang sedang berlangsung. Perbarui atau bersihkan cache lama milik Motiva setelah aman bagi alur tersebut. |
| **3. Rehearsal klien yang baru kembali setelah lama offline** | Uji browser yang melewatkan rilis worker perantara. Siapkan peralihan sementara melalui redirect jaringan satu origin dari `/` ke entry rider terpisah jika worker lama masih dapat memasukkan dokumen rider ke cache portal. Kondisi cache lama mengecualikan respons redirect, tetapi navigasi, fragment, notifikasi dan fallback offline harus dibuktikan melalui uji browser sebelum opsi itu dipakai. |
| **4. Alihkan root dan pertahankan rollback** | Alihkan root setelah portal, QR kedua sisi dan klik push lolos rehearsal. Rollback memulihkan entry rider dengan worker kompatibel tetap tersedia. Uji login mitra, pending QR dan arah tautan push setelah rollback. Pertahankan hasil transaksi yang sudah terkonfirmasi sesuai kontrak data. |

Pertahankan registrasi root yang sama agar migrasi push dan PWA dapat diuji sebagai pembaruan. Registrasi baru khusus portal menambah hubungan antarscope dan kebutuhan memindahkan perilaku push. Bukti utama adalah klik push sebelum dan sesudah pembaruan, hanya satu alur notifikasi per event, serta dokumen portal dan rider tidak tertukar. Status langganan push harus diuji, termasuk logout dan login kembali. [MDN registrasi service worker](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register) · [MDN lifecycle aktivasi](https://developer.mozilla.org/en-US/docs/Web/API/Clients/claim) · [MDN identitas PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/id)

## Detail operasional yang masih terbuka

Tetapkan masa pakai `/legacy`, pilihan fallback portal offline, dan kebutuhan redirect sementara dari hasil rehearsal. Redirect sementara merupakan opsi jika uji worker lama memerlukannya.

Gunakan SC-03-01, SC-07-05, SC-08-04, SC-08-07, SC-09-01 dan SC-10-05 sebagai rujukan acceptance terkait, dengan skenario tambahan untuk perpindahan versi dan regresi bengkel. [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
