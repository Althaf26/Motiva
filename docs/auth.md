# Masuk dan profil Motiva

Semua alamat di bawah relatif terhadap `/api/v1`. Aplikasi dan API memakai origin yang sama. Kirim JSON untuk permintaan yang memiliki isi. Respons sukses menaruh hasil di `data`. Respons gagal memuat `error.code`, `error.message` dan `error.details`.

## Konfigurasi

| Variabel server | Kegunaan |
| --- | --- |
| `APP_URL` | Origin aplikasi, misalnya `http://localhost:3000` untuk pengembangan. Pakai origin HTTPS yang tepat di produksi. |
| `JWT_SECRET` | Rahasia acak yang sama di semua instans. Buat dengan `openssl rand -hex 32` dan simpan di pengelola rahasia. Penggantian kunci membatalkan token serta OTP aktif. |
| `OTP_DEV_MODE` | Aktifkan dengan `true` hanya di komputer pengembang dengan database uji. Server menampilkan kode di `devCode` pada mode `development` atau `test` untuk permintaan lokal. |
| `OTP_WEBHOOK_URL` | Endpoint HTTPS milik penyedia atau adaptor pengiriman. Dibutuhkan jika mode OTP lokal tidak aktif. |
| `OTP_WEBHOOK_SECRET` | Rahasia Bearer bagi adaptor OTP. Gunakan rahasia tersendiri untuk pengiriman pengingat rutin. |
| `TRUST_PROXY_IP` | Aktifkan dengan `true` hanya bila proksi tepercaya menimpa `X-Real-IP` dan akses langsung ke server dibatasi. |
| `GOOGLE_CLIENT_ID` | ID klien aplikasi web Google yang mengizinkan origin Motiva. Tanpa nilai ini gunakan login OTP. |
| `VAPID_PUBLIC_KEY` | Kunci publik untuk berlangganan Web Push. Konfigurasi pengiriman dijelaskan di panduan worker. |

Untuk mencoba tanpa provider, jalankan server pengembangan pada loopback dan buka `http://localhost:3000`. Pastikan `APP_URL` cocok dan `OTP_DEV_MODE=true`. Jangan buka port pengembangan ke jaringan luar. Kode uji dapat dipakai untuk semua identitas dalam database pengembangan, termasuk akun bengkel. Gunakan database terpisah dan alamat fiktif. Mode produksi mengabaikan setelan OTP lokal.

## Alur login

1. Panggil `POST /auth/otp/request` dengan `{"channel":"email","destination":"rider@example.invalid"}` atau `{"channel":"whatsapp","destination":"+6281234567890"}`. Format nomor lokal Indonesia berawalan `0` dinormalisasi menjadi `+62`. Hasil berisi `challengeId` dan `expiresIn` dalam detik.
2. Panggil `POST /auth/otp/verify` dengan `{"challengeId":"<UUID>","code":"012345","name":"Nama opsional"}`. Pertahankan kode enam digit sebagai string. Nama berlaku saat membuat akun. Kode berlaku lima menit, maksimum lima percobaan, dan hanya dapat dipakai sekali. Pengiriman ulang mengganti kode sebelumnya.
3. Untuk login Google gunakan `POST /auth/google` dengan `{"idToken":"<credential Google Identity Services>"}`. ID klien publik tersedia di `GET /config`. Server memverifikasi tanda tangan, issuer, audience, waktu berlaku, identitas `sub` dan email terverifikasi. Akses jaringan ke kunci publik Google diperlukan. Identitas Google yang belum tertaut diarahkan ke klaim eksplisit melalui rider preview.
4. Verifikasi OTP dan Google mengembalikan `{accessToken, expiresIn, user}` dan mengatur cookie `motiva_refresh` beratribut HttpOnly, SameSite Strict, serta Secure di produksi. Simpan access token di memori halaman dan kirim `Authorization: Bearer <accessToken>` untuk endpoint terlindungi. Akun baru selalu berperan `rider`. Alamat email dan nomor telepon merupakan identitas terpisah kecuali telah tercatat pada akun yang sama.

Untuk setiap tujuan, pengiriman dibatasi sekali per 60 detik dan lima kali per 15 menit. Batas gabungan per menit ialah 120 pengiriman, 600 verifikasi, dan 600 percobaan Google. Dengan proksi tepercaya, batas tambahan per alamat IP ialah 10 pengiriman dan masing-masing 30 percobaan verifikasi serta Google per menit. Jika mencapai batas, tunggu sebelum mencoba kembali. Pertimbangkan kuota provider dan kapasitas instans saat mengatur batas untuk produksi.

## Email/password rider preview

`POST /auth/email` menerima JSON dengan `action` berikut. Rute ini dipakai oleh halaman `/rider-preview` pada origin yang sama.

| Aksi | Field dan hasil |
| --- | --- |
| `register` | `email` dan `password`. Respons netral HTTP 202. Bukti browser memakai cookie HttpOnly dengan cakupan rute email. |
| `resend` | `email` dan cookie percobaan pendaftaran yang sama. Respons netral HTTP 202. |
| `forgot` | `email`. Respons netral HTTP 202. Meminta reset hanya bagi akun dengan email yang terverifikasi dan password aktif. |
| `inspect` | `purpose` berupa `verify` atau `reset`, serta `token`. Mengembalikan status tautan dan kebutuhan password tanpa mengonsumsi challenge. |
| `verify` | `token`, `password` jika diperlukan, serta `startSession` opsional. Mengaktifkan akun sekali. Sesi baru hanya diterbitkan pada konfirmasi pertama jika diminta dan browser tidak sedang memakai sesi aktif. |
| `login` | `email` dan `password`. Mengembalikan sesi bersama pada login berhasil. |
| `reset` | `token` dan `password` baru. Mengubah password dan mencabut sesi akun dalam satu transaksi. Replay mengembalikan status saja. |

`GET /me/onboarding` membaca status onboarding akun rider. `PATCH /me/onboarding` dengan `{"action":"skip"}` menyimpan keputusan Nanti saja. Kedua operasi memerlukan Bearer rider.

Untuk pengiriman nyata gunakan `RESEND_API_KEY`, `RESEND_FROM` yang sudah terverifikasi, dan `APP_URL` HTTPS. Worker memproses antrean email yang masih berlaku jika pengiriman setelah respons terputus. Fixture CI menggantikan Resend lewat URL loopback dalam Next dev dengan `OTP_DEV_MODE=true` dan database terisolasi.

## Google Sign-In dan klaim akun

Rider preview menyediakan `/rider-preview/klaim`. `POST /auth/claim` memulai percobaan klaim, menerima bukti Google, email, password atau OTP WhatsApp sesuai tujuan, dan membaca status percobaan yang sama. Aksi `commit` memerlukan bukti lengkap dan konfirmasi eksplisit yang diperiksa server. Klaim OTP email dapat sekaligus menetapkan password melalui tautan terpisah dengan aksi `verify-link`. Percobaan klaim berlaku 30 menit. OTP dan nonce berlaku maksimal 5 menit. Untuk dua bukti, selesaikan dari browser yang sama.

Tautan Resend masuk antrean email autentikasi yang sama dan terikat ke tujuan klaim. WhatsApp memakai adaptor OTP legacy. `POST /auth/google` tetap mendukung identitas Google existing yang sudah tertaut dan mengembalikan `GOOGLE_CLAIM_REQUIRED` untuk pengaitan pertama. Resend, JWKS Google dan WhatsApp di CI memakai fixture loopback.

## Adaptor untuk email dan WhatsApp

Motiva mengirim HTTPS POST ke `OTP_WEBHOOK_URL` dengan `Authorization: Bearer <OTP_WEBHOOK_SECRET>`, `Content-Type: application/json` dan isi berikut.

```json
{"channel":"email","destination":"rider@example.invalid","code":"012345","expiresIn":300}
```

Adaptor memilih kanal `email` atau `whatsapp`, memverifikasi otorisasi, mengirim kode lewat penyedia yang disetujui, lalu mengembalikan HTTP 2xx setelah permintaan diterima. Batas waktu delapan detik. Pengalihan, respons gagal, atau timeout membatalkan kode. Jangan mencatat isi OTP, header otorisasi, atau token ke log. Adaptor dan akun penyedia harus tersedia sebelum pengiriman nyata.

## Sesi dan preferensi

| Endpoint | Permintaan dan hasil |
| --- | --- |
| `POST /auth/refresh` | Kirim `{}` dengan cookie saat halaman dimuat ulang atau token kedaluwarsa. Respons seperti login, termasuk cookie baru. Serialkan refresh antartab karena cookie lama langsung kedaluwarsa setelah rotasi. |
| `POST /auth/logout` | Kirim `{}` dengan cookie atau Bearer untuk mencabut sesi aktif. Hasil `{loggedOut:true}`. Hapus juga token dari memori aplikasi. |
| `GET /me` | Kembalikan profil, peran, tier dan masa langganan, kanal notifikasi, ringkasan kendaraan milik pengguna, serta `pushSubscriptionCount`. |
| `PATCH /me/preferences` | Kirim `{"notificationChannels":["web_push","email"]}`. Gunakan `[]` untuk menonaktifkan semua kanal. Email dan WhatsApp memerlukan kontak yang sudah terhubung. |
| `POST /me/push-subscriptions` | Kirim hasil `PushSubscription.toJSON()` berupa `endpoint`, `keys.auth`, `keys.p256dh` dan opsional `expirationTime`. Hasil berisi `id`. Hanya endpoint push HTTPS dari penyedia yang didukung yang diterima. |
| `DELETE /me/push-subscriptions` | Kirim `{"endpoint":"<endpoint perangkat>"}` dengan Bearer sebelum logout jika perangkat digunakan bersama. Lepaskan pula langganan di browser dengan `unsubscribe()`. |

Token akses berlaku paling lama 15 menit dan sesi berakhir 30 hari sejak login. API memeriksa sesi serta peran di database pada setiap permintaan terlindungi. Jika refresh mengembalikan 401, tampilkan login kembali. Jika web push mengembalikan `PUSH_CONFLICT`, lepaskan langganan perangkat lalu buat langganan baru untuk akun aktif.

## Pengujian

Tes unit ada di `tests/auth.test.ts`. Untuk tes integrasi gunakan hanya database PostgreSQL uji yang sudah dimigrasi. Atur variabel lokal di atas, `NODE_ENV=test`, dan jalankan `node --import tsx --test tests/integration/auth.test.ts`. Tes memanggil route secara langsung, membuat alamat uji sementara, dan memeriksa penggunaan ulang OTP dan cookie, pembatasan percobaan, isolasi akun, serta pencabutan sesi. Tes tidak mengirim pesan atau menghubungi Google.
