# Adaptor email dan WhatsApp Motiva

Layanan opsional ini meneruskan OTP dan pengingat servis ke Resend atau WhatsApp Cloud API. Jalankan sebagai proses terpisah pada jaringan privat di belakang proksi HTTPS. Motiva tetap dapat diuji melalui OTP lokal tanpa menjalankan adaptor.

## Persiapan

Gunakan Node.js 22.14 atau lebih baru dengan dukungan modul bawaan `node:sqlite`. Tidak ada paket npm tambahan. Dari direktori `integrations/notify`, jalankan uji lokal tanpa kredensial atau pengiriman nyata.

```sh
node --test bridge.test.mjs
cp .env.example .env
chmod 600 .env
```

Buat dua rahasia berbeda dengan menjalankan `openssl rand -hex 32` dua kali. Masukkan nilainya ke `OTP_WEBHOOK_SECRET` dan `NOTIFICATION_WEBHOOK_SECRET`. Salin masing-masing nilai ke variabel bernama sama pada server Motiva dan worker yang menggunakannya. Simpan kunci penyedia hanya di adaptor.

Atur setidaknya satu kanal. Aktifkan hanya kanal yang sudah dikonfigurasi pada akun uji Motiva. Permintaan ke kanal yang belum tersedia dikembalikan sebagai HTTP 422.

| Variabel adaptor | Nilai |
| --- | --- |
| `NOTIFY_HOST`, `NOTIFY_PORT` | Bawaan `127.0.0.1` dan `3040`. Jika memakai kontainer, ikat ke antarmuka jaringan privat dan batasi sumber trafik ke proksi. |
| `NOTIFY_DATABASE` | Jalur SQLite yang dapat ditulis. Gunakan volume persisten untuk mempertahankan deduplikasi saat restart. |
| `RESEND_API_KEY`, `RESEND_FROM` | Kunci API untuk mengirim email dan alamat pengirim dari domain terverifikasi, misalnya `Motiva <masuk@domain-anda.id>`. |
| `WA_ACCESS_TOKEN`, `WA_PHONE_NUMBER_ID` | Token berizin mengirim pesan dan ID nomor pengirim dari Meta. Gunakan ID nomor yang dikeluarkan Meta. |
| `WA_GRAPH_VERSION` | Versi Graph API yang didukung aplikasi Anda, dengan format seperti `v26.0`. |
| `WA_TEMPLATE_LANGUAGE` | Kode bahasa kedua templat yang disetujui, misalnya `id`. |
| `WA_OTP_TEMPLATE` | Nama templat autentikasi dengan tombol salin kode. Atur masa berlaku lima menit. Kode enam digit diisikan ke isi pesan dan tombol indeks 0. |
| `WA_REMINDER_TEMPLATE` | Nama templat utilitas dengan dua parameter posisi pada isi. Parameter pertama berisi judul dan kedua rincian pengingat. |

Contoh isi templat pengingat yang dapat diajukan ke Meta adalah “Pengingat Motiva · {{1}}. {{2}} Terima kasih telah merawat motor Anda.” Persetujuan templat dan konfigurasi akun penyedia tetap diperlukan.

## Menjalankan layanan

Setelah menyiapkan `.env` privat, jalankan perintah ini dari direktori adaptor.

```sh
node --env-file=.env server.mjs
```

Arahkan proksi HTTPS ke `http://127.0.0.1:3040`. Izinkan hanya sumber tepercaya, batasi permintaan hingga 16 KiB, pertahankan header autentikasi dan seluruh byte JSON tanpa pemformatan ulang, serta nonaktifkan pencatatan isi dan rahasia. Sinkronkan jam host. Endpoint `GET /health` mengembalikan 204 selama proses dapat merespons. Endpoint ini tidak menguji kredensial penyedia.

Atur variabel berikut di server Motiva dan worker sesuai kebutuhan. Ganti hostname contoh dengan nama layanan privat yang memiliki sertifikat HTTPS valid. Biarkan pengingat dinonaktifkan sampai akun uji dan preferensi kanal telah diperiksa.

```dotenv
OTP_DEV_MODE=false
OTP_WEBHOOK_URL=https://notify.example.invalid/otp
NOTIFICATION_WEBHOOK_URL=https://notify.example.invalid/reminders
NOTIFICATION_DELIVERY_ENABLED=false
```

Login melalui OTP dengan mode lokal mati memicu pengiriman nyata. Pengingat terjadwal memerlukan `NOTIFICATION_DELIVERY_ENABLED=true` dan worker aktif. Gunakan penerima uji milik Anda yang menyetujui pengiriman sebelum mengaktifkan kanal di produksi.

## Kontrak

- `POST /otp` menerima Bearer `OTP_WEBHOOK_SECRET` serta JSON `{channel,destination,code,expiresIn}`. Nilai `expiresIn` harus 300 dan `code` berupa string enam digit. Adaptor tidak menyimpan OTP.
- `POST /reminders` menerima JSON `{id,title,body,channel,to}`. Header `Idempotency-Key` wajib sama dengan UUID `id`. Header `X-Motiva-Timestamp` berisi detik Unix dengan toleransi 300 detik. Header `X-Motiva-Signature` berisi `sha256=` diikuti HMAC-SHA256 heksadesimal atas timestamp, satu titik, lalu byte JSON asli, menggunakan `NOTIFICATION_WEBHOOK_SECRET`.
- Kanal dapat berupa `email` atau `whatsapp`. Format nomor WhatsApp harus E.164, misalnya `+6281234567890`. Batas waktu ke penyedia enam detik. Pengalihan tidak diikuti.
- HTTP 202 menandakan penyedia mengembalikan ID pesan. HTTP 200 menandakan pengingat sudah diterima sebelumnya. Gunakan status penyedia untuk memeriksa pengantaran akhir ke penerima.
- HTTP 425 berarti pengingat yang sama masih diproses. HTTP 502 atau 503 berarti gangguan penyedia atau respons tidak lengkap. Worker mengulang pengingat untuk kegagalan sementara. HTTP 409 menandakan konflik ID, sedangkan HTTP 422 mencakup data yang ditolak, kanal tidak tersedia, atau penolakan permanen penyedia.

SQLite hanya menyimpan UUID pengingat, sidik HMAC muatan, status penerimaan, dan waktu kedaluwarsa. Entri selesai berlaku tujuh hari dan dibersihkan saat pengingat berikutnya masuk. Jalankan satu instans dengan disk persisten. Setelah gangguan tepat saat penyedia menerima pesan, pengiriman ulang WhatsApp masih mungkin terjadi jika respons hilang sebelum status tersimpan. Email pengingat juga menyertakan kunci idempotensi Resend.

## Referensi penyedia

- [Resend Send Email](https://resend.com/docs/api-reference/emails/send-email)
- [Meta WhatsApp Cloud API, pengiriman templat](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text)
- [Meta, templat autentikasi dengan tombol salin kode](https://www.postman.com/meta/whatsapp-business-platform/request/6vkv46u/create-authentication-template-w-otp-copy-code-button)
