# Phase 7.4 · Pemulihan sesi, logout lintas tab dan cache

Altop menyetujui handoff teknis melalui E-10i dan tiga prinsip sesi serta cache melalui E-02j–l. E-02m–n menetapkan lock bersama legacy dan perilaku reconnect. E-02o–p menyetujui kontrak pencabutan dan skenario uji dua tab. E-02q menetapkan preview anonim saat Web Locks tidak tersedia. [Decision log](DECISION_LOG.md) · [Kontrak pencabutan dan uji dua tab](PHASE_7_4_SESSION_REVOCATION_DISCUSSION.md) · [Kesiapan implementasi](PHASE_7_4_READINESS_DISCUSSION.md)

## 1. Pemulihan sesi

Usulan. Render shell anonim dan skeleton. Di browser, panggil `POST /api/v1/auth/refresh`, lalu buka data pribadi setelah ID akun dan peran terkonfirmasi. Gunakan cookie HttpOnly yang ada dan access token di memori tab. Gabungkan permintaan refresh dalam satu tab dan gunakan lock origin `motiva-refresh` yang juga dipakai refresh legacy. Saat tab kembali aktif atau koneksi pulih, periksa perubahan sesi sebelum menyegarkan data.

| Hasil | Perilaku shell yang diusulkan |
|---|---|
| Refresh berhasil, akun sesuai | Aktifkan pembacaan untuk akun tersebut. Permintaan baca yang gagal 401 boleh diulang sekali setelah refresh yang sah. |
| Refresh 401 setelah koordinasi selesai | Tutup akses ke data pribadi dan tampilkan masuk kembali. Jika bukti menunjukkan rotasi tab lain masih berlangsung, tunggu pergantian itu dan lakukan paling banyak satu pemulihan terkontrol. |
| Timeout, offline, 429 atau 5xx | Pertahankan status belum terverifikasi pada pembukaan awal. Tampilkan retry atau pemulihan koneksi. Di tab dengan identitas yang sudah diketahui dan tanpa sinyal pergantian sesi, snapshot memori boleh ditampilkan dengan waktu data terakhir dan penulisan diblokir. |
| Identitas atau peran berubah | Blokir tampilan lama, batalkan baca yang berjalan, buang cache lama dan validasi akses sebelum merender akun baru. Abaikan respons yang dimulai pada sesi sebelumnya. |

Timeout refresh dapat terjadi sesudah server merotasi cookie dan sebelum browser menerima hasilnya. Verifikasi recovery dengan fixture sebelum menjanjikan pemulihan otomatis. Jalur tanpa Web Locks perlu dibuktikan lewat koordinasi lintas tab yang setara atau dukungan server. BroadcastChannel saja tidak memberi mutual exclusion. Mutasi dengan hasil ambigu mengikuti kontrak operasi dan read-back yang sudah disetujui. Draft non-sensitif dapat dipulihkan setelah masuk dengan akun dan kendaraan yang sama jika masih tersedia dan revisinya sesuai. Password dan OTP tidak disimpan. [Refresh legacy](../../client/model.js) · [Rotasi server](../../src/lib/auth.ts) · [ADR sesi](ADR-E-02c-e-COEXISTENCE-RENDERING-SESSION.md)

## 2. Logout dan pergantian akun lintas tab

Usulan. Ketika logout dimulai, sembunyikan data pribadi di seluruh tab yang terkoordinasi, hentikan pembacaan baru dan bersihkan token, cache serta draft sesi. Kirim sinyal perubahan saja melalui BroadcastChannel, dengan penanda non-sensitif di storage untuk fallback dan pemeriksaan saat tab aktif kembali. Kredensial, profil dan snapshot tidak ikut dikirim. Setelah pencabutan dikonfirmasi server, tampilkan layar masuk. Jika jaringan putus, tampilkan status logout belum terkonfirmasi dan retry yang terikat pada sesi asal. Hindari retry otomatis yang bisa mencabut sesi akun pengganti. Pertahankan tema per profil sesuai E-07.

**Gap coexistence.** Legacy mengunci refresh, tetapi login dan logout belum berbagi lock dan sinyal antartab. Selain itu, login membuat sesi baru tanpa pencabutan eksplisit sesi browser sebelumnya di jalur yang diperiksa. Logout sekarang dapat mengembalikan `loggedOut: true` tanpa memastikan sesi yang dimaksud benar-benar dicabut, misalnya saat cookie lama sudah dirotasi. Usulannya adalah koordinasikan operasi yang mengubah cookie antara shell, rider legacy dan bengkel, serta pastikan pencabutan menunjuk sesi yang benar di server. Scope perubahan legacy atau kontrak server perlu disetujui setelah reproduksi terisolasi. Sampai koordinasi terbukti, uji rider dan bengkel dengan identitas berbeda di profil terpisah. [Login dan logout legacy](../../client/auth.js) · [Pembuatan sesi](../../src/lib/auth-login.ts) · [Pencabutan sesi](../../src/lib/auth.ts)

## 3. Cache per akun dan kendaraan

Usulan. Satu QueryClient dalam memori per sesi terkonfirmasi di tiap tab. Kunci data akun mencakup ID akun, scope akun dan resource. Kunci data kendaraan menambah ID kendaraan stabil dan filter yang dinormalisasi. Daftar lintas kendaraan, seperti Pengingat, memakai scope eksplisit `all-vehicles` pada akun yang sama. URL detail menentukan kendaraan tujuan jika tersedia, setelah kepemilikannya dikonfirmasi. Context shell menyimpan pilihan kendaraan untuk rute tanpa ID eksplisit. Otorisasi server tetap berlaku untuk setiap permintaan.

- Ganti kendaraan memakai snapshot milik kendaraan tujuan atau skeleton jika kosong. Batal atau abaikan respons terlambat untuk tampilan aktif. Ganti akun atau logout membuang seluruh QueryClient lama.
- Saat refresh gagal, pertahankan bagian yang masih valid dan beri error lokal. Snapshot offline menampilkan waktu konfirmasi terakhir. Reload offline tanpa cache menampilkan status data belum tersedia. Matikan persistensi cache pribadi di browser storage atau service worker.
- Setelah ACK transaksi, lakukan read-back dan invalidasi resource terkait dalam scope akun dan kendaraan yang tepat, termasuk agregat akun jika terdampak. Tetapkan freshness per jenis data berdasarkan pengukuran. Pin versi TanStack Query setelah review kompatibilitas fase ini. [ADR cache](ADR-E-02f-i-STATE-CACHE-FORM-DS-V2.md)

## Bukti yang akan diperlukan

| Area | Skenario prioritas |
|---|---|
| Pemulihan sesi | Dua tab refresh serentak, kehilangan respons saat rotasi, resume tab, cold boot offline, 401 vs error jaringan dan sesi habis di tengah form. SC-08-01, SC-08-04, SC-08-07. |
| Logout dan login akun lain | Refresh bersamaan logout, tab tidur lalu aktif, logout offline, login B saat respons A masih berjalan, serta regresi login dan QR bengkel. Gunakan fixture dan dua profil terpisah untuk identitas rider dan mitra yang berjalan bersamaan. |
| Cache dan transaksi | Ganti motor A → B → A dengan respons tertunda, daftar semua motor, pergantian akun, partial error, pemulihan offline, read-back dan konflik revisi. SC-03-01 dan SC-08-01 sampai SC-08-08 sesuai lingkup. |

Status runtime dan blocker tetap mengikuti [matriks handoff](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) dan [backlog](../handoff/Motiva-Development-Backlog-V1.csv).
