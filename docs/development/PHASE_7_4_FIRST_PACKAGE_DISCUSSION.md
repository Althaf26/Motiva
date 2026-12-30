# Phase 7.4 · Batas rute dan acceptance paket pertama

Altop menyetujui fallback preview anonim (E-02q), lingkup paket (E-10j), serta batas rute, acceptance dan eksekusi paket pertama (E-10k). [Decision log](DECISION_LOG.md) · [Fallback dan kesiapan](PHASE_7_4_READINESS_DISCUSSION.md)

[Implementasi paket dan hasil CI](PHASE_7_4_SESSION_IMPLEMENTATION.md)

## Batas rute yang disetujui

| Rute | Perilaku pada paket pertama |
|---|---|
| `/rider-preview` | Katalog fondasi dan komponen DS V2 tetap tersedia, termasuk anchor `#komponen`. Tambahkan tautan menuju shell uji. |
| `/rider-preview/sesi` | Rute sementara untuk menguji shell. Render awal anonim dan status pemulihan. Setelah sesi rider terverifikasi, tampilkan status sesi dan kontrol keluar. Data kendaraan, riwayat dan navigasi modul masuk paket berikutnya. Gunakan komponen DS V2. |
| `/` dan hash legacy | Jalur masuk dan seluruh fungsi rider legacy. CTA untuk masuk dari shell uji membuka `/` melalui tautan tetap. Penguji kembali ke shell uji melalui URL atau tab yang sudah terbuka. |
| `/workshop` dan bookmark legacy | Jalur login dan portal bengkel. Jika shell uji menemukan sesi mitra, tampilkan CTA tetap ke `/workshop` tanpa merender data rider atau mencabut sesi mitra. |
| `/api/v1/auth/session/revoke` | Endpoint aditif sesuai E-02o. Operasi mengonfirmasi pencabutan sesi asal dan tidak mengubah cookie. Endpoint sesi lama tetap tersedia selama coexistence. |

Pilih satu rute shell uji di bawah prefix yang sekarang tersedia agar katalog DS V2 tetap punya alamat stabil. URL `/rider-preview/sesi` adalah alamat pengujian yang dapat dilepas sebelum cutover. Tautan ke legacy memakai sasaran internal tetap. Rute auth rider baru, navigasi modul, pemetaan hash, alias `/legacy`, perubahan service worker atau manifest, dan cutover root berada di luar paket. Klien legacy hanya masuk lingkup perubahan untuk koordinasi operasi sesi bersama. Tabel URL final mengikuti E-03a–c. [ADR URL dan cutover](PHASE_7_2_ROUTING_CUTOVER_DISCUSSION.md) · [Rujukan freeze](DESIGN_REFERENCES.md)

## Acceptance yang disetujui

| Skenario | Bukti lulus |
|---|---|
| Render awal dan pemulihan · SC-08-01 | Akses langsung dan reload pada rute shell memberi HTML anonim tanpa token, profil atau data akun. Saat refresh ditahan, skeleton dan status memuat dapat dibaca. Setelah akun dan peran diverifikasi, shell menampilkan status sesi terkait. Trafik shell terbatas pada operasi sesi yang dibutuhkan. |
| Sesi habis, error dan offline · SC-08-04/07 | 401 definitif membuka pilihan masuk. Timeout, offline, 429 dan 5xx tampil sebagai kegagalan pemulihan dengan CTA yang sesuai. Offline tanpa cache tidak tampil sebagai garasi kosong. Ukur durasi dari navigasi sampai status sesi siap dengan fixture terkontrol sebagai baseline. |
| Fallback Web Locks · E-02q | Dengan Web Locks dinonaktifkan, dua tab shell tetap anonim dan tidak mengirim refresh atau login pembentuk cookie. Tautan `/` dan `/workshop` dapat dibuka. Saat lock gagal diperoleh pada browser yang mendukung, operasi tertahan dan tidak dijalankan di luar lock. |
| Rotasi dan pergantian akun · E-02m/p | Di browser dua tab, operasi pembentuk cookie memakai lock yang sama. Respons milik sesi A yang tertunda tidak mengaktifkan ulang UI atau state A setelah logout atau peralihan ke B. Tab yang aktif kembali memvalidasi konteks sebelum menampilkan data. |
| Pencabutan dan retry · E-02n/o/p | ACK sukses menandakan sesi asal tercabut atau sudah tidak aktif. Pengulangan sah mempertahankan hasil yang sama. Sesi asal tidak dapat mengakses rute privat maupun refresh. Respons pencabutan A tidak menghapus cookie B. Reconnect mengirim nol pencabutan. Retry manual memakai bukti A yang masih sah dan saat bukti hilang UI tetap menunjukkan status belum terkonfirmasi. |
| Rute dan regresi legacy · SC-09-01/10-05 | `/` dan bookmark legacy tetap membuka fungsi sebelumnya. `/workshop` lulus login, persetujuan QR, penyelesaian serta pembacaan ulang tepat satu servis. Gunakan dua profil untuk dua identitas pada alur QR. Ulangi navigasi antara shell dan legacy dengan worker lama aktif. Pastikan dokumen shell dan respons sesi tidak masuk cache worker. |
| Shell responsif dan aksesibel · SC-09-02/03/06 | Periksa 320, 390, 568 landscape, 768, 1024 dan 1440 px dalam dua tema. CTA dapat dijangkau, fokus terlihat, target kontrol minimal 44×44 px, dan status memiliki teks. |

Jalankan gate repo, smoke DS V2, dan skenario browser dua tab pada checkout serta DB terisolasi. Catat SHA, browser, fixture, urutan respons, status UI, perubahan sesi dari server dan bukti tanpa nilai kredensial. Skenario SC-ID di atas dipakai sesuai cakupan shell. Acceptance lengkap wizard, modul, perangkat fisik dan pembaca layar tetap mengikuti matriks kanonik. [Rencana uji dua tab](PHASE_7_4_SESSION_REVOCATION_DISCUSSION.md#rencana-uji-browser-dua-tab) · [Matriks test](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
