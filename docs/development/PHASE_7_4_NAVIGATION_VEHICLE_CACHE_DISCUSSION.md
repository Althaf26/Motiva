# Phase 7.4 · Navigasi App Shell, kendaraan aktif dan cache baca

Altop menyetujui navigasi, kendaraan aktif serta cache baca melalui E-02r–t, pin dependensi dan freshness awal melalui E-02u, serta acceptance dan implementasi paket melalui E-10m. Source paket sesi `e253f47` lulus CI dan commit `e298ce8` mencatat buktinya. [Decision log](DECISION_LOG.md) · [Bukti paket sesi](PHASE_7_4_SESSION_IMPLEMENTATION.md) · [Run CI](https://github.com/Althaf26/Motiva/actions/runs/52661148798)

## Navigasi

Gunakan page 07 (174690) dan frame Beranda 226923/231615. Sidebar desktop memuat Beranda, Perawatan, Perjalanan, Garasi, Pengingat dan Profil. Bottom nav mobile memuat Beranda, Perawatan, Perjalanan dan Garasi. Pengingat dan Profil tersedia melalui aksi Beranda sesuai freeze. Gunakan tautan untuk akses langsung, refresh dan Back/Forward, `aria-current="page"` pada tujuan aktif, fokus terlihat, area sentuh 44×44 px dan safe area. [Referensi freeze](DESIGN_REFERENCES.md) · [Route Map](../handoff/Motiva-Route-Map-V1.csv)

Mulai dengan Beranda dan Garasi untuk memvalidasi navigasi, konteks serta pembacaan. Gunakan `/rider-preview/beranda` sebagai alamat sementara. `/rider-preview` tetap katalog DS V2 dan `/rider-preview/sesi` tetap titik verifikasi sesi. Tujuan shell lain memakai slug yang disetujui di bawah prefix dan dapat menampilkan status bahwa modul belum tersedia, dengan tautan ke legacy jika padanannya terverifikasi. Setelah cutover, URL final Beranda tetap `/`. [ADR URL dan cutover](PHASE_7_2_ROUTING_CUTOVER_DISCUSSION.md)

## Kendaraan aktif

Untuk layar satu kendaraan, gunakan ID eksplisit dari URL setelah kepemilikan diverifikasi. Tanpa ID di URL, gunakan pilihan Context dalam sesi tab, lalu motor utama server, lalu kendaraan pertama dari urutan API. Jika ID eksplisit tidak sah, tampilkan pesan umum dan aksi pilih kendaraan. Daftar kosong yang dikonfirmasi server memicu state tanpa kendaraan. Pengingat semua motor memakai scope terpisah. Draft tetap terikat ID dan revisi saat review.

Legacy mengubah `isPrimary` saat motor dipilih. Paket baca memisahkan pilihan tampilan dari aksi menetapkan motor utama. Reload tanpa ID eksplisit kembali ke default server dan logout atau ganti akun menghapus pilihan. Schema yang diperiksa belum memiliki status arsip, sehingga bukti paket ini mencakup kendaraan hilang atau tidak dapat diakses. [Pemilihan legacy](../../client/home.js) · [API daftar kendaraan](../../src/app/api/v1/vehicles/route.ts) · [Schema](../../prisma/schema.prisma)

## Cache baca

Gunakan TanStack Query di memori, satu QueryClient per sesi terkonfirmasi di tab. Mulai dari daftar kendaraan dan dashboard kendaraan melalui adapter TypeScript. Kunci query memuat akun, scope, resource, ID kendaraan jika relevan, dan filter yang dinormalisasi. Gunakan snapshot kendaraan tujuan atau skeleton, serta abaikan respons sesi lama. Buang client ketika logout atau ganti akun. Server tetap otoritatif atas data dan perhitungan perawatan. [ADR state dan cache](ADR-E-02f-i-STATE-CACHE-FORM-DS-V2.md)

## Versi TanStack Query

Kandidat pin eksak `@tanstack/react-query@5.109.0`. Metadata npm untuk versi tersebut mendeklarasikan peer React dan tipe React 18 atau 19. Motiva saat ini memakai React 19.2.6, tipe React 19.2.14, Next.js 16.5.3 dan TypeScript 5.9.3. Pemeriksaan ini hanya memakai metadata. Build dan kompatibilitas runtime tetap perlu dibuktikan setelah dependensi disetujui, lewat lockfile dan CI Node 22. Gunakan provider di sisi klien untuk data privat dan cek bahwa shell awal tidak membawa cache akun. [Paket npm](https://www.npmjs.com/package/@tanstack/react-query/v/5.109.0) · [Dokumentasi instalasi](https://tanstack.com/query/latest/docs/framework/react/installation)

## Freshness yang disetujui

| Pengaturan | Nilai awal |
|---|---|
| Daftar kendaraan | `staleTime` 30 detik sejak baca berhasil |
| Dashboard kendaraan | `staleTime` 15 detik sejak baca berhasil |
| Query tanpa pemakai | `gcTime` lima menit sejak query menjadi tidak aktif |

Gunakan snapshot yang masih fresh saat kembali ke layar. Query stale disegarkan saat layar dibuka atau kembali aktif, koneksi pulih, atau pengguna meminta pemuatan ulang. Validasi konteks sesi lebih dahulu pada resume atau reconnect. Dedup pembacaan yang tumpang tindih untuk kunci yang sama. Interval polling berada di luar paket. Lewatnya `staleTime` menandai usia data, sedangkan `gcTime` mengatur retensi memori query yang tidak aktif. Usia stale sendiri tidak menjadwalkan request. [Default dan opsi TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)

Jika koneksi atau server gagal, pertahankan snapshot yang sah di sesi yang sama dengan waktu baca terakhir dan CTA lokal. Cold reload offline menampilkan data belum tersedia. Usulkan satu retry otomatis untuk timeout atau 5xx ketika masih online. Tangani 401 hanya lewat kontrak pemulihan sesi. Untuk 403 atau 404, jangan tampilkan snapshot resource yang ditolak atau hilang. Untuk 429, tampilkan waktu tunggu dari server jika tersedia dan tunda retry sampai jeda itu lewat. Percobaan yang dibatalkan tidak diulang. Bandingkan jumlah request, waktu data muncul dan usia snapshot sebelum menetapkan konfigurasi jangka panjang.

## Acceptance

- Navigasi desktop dan mobile sesuai freeze. Uji akses langsung, Back/Forward, reload, fokus, target sentuh, serta akses Pengingat dan Profil di dua tema. SC-09-01/02/03/06.
- Saat mengganti motor A → B → A dengan respons tertunda, label, data dan ID request tetap selaras. Uji kendaraan sah, tidak dimiliki, hilang dan daftar kosong. Pilihan tampilan tidak mengubah `isPrimary`. SC-03-01.
- Uji dua akun, respons setelah logout, snapshot stale, reload offline, partial error dan retry lokal. Data dari sesi atau kendaraan lain tidak muncul. SC-08-01 sampai SC-08-04.
- Gunakan jam tes dan fixture terkontrol. Navigasi ulang di bawah ambang freshness tidak menambah GET. Melewati ambang lalu membuka layar atau reconnect dengan sesi valid menghasilkan satu GET untuk setiap kunci stale aktif yang relevan. Setelah query tidak dipakai selama lima menit, kunjungan berikut menampilkan skeleton sampai respons tiba. Uji batas retry dan 403/404 yang menutup snapshot lama.
- Buktikan daftar dan dashboard dibaca melalui API v1 dengan data sintetis. Tidak ada mutasi kendaraan dari pemilih konteks dan tidak ada cache pribadi di HTML, browser storage atau service worker. CI memverifikasi build serta typecheck dengan pin dan lockfile yang sama.
- Ulangi smoke sesi dua tab serta login, QR dan histori `/workshop`. Catat bukti CI sesuai cakupan. Matriks kanonik tetap menjadi acuan penutupan skenario.
