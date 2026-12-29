# Motiva · Phase 7.2 Architecture & Technology Selection

29 Desember 2026 · Bahan diskusi untuk Altop

**E-02a hingga E-02e disetujui.** Modernisasi rider dilakukan bertahap dengan controlled cutover di tahap akhir, memakai Next.js App Router, React, dan TypeScript dalam proyek yang sama. Preview satu origin, rendering awal dan strategi sesi selama coexistence telah dipilih. [Decision log](DECISION_LOG.md) · [ADR stack](ADR-E-02b-FRONTEND-STACK.md) · [ADR coexistence, rendering dan sesi](ADR-E-02c-e-COEXISTENCE-RENDERING-SESSION.md)

## 1. Stack · disetujui

| Pilihan | Keuntungan untuk Motiva | Biaya dan trade-off |
|---|---|---|
| Next.js App Router, React dan TypeScript dalam proyek yang sama | Paket dan build sudah ada. Layout dan rute rider dapat berkembang berdampingan dengan Route Handler, portal lama, dan deploy yang sama. React cocok untuk state interaktif seperti review, dialog dan recorder. | Perlu memahami batas server/klien, hydration dan prioritas rute. Regresi build tetap perlu diuji karena aplikasi memiliki dua antarmuka sementara. |
| Antarmuka TypeScript modular yang dirender di browser, Next.js melayani API | Model sesi di browser cocok dengan API Bearer saat ini. Penggunaan React dapat dihindari bila workflow tim lebih cocok dengan DOM langsung. | Tim perlu memilih atau merawat mekanisme routing, layout, update UI, fokus dan pemuatan kode. Beban itu bertambah pada state GPS, mutasi dan formulir lintas halaman. |

Altop memilih opsi pertama. Bandingkan ukuran JavaScript, waktu sampai konten akun terlihat dan biaya navigasi pada fungsi yang sama di lingkungan uji. [Package manifest](../../package.json) · [Build dan rewrite](../../next.config.mjs)

## 2. Routing, rendering dan sesi · arah disetujui

Keputusan E-02c–e mencakup strategi coexistence, shell dan pemulihan sesi di klien serta sesi v1 bersama. Mekanisme dan contoh URL berikut merupakan bahan pembahasan detail.

### 2.1 Routing dan coexistence

| Fase | Rider baru | Rider lama | Bengkel dan API |
|---|---|---|---|
| Coexistence di lingkungan uji | Prefix sementara `/rider-preview` pada origin yang sama. Contoh halaman Garasi di `/rider-preview/garasi`. | `/` dan tautan hash lama memakai HTML legacy. | `/workshop` menyajikan portal lama. `/api/v1/*` melayani kedua antarmuka. |
| Setelah pengalihan | `/` menjadi Beranda baru, dengan `/garasi`, `/perawatan`, `/perjalanan`, dan rute lain dari Route Map sebagai kandidat final. | Tautan lama dipetakan ke tujuan yang relevan. Tentukan akses sementara ke fungsi legacy yang masih diperlukan. | `/workshop` tetap memiliki pintu masuk sendiri. Alur QR di kedua sisi dan akses Pro yang masih dipakai tetap tercakup dalam regresi. |
| Jika perlu rollback | Kembalikan pintu masuk rider dari build dan konfigurasi yang telah direhearsal. | Root lama tersedia kembali sesuai hasil uji kompatibilitas pembaca, penulis dan cache. | Uji login mitra, QR, servis terverifikasi dan pembacaan data setelah rollback. |

Gunakan prefix satu origin untuk menguji tab rider dan portal dengan cookie dan worker yang sama. Alternatifnya adalah deployment preview terpisah dengan URL final. Itu berguna untuk rehearsal URL, tetapi perlu pasangan tab satu origin agar perilakunya mewakili coexistence. Prefix memerlukan pemeriksaan link dan navigasi saat dipindahkan. Susun URL dari satu pemetaan rute agar prefix bisa dilepas dengan perubahan terpusat. Route group seperti `(rider)` mengelompokkan layout. Prefix sementara perlu segmen URL yang nyata. [Next.js Route Groups](https://nextjs.org/docs/app/api-reference/file-conventions/route-groups) · [Route Map usulan](../handoff/Motiva-Route-Map-V1.csv)

**Kontrol peralihan.** `rewrites()` sekarang mengembalikan array. Next.js dapat melayani halaman root statis sebelum rewrite legacy. Tahan route root rider baru di bawah prefix sampai pengalihan disengaja. Uji reload, back/forward dan tautan lama seperti `/#reminder/…`. Browser perlu membaca fragment tersebut, menyelesaikan autentikasi, lalu membuka sasaran setelah pemeriksaan akses. Kontrak tujuan dan fallback untuk tautan kedaluwarsa perlu dipilih bersama rute final. [Konfigurasi Motiva](../../next.config.mjs) · [Next.js Rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites) · [Payload push legacy](../../src/lib/jobs-outbox.ts)

**Portal dan cache.** Mempertahankan URL `/workshop` menjaga pintu masuk mitra. Uji juga pintu masuk rider ke direktori, scan/consent QR, pencabutan, dan penyelesaian servis. Worker legacy didaftarkan dari `/sw.js` dengan scope default root dan menyimpan respons `/` serta `/workshop` di satu kunci. Prefix hanya memisahkan alamat. Usulkan satu migrasi worker yang menghapus penggabungan cache dokumen kedua UI, menjaga klik push lama dan diuji dengan registrasi lama yang masih aktif. [Alur bengkel legacy](../../client/shop.js) · [Service worker Motiva](../../public/sw.js) · [MDN scope service worker](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register#scope)

### 2.2 Rendering awal

**Usulan** — Render layout, aset publik dan content skeleton dengan App Router. Setelah hydration, klien memulihkan sesi, kemudian mengambil data akun lewat API. Ini sesuai dengan cookie refresh yang cakupannya `/api/v1/auth` dan access token legacy di memori. Biayanya adalah request pemulihan sesi sebelum konten privat tersedia. Ukur waktu hingga data rider tampil. SSR personal bisa dipertimbangkan jika pengukuran menunjukkan manfaat yang sepadan dengan perubahan kontrak sesi, cache dan logout. [Implementasi sesi](../../src/lib/auth.ts) · [MDN Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#pathpath-value)

Gunakan Client Components untuk interaksi dan API browser seperti GPS atau peta. Bedakan status memulihkan sesi, sesi sah, sesi tidak sah, gangguan jaringan dan akun sah tanpa motor. Deep link dapat dilanjutkan setelah login hanya untuk tujuan internal yang dikenal dan diperiksa aksesnya. Backend tetap memeriksa sesi, role dan kepemilikan pada tiap operasi. [Next.js Server dan Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) · [Wrapper API](../../src/lib/api.ts)

### 2.3 Sesi selama dua antarmuka berjalan

| Aspek | Usulan |
|---|---|
| Kontrak awal | Gunakan refresh dan logout v1, cookie HttpOnly yang ada dan Bearer di memori. Pendaftaran, recovery, linking dan migrasi identitas rider dibahas pada kontrak auth. |
| Strategi akun | Rider dan portal membaca cookie refresh browser yang sama. Perlakukan sebagai satu identitas aktif per profil browser. Untuk menguji rider dan mitra berbeda secara bersamaan, gunakan dua konteks browser dengan sesi terisolasi. |
| Rotasi | Satukan refresh simultan dalam satu tab. Gunakan nama Web Lock yang sama dengan klien lama, `motiva-refresh`, pada origin yang sama jika tersedia. Backend hanya menerima satu rotasi atas nilai cookie yang sama. Tentukan penanganan tab yang kalah race agar kegagalan sementara tidak otomatis mengeluarkan akun yang masih sah. |
| Logout dan pergantian akun | Saat terdeteksi, hentikan GPS dan request terkait, buang data milik akun lama dari tampilan, dan verifikasi ulang sesi saat tab kembali aktif. Uji apakah tab lama mengetahui perubahan akun segera atau setelah request berikutnya. Rancang sinyal lintas tab jika diperlukan, berisi perubahan status sesi tanpa kredensial. |
| Sesi habis di tengah form | Pertahankan input yang aman untuk akun dan motor yang sama sesuai kebijakan draft. Setelah login, minta pengguna meninjau kembali. Untuk operasi yang telah dikirim lalu kehilangan respons, cek status sebelum retry. |

Hindari menyimpulkan bahwa cookie bersama otomatis menyinkronkan state React dan DOM legacy. Access token di memori tiap tab serta langganan push saat logout perlu diuji terpisah. Verifikasi sesi sah lintas dua UI, role salah, dua tab refresh bersamaan, pergantian akun, offline saat pemulihan, dan sesi berakhir di tengah form. Kaitkan dengan SC-01-06, SC-08-01, SC-08-04 dan SC-08-07. [Refresh klien legacy](../../client/model.js) · [Rotasi server](../../src/lib/auth.ts) · [Logout legacy](../../client/auth.js) · [MDN Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) · [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

**E-03a–c disetujui.** URL final, pemetaan hash lama termasuk `/legacy` sementara, dan pembaruan worker sebelum cutover tercatat di [ADR URL dan transisi portal](PHASE_7_2_ROUTING_CUTOVER_DISCUSSION.md). Detail fallback serta penghentian akses legacy mengikuti hasil rehearsal.

## 3. Data, state, form dan DS V2 · disetujui

Keputusan E-02f–i mencakup Context shell dan reducer per fitur, TanStack Query untuk cache baca di memori, form native dengan Zod pada server, serta CSS custom properties dan CSS Modules. Bagian ini mencatat alasan pilihan dan detail yang perlu dibuktikan. [ADR state, cache, form dan DS V2](ADR-E-02f-i-STATE-CACHE-FORM-DS-V2.md)

### 3.1 State dan sumber data

| Letak | Yang disimpan | Contoh batas |
|---|---|---|
| Context pada shell rider | Status sesi, identitas akun secara minimal, dan pilihan motor aktif untuk tampilan default | Motor utama persisten berasal dari server. Cakupan semua motor dan target tautan tidak menulis pengaturan motor utama. |
| URL | Konteks kendaraan atau filter yang perlu dipulihkan dari tautan dan tombol Kembali | Detail pengingat motor lain dapat dibuka tanpa memindahkan draft servis ke motor itu. |
| Cache data server | Snapshot terkonfirmasi dari API, versi yang tersedia dan metadata waktu perolehan | Beranda, Perawatan dan Pengingat membaca aturan due/odo dari API. Data tersebut tidak diduplikasi sebagai state Context. |
| State fitur | Input, modal, tahap wizard, draft, operasi pending dan perekaman GPS | Gunakan state lokal untuk interaksi sederhana dan reducer untuk alur dengan transisi yang saling terkait. Recorder tetap pada batas fitur yang sesuai selama capture. Pembaruan posisi tidak dipublikasikan melalui Context shell. |

Gunakan Context React yang kecil dan reducer pada fitur. Satu store global mempermudah akses dari mana saja, dengan biaya kepemilikan state lebih kabur dan pembaruan yang lebih luas. Form review mengikat akun, kendaraan dan revisi sejak dibuka. Perubahan data di tab lain meminta review ulang dan mempertahankan input yang aman. [React Context](https://react.dev/learn/passing-data-deeply-with-context) · [Kontrak teknis](TECHNICAL_CONSTRAINTS.md)

### 3.2 Cache dan sinkronisasi

Gunakan TanStack Query untuk **pembacaan data API yang dipakai lintas halaman**. Gunakan adapter TypeScript yang memiliki kontrak DTO, error, sesi dan transport. Alternatif fetch dengan cache buatan sendiri menghemat satu dependensi dan cukup untuk satu layar sederhana. TanStack Query membantu menangani invalidasi lintas modul, pergantian motor, respons terlambat dan fetch bersamaan, dengan biaya belajar, dependensi dan konfigurasi default. Dasbor lama sudah memuat ringkasan sebelum histori dan menjaga beberapa respons dari pergantian motor. Pertahankan perilaku itu pada adapter baru. [Query Keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys) · [Query Cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation) · [Adapter legacy](../../client/model.js)

- **Batas cache.** Simpan di memori dengan scope sesi akun, kendaraan, jenis resource, filter dan halaman jika relevan. Gunakan identitas cache eksplisit untuk cakupan semua motor. Pulihkan sesi sebelum mengakses cache privat dan periksa perubahan akun saat tab kembali aktif. Saat sesi berakhir atau identitas berubah, hentikan tampilan privat, batalkan baca yang masih jalan, kosongkan cache dan lepaskan perangkat terkait. Teruskan `AbortSignal` pada permintaan baca. Gunakan snapshot lama hanya untuk akun dan kendaraan yang sama.
- **Freshness dan offline.** Tampilkan snapshot lama hanya untuk scope yang sama dan masih aman. Tandai stale beserta waktu terakhir dikonfirmasi. Gunakan skeleton untuk load pertama, refresh di area terkait, dan retry baca lokal. Setelah reload offline, cache memori sudah kosong sehingga UX menampilkan data belum tersedia. Jika dibutuhkan snapshot yang bertahan setelah reload, putuskan field yang diizinkan, retensi dan pembersihannya melalui keputusan data tersendiri. Service worker yang disepakati menyimpan aset publik. [SC-08-01–04](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [TanStack Query Important Defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)
- **Setelah simpan.** Invalidasi hanya pembacaan yang berubah. Catat Servis menginvalidasi riwayat, Beranda, tindakan dan pengingat motor sasaran, serta ringkasan lintas motor yang memuatnya. Baca ulang nilai otoritatif setelah ACK. Bila ACK sudah sah tetapi read-back gagal, bedakan status tersimpan dari snapshot yang belum berhasil diperbarui. Untuk timeout sebelum ACK, periksa status operasi sebelum menawarkan retry dengan ID yang sama.
- **Pengiriman transaksi.** Jalankan melalui adapter transaksi dengan submit eksplisit dan guard satu permintaan aktif. Pemulihan koneksi boleh menyegarkan query baca. Draft yang belum dikirim tetap draft. Hindari antrean submit otomatis atau konfigurasi yang melanjutkan mutasi paused setelah reconnect. TanStack Query mendukung keadaan paused pada mode jaringan default, sehingga kebijakan operasi perlu diuji terpisah dari kebijakan refetch. [TanStack Query Network Mode](https://tanstack.com/query/latest/docs/framework/react/guides/network-mode) · [SC-06-13, SC-08-06, SC-08-08](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

### 3.3 Form, validasi dan penanganan error

Mulai dengan form HTML dan `FormData` untuk login, edit profil sederhana dan input odo. Gunakan reducer pada wizard Garasi dan review transaksi untuk menangani ketergantungan langkah, batal, konflik, dan konfirmasi. Evaluasi React Hook Form khusus untuk form kompleks seperti Catat Servis multi-tindakan jika baris tambah/hapus, error per field dan fokus setelah perubahan menjadi sulit dirawat. [React Hook Form field arrays](https://react-hook-form.com/docs/usefieldarray)

- Pertahankan Zod pada batas server. Bawa `error.details.fields` dari API ke field yang berlabel, dengan pesan inline yang terhubung secara aksesibel. Gunakan ringkasan atau alert untuk kegagalan form menyeluruh. Fokuskan error relevan pertama, pertahankan input aman, dan uji keyboard serta pembaca layar. [Validasi API Motiva](../../src/lib/api.ts)
- Definisikan konversi input lokal untuk koma desimal, nilai kosong, rupiah dan tanggal kalender di adapter. Nilai kosong yang berarti belum diketahui tetap eksplisit. Aturan koreksi odo, reset dan due berasal dari backend.
- Simpan ID akun, kendaraan dan revisi pada saat review. Refresh data di latar belakang dapat menandai snapshot berubah, lalu arahkan pengguna meninjau kembali. Jangan ganti isi draft secara diam-diam. Pisahkan draft yang belum dikirim, pending dari permintaan yang sudah dicoba, perubahan terkonfirmasi dan konflik. Kebijakan retensi draft, lokasi GPS dan recovery lintas reload masih perlu keputusan. [SC-05-06, SC-08-05–08, SC-09-06](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

### 3.4 Styling DS V2

Gunakan CSS custom properties untuk token semantik Light/Dark dari ekspor frozen, dan CSS Modules untuk style komponen. Batasi token, reset dan aturan layout pada app shell rider. Dialog atau sheet yang dipasang di luar subtree komponen harus tetap mendapat konteks tema yang sama. Tailwind dengan token DS V2 juga memungkinkan, dengan tambahan pilihan toolchain dan konvensi class. CSS Modules sudah didukung Next.js dan cocok dengan kebutuhan style lokal. [Next.js CSS](https://nextjs.org/docs/app/getting-started/css#css-modules) · [Token DS V2](../handoff/Tokens.json)

- Jalankan mode Sistem dari preferensi OS. Tetapkan satu tema efektif pada root rider dan sinkronkan overlay serta peta. Putuskan penyimpanan pilihan Terang/Gelap/Sistem dan override rekaman secara terpisah di E-07. Uji perubahan OS saat aplikasi terbuka, reload, perpindahan route, dan kilatan tema sebelum hidrasi.
- Gunakan Switchback V2, DM Sans Regular/Bold, dan Barlow Semi Condensed Bold untuk style angka display sesuai metadata. E-09 masih mencakup aset, lisensi dan metrik font di browser. Gunakan warna grafik satu tone, status dengan teks atau isyarat nonwarna, dan alternatif tabel. [Aset resmi](../../brand/motiva-v2/) · [Metadata tipografi](../../design/phase-6/frozen/Typography.json)
- Susun primitif Button, IconButton, Field, Dialog/Sheet, Skeleton, dan feedback sebelum komponen domain. Ikuti acuan layout halaman 07 dan hi-fi. Uji target sentuh 44×44 CSS px, focus restore, zoom/reflow, kontras dan reduced motion. DEV-QA-08, DEV-QA-15 dan DEV-QA-16 memerlukan bukti browser sesuai matriks. [Design References](DESIGN_REFERENCES.md) · [Backlog kanonik](../handoff/Motiva-Development-Backlog-V1.csv)

Versi TanStack Query, kebijakan persistensi tema dan retensi draft dibahas sesuai fase masing-masing.

## 4. API, transaksi dan kompatibilitas data · prinsip disetujui

E-03d–f menetapkan kompatibilitas API v1, protokol transaksi berisiko dan evolusi data aditif. E-04a–g menetapkan rekonsiliasi dan kebijakan odometer. E-11a–e menetapkan jadwal per tindakan, aturan akhir bulan, satu item Pengingat per siklus, lead time default dan reset lintas tindakan yang terverifikasi. [ADR kontrak API](PHASE_7_2_API_COMPATIBILITY_DISCUSSION.md) · [ADR Trip dan Odometer](PHASE_7_2_TRIP_ODOMETER_CONTRACT.md) · [ADR Perawatan dan Pengingat](PHASE_7_2_MAINTENANCE_REMINDER_CONTRACT.md) · [ADR kebijakan E-11](PHASE_7_2_LEAD_TIME_RESET_POLICY.md)

- Pertahankan kontrak v1 yang digunakan oleh kedua antarmuka. Gunakan perluasan aditif jika arti payload dan hasil lama tetap berlaku. Untuk perubahan makna, seperti peralihan dari trip yang selalu menambah odo ke trip yang dapat menjadi histori saja, bahas kontrak operasi baru. Evaluasi versi API yang lebih luas jika beberapa modul benar-benar membutuhkan perubahan inkompatibel bersama.
- Backend menghitung rekonsiliasi odometer, jadwal per tindakan, reset bersyarat dan efek ke reminder. Ketika rider meninjau transaksi, tampilkan kendaraan target, revisi dan efek yang dihitung server. Kirim ID operasi konsisten ketika submit. Timeout masuk status belum pasti. Periksa status dan lakukan deduplikasi sebelum retry. Konflik memerlukan review ulang. Setelah konfirmasi server, baca ulang sumber terkait.
- Evolusi data secara aditif mempertahankan ID dan histori. Jalankan perbandingan pembacaan lama dan baru pada fixture. Untuk setiap mutasi, gunakan satu jalur tulis otoritatif yang dipahami UI rider, QR bengkel dan worker. Tinjau bentuk respons serta izin pembaca lama sebelum mengaktifkan kemampuan baru.
- Prioritaskan `SC-04-07`, `SC-06-13`, `SC-08-06`, `SC-08-08` dan `SC-10-01` untuk pembahasan kontrak. Kasus tersebut mengikat keputusan backend pada hasil lintas halaman. [API v1](../api.md) · [Handoff Test Matrix](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

**Persetujuan berikutnya** — Pilih batas kompatibilitas v1 dan pemilik kontrak. Putuskan aturan meter, koreksi, konfigurasi aksi serta status arsip sebelum modul terkait menerima penulisan.

## 5. Baseline, verifikasi dan rollback · usulan

Diskusi aktif E-01 dan E-10 mencakup pilihan sumber Git, cakupan baseline, lingkungan uji dan latihan rollback per lapisan. [Rancangan baseline, pengujian dan rollback](PHASE_7_2_BASELINE_TEST_ROLLBACK.md)

1. **E-01.** Identifikasi repo sumber dan versi terakhir yang dapat dipulihkan. Jika Motiva hanya tersedia sebagai folder lokal, bahas baseline Git lokal dari inventaris file terpilih. Catat cadangan source dan data secara terpisah. Git workspace belum terdeteksi pada pemeriksaan fase ini.
2. **E-10.** Gunakan suite yang sudah ada untuk legacy, termasuk unit, jsdom dan HTTP. Untuk rider, usulkan browser automation untuk rute, interaksi, snapshot dan pengujian dua konteks akun. Python Playwright dapat dijadikan opsi evaluasi dari tooling lokal yang terinventarisasi. Bandingkan dengan Playwright untuk Node jika integrasi dan pemeliharaan test TypeScript menjadi pertimbangan utama. Gunakan DB PostGIS disposable, data sintetis dan provider mock dalam rencana eksekusi terpisah.
3. **Peralihan versi.** Uji browser dengan service worker legacy aktif, offline, tab lama terbuka dan klik notifikasi lama. Saat ini worker menyatukan cache `/` dan `/workshop`. Rencanakan cache dokumen publik per entry dan verifikasi coexistence sebelum root dipindahkan. [Service worker legacy](../../public/sw.js)
4. **Rollback.** Latih pemulihan build/routing, cache dan kemampuan membaca data hasil transaksi versi baru. Jika kompatibilitas tulis gagal, hentikan mutasi terdampak dan rekonsiliasi transaksi berdasarkan ID. Uji skenario browser lama dan worker bersama snapshot DB disposable. [Kesiapan lokal](LOCAL_READINESS.md) · [Suite integrasi](../../scripts/integration.mjs)
5. **Milestone dan pemilik usulan.** Altop menyetujui ADR, cakupan dan readiness per fase. Frontend menyiapkan DS V2 dan shell setelah keputusan yang relevan. Pemilik backend dan data memvalidasi recovery akun, kontrak Garasi/Perawatan dan cakupan katalog sebelum fitur terhubung. QA menjalankan acceptance lintas modul dan regresi portal, termasuk lima backlog release-blocking. Nama pemilik pekerjaan dan estimasi dibahas setelah kesiapan lingkungan dan cakupan disepakati. [Roadmap](FRONTEND_ROADMAP.md) · [Backlog kanonik](../handoff/Motiva-Development-Backlog-V1.csv)

## Urutan pembahasan

Stack → routing, rendering dan sesi → state, form dan DS V2 → kontrak API dan data → baseline, verifikasi dan rollback. Keputusan domain E-04 sampai E-09 masuk saat memengaruhi fase yang akan dibuka. E-01 dan E-10 dapat dibahas lebih awal bila menghambat verifikasi pilihan arsitektur.
