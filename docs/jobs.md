# Tugas terjadwal Motiva

Jalankan migrasi dan siapkan `DATABASE_URL` yang sama dengan aplikasi. Jalankan `npm run worker` sebagai proses terpisah dari server Next.js. Untuk lingkungan dengan penjadwal eksternal, panggil `npm run worker -- --once` setiap menit. Satu kali pemanggilan memeriksa semua tugas yang sudah jatuh tempo dan memproses hingga 100 entri pengiriman, dengan batas waktu mulai pengiriman baru 20 detik per putaran. Ulangi secara berkala agar antrean terus diproses.

Proses kontinu memeriksa jadwal setiap 30 detik. Proses memuat variabel lingkungan dari sistem, lalu `.env.local` dan `.env`, dengan prioritas pada nilai yang sudah tersedia. Sinyal SIGTERM atau SIGINT menghentikan proses setelah putaran berjalan selesai.

## Jadwal WIB

| Waktu | Tindakan |
| --- | --- |
| 00.30 | Tambahkan jarak harian pada motor yang mengaktifkan estimasi dan memilih hari tersebut. Senin bernilai 1, Minggu bernilai 7. |
| 08.00 | Periksa komponen aktif dengan fungsi `maintenance` yang memakai acuan terkonfirmasi. Masukkan pengingat yang memenuhi syarat ke `notification_logs`. |
| Setiap lima menit | Tandai sesi QR `pending` dan `connected` yang kedaluwarsa. Bersihkan kunci idempotensi, kode OTP, sesi autentikasi, batas laju autentikasi, dan kuota integrasi yang habis masa berlakunya. |
| Setiap putaran sejak 08.00 hingga sebelum tengah malam | Proses antrean pada kanal yang dikonfigurasi, termasuk percobaan pengiriman ulang. |

Setelah gangguan, pekerja menghitung ulang tanggal yang belum diproses, maksimal 366 hari per motor dalam satu transaksi. Catatan odometer menyimpan waktu terjadwal tiap hari. Hari yang dilewati tetap memajukan `autoEstimateThrough`. Kolom ini berisi tanggal terakhir yang sudah tercakup dalam angka odometer. Saat mengaktifkan estimasi atau memperbarui angka odometer aktual, simpan tanggal WIB pembacaan agar jarak sebelumnya tidak dihitung ulang. Apabila penambahan akan melewati kapasitas kolom, proses menghentikan penambahan untuk rentang itu dan mencatat `ESTIMATE_ODOMETER_LIMIT`. Periksa angka odometer dan lakukan koreksi manual.

Pekerja mengunci baris kendaraan bersama operasi API yang mengubah odometer. Kunci transaksi PostgreSQL mengatur pemrosesan per kelompok. Tabel `worker_state` menyimpan kemajuan dalam transaksi yang sama dengan hasilnya, sehingga proses lain dapat melanjutkan setelah gangguan.

## Mengaktifkan pengiriman

Secara bawaan pengiriman keluar dinonaktifkan. Selama `NOTIFICATION_DELIVERY_ENABLED` belum diatur ke `true`, pekerja tetap menghitung estimasi dan mengantrekan pengingat yang memiliki tujuan. Saat pengiriman diaktifkan, pekerja memeriksa ulang preferensi, pemilik motor, tanggal servis, status aktif, dan ambang terkini sebelum mencoba mengirim.

| Kanal | Konfigurasi dan syarat |
| --- | --- |
| Web Push | Isi `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY`. Gunakan pasangan kunci yang stabil. Browser harus terdaftar dengan kunci publik yang sama. Kunci privat hanya disimpan di sisi server. |
| Email dan WhatsApp | Isi `NOTIFICATION_WEBHOOK_URL` dengan alamat HTTPS adaptor pengiriman dan `NOTIFICATION_WEBHOOK_SECRET` dengan rahasia acak minimal 32 karakter. Adaptor harus terhubung ke penyedia kanal yang sesuai. |

Daftar kanal harus sesuai dengan pilihan pengguna. Pekerja hanya mengantrekan Web Push apabila ada langganan, email apabila ada alamat email, dan WhatsApp apabila ada nomor tujuan. Web Push memuat `title`, `body`, `tag`, dan `url` dengan tujuan halaman utama. Balasan 404 atau 410 dari layanan push menghapus langganan yang sudah tidak berlaku.

## Kontrak adaptor HTTPS

Pekerja mengirim POST dengan tipe `application/json`. Contoh muatan menggunakan alamat fiktif.

```json
{
  "id": "329fd66f-aad7-40a5-b1fb-d0526bbb82d3",
  "title": "Jadwalkan pemeriksaan",
  "body": "Motor A · Oli mesin. Periksa jadwal servis di Motiva.",
  "channel": "email",
  "to": "pengguna@example.invalid"
}
```

Kanal lain menggunakan `"channel": "whatsapp"` dengan nomor penerima pada `to`. Adaptor wajib memverifikasi permintaan sebelum menyerahkannya kepada penyedia.

1. Baca `X-Motiva-Timestamp` sebagai waktu Unix dalam detik dan periksa batas toleransi waktu, misalnya lima menit.
2. Hitung HMAC-SHA256 atas timestamp, satu karakter titik, lalu byte asli badan permintaan. Gunakan `NOTIFICATION_WEBHOOK_SECRET` sebagai kunci. Bandingkan awalan `sha256=` dan hasil heksadesimal dengan `X-Motiva-Signature` secara konstan waktu. Jangan menyusun ulang JSON sebelum verifikasi.
3. Cocokkan `Idempotency-Key` dengan `id`. Simpan kunci yang sudah diterima agar pengiriman ulang permintaan yang sama tidak memicu pesan kedua.
4. Kembalikan HTTP 2xx setelah pengiriman diterima secara persisten. Untuk gangguan sementara, gunakan 408, 425, 429, atau 5xx. Pekerja menetapkan batas waktu delapan detik dan menolak pengalihan URL.

## Pemantauan dan pemulihan

Setiap komponen memperoleh paling banyak satu entri per kanal, ambang, dan tanggal acuan servis. Hanya ambang terkini yang diantrekan. Transisi langsung ke jatuh tempo tidak membuat rangkaian peringatan sebelumnya.

- `queued` menunggu kanal atau waktu percobaan berikutnya. `sending` menandai pekerjaan yang sedang diklaim. Pekerja lain bisa mengambilnya setelah 120 detik jika pekerja semula berhenti.
- `sent` berarti penyedia menerima permintaan. Penerimaan oleh perangkat atau pembacaan pengguna tetap bergantung pada penyedia. Setiap perangkat push yang berhasil dicatat pada `delivered_to` agar percobaan ulang melewati perangkat tersebut.
- `skipped` berarti informasi sudah berubah, izin dicabut, atau tujuan tidak lagi tersedia. `failed` berarti penyedia menolak permintaan atau percobaan sudah habis. Periksa `last_error` untuk diagnosis.
- Percobaan ulang menggunakan jeda 1, 2, 4, 8, 16, 32, dan 60 menit dengan maksimum delapan percobaan. Bila proses berhenti sesaat setelah penyedia menerima pesan dan sebelum transaksi pencatatan selesai, pesan dapat dicoba lagi. Adaptor perlu mendeduplikasi ID. Web Push menggunakan topik dan tag tetap bagi masing-masing entri untuk mengurangi duplikasi tampilan.

Pantau antrean tanpa membuka alamat atau isi pesan.

```sql
SELECT state, channel, last_error, count(*) AS jumlah, min(next_try_at) AS paling_awal
FROM notification_logs
WHERE state IN ('queued', 'sending', 'failed')
GROUP BY state, channel, last_error
ORDER BY state, channel;
```

## Pengujian

Jalankan `node --import tsx --test tests/jobs.test.ts` untuk uji jadwal, ambang, pengiriman tiruan, dan waktu percobaan ulang. Untuk uji integrasi, gunakan basis data pengujian PostgreSQL yang sudah memiliki ekstensi PostGIS pada skema publik. Akun pengujian harus dapat membuat skema sementara. Tetapkan `NODE_ENV=test`, arahkan `DATABASE_URL` ke basis data pengujian, dan biarkan pengiriman eksternal nonaktif. Jalankan `node --import tsx --test tests/integration/jobs.test.ts`. Uji tersebut memakai skema acak dan adaptor tiruan, lalu menghapus skemanya sendiri.
