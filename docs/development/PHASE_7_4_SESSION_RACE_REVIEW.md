# Phase 7.4 · Reproduksi race refresh dan logout

E-02j–l menyetujui prinsip pemulihan sesi, logout lintas tab, dan isolasi cache. Setelah reproduksi, Altop menyetujui lock bersama legacy dan meniadakan retry otomatis saat reconnect melalui E-02m–n. E-02o–p kemudian menetapkan kontrak pencabutan, retry manual dan skenario uji dua tab. [Decision log](DECISION_LOG.md) · [Kontrak pencabutan dan uji dua tab](PHASE_7_4_SESSION_REVOCATION_DISCUSSION.md)

## Bukti aktual

Source `42c58e9`, macOS arm64, Node 24.20.0, PostgreSQL 19.0 disposable di loopback. Salinan `git archive HEAD` dan environment yang dibersihkan tanpa `.env`. Fixture membuat tabel dan constraint auth dari migrasi awal, lalu sesi sintetis dari `startSession`. Harness sementara menjalankan handler NextRequest yang dipakai aplikasi melalui `node --import tsx race-review.ts`. Pemeriksaan akses memanggil `authenticate` yang sama dengan rute privat. Cakupan ini memakai transaksi PostgreSQL nyata untuk auth, tanpa PostGIS, provider, HTTP browser, atau DB aplikasi. Versi DB berbeda dari runner CI PostgreSQL 17.

| Urutan uji | Hasil aktual |
|---|---|
| Dua refresh paralel dari snapshot awal yang sama, 10 pengulangan | 10/10 menghasilkan satu 200 dan satu 401. |
| Rotasi selesai lebih dulu, logout memakai snapshot awal | Dengan dan tanpa bearer, logout memberi 200, `loggedOut: true` dan perintah menghapus cookie. Akses dengan bearer sesi yang sama tetap berhasil. |
| Kontrol positif memakai cookie hasil rotasi | Logout 200. Akses dan refresh berikutnya ditolak dengan 401. |
| Logout selesai lebih dulu, refresh memakai snapshot awal | Logout 200. Refresh dan akses berikutnya ditolak dengan 401. |

Dua urutan logout di atas dikontrol pada batas handler untuk menguji hasil masing-masing, tanpa bergantung pada scheduler. Kegagalan pencabutan setelah rotasi sesuai dengan handler yang mencari hash cookie lama. Jika cookie berbentuk valid, cabang bearer tidak dipakai walau pencabutan tidak menemukan baris. Pembandingan 200 dengan pemeriksaan akses membedakan ACK dari pencabutan. Dampak urutan `Set-Cookie` yang benar-benar diterapkan browser, dua tab rider/legacy, dan offline masih memerlukan uji browser terisolasi. [Handler auth](../../src/lib/auth.ts) · [Klien legacy](../../client/model.js) · [Logout legacy](../../client/auth.js)

## Koordinasi legacy yang disetujui

- Pakai lock origin `motiva-refresh` untuk refresh, tahap login yang menerbitkan cookie, dan logout di rider baru serta klien legacy yang melayani `/` dan `/workshop`. Selesaikan operasi yang memutasi cookie sebelum melepas lock. Hindari mengambil lock lagi dari request turunan, misalnya refresh pada pembersihan push. Pisahkan pembersihan push yang gagal dari hasil pencabutan. Sinyal logout dimulai dan selesai membantu tab aktif maupun tab yang kembali dari tidur menghentikan pemuatan data lama.
- Lock browser mengurangi balapan antartab yang mengikuti protokol. Server tetap perlu mengonfirmasi status sesi asal secara otoritatif apabila kalah balapan, respons hilang atau tab memakai klien lama. Pertahankan kompatibilitas API v1. Pilihan awal untuk ditinjau adalah operasi pencabutan yang terikat ke sesi asal dan idempoten. Server mengonfirmasi bila sesi itu sudah dicabut atau sudah berakhir. Pencabutan sesi asal tidak boleh memodifikasi cookie sesi pengganti.
- Versi klien lama yang belum memakai lock dan fallback tanpa Web Locks memerlukan pengujian terpisah. Jangan mengandalkan BroadcastChannel untuk serialisasi. Pertahankan regresi login, QR dan pembacaan histori bengkel saat kontrak dipilih.

## Retry logout offline

| Kondisi | Perilaku yang diusulkan |
|---|---|
| Pengguna memilih Keluar saat offline | Sembunyikan data privat, buang cache dan draft sesi, blokir pemulihan otomatis sesi lama dan tampilkan “Keluar di perangkat ini. Pencabutan sesi menunggu koneksi.” |
| Koneksi kembali | Pertahankan status yang belum terkonfirmasi. Reconnect tidak mengirim permintaan logout. |
| Pengguna memilih Coba lagi | Usulan retry manual mengharuskan bukti otorisasi yang masih sah dan terikat pada sesi asal. Gunakan hasil idempoten untuk membedakan sudah dicabut dari belum terkonfirmasi. |
| Tab dimuat ulang, bukti sesi asal hilang, atau akun lain sudah masuk | Pakai penanda lokal non-sensitif sebatas menahan pemulihan otomatis dan menjelaskan status. Hentikan retry yang mengandalkan cookie saat ini, arahkan ke verifikasi atau login eksplisit. Jangan menyimpan bearer atau cookie ke browser storage untuk melanjutkan retry. |
| Timeout setelah request dikirim | Pertahankan status belum terkonfirmasi. Ulangi hanya jalur pencabutan terikat sesi yang sama. Tampilkan berhasil setelah konfirmasi server. |

Kontrak pencabutan dan penanganan setelah reload dibahas di dokumen lanjutan. [Kontrak pencabutan dan uji dua tab](PHASE_7_4_SESSION_REVOCATION_DISCUSSION.md)
