# Menjalankan Motiva dengan Docker Compose

Paket ini menjalankan Next.js, worker, PostgreSQL 17 dengan PostGIS 3.5 dan pgcrypto, serta Redis 7 di satu host. Gunakan Docker Engine dengan Compose v2.23.1 atau lebih baru agar konfigurasi SQL di `configs.content` terbaca. Jalankan perintah dari direktori yang memuat `compose.yaml`. Contoh shell memakai Bash, OpenSSL, dan curl.

## 1. Siapkan konfigurasi

Gunakan domain HTTPS yang benar-benar Anda kelola. Untuk instalasi baru, ubah nilai `origin` di bawah. Perintah ini membuat dua rahasia berbeda dan menolak menimpa `.env` yang sudah ada.

```bash
(
  set -euo pipefail
  set -o noclobber
  umask 077
  origin="https://motiva.example.org"
  db_password=$(openssl rand -hex 32)
  jwt_secret=$(openssl rand -hex 32)
  printf 'APP_URL=%s\nPOSTGRES_PASSWORD=%s\nJWT_SECRET=%s\n' \
    "$origin" "$db_password" "$jwt_secret" > .env
)
```

Jika `.env` sudah ada, sesuaikan tiga nilai berikut. Simpan salinan aman di pengelola rahasia. Hindari mengirim isi `.env`, keluaran lengkap `docker compose config`, atau hasil inspeksi kontainer kepada pihak lain.

| Variabel | Penggunaan |
| --- | --- |
| `APP_URL` | Origin publik aplikasi, termasuk protokol dan port jika diperlukan. Pakai alamat yang sama di browser dan konfigurasi autentikasi. |
| `POSTGRES_PASSWORD` | Kata sandi acak heksadesimal minimal 32 karakter untuk peran aplikasi `motiva`. Contoh di atas menghasilkan 64 karakter. |
| `JWT_SECRET` | Kunci acak independen minimal 32 byte. Semua instans aplikasi harus memakai kunci yang sama. |

Compose menetapkan sendiri `DATABASE_URL`, `REDIS_URL`, `NODE_ENV`, `PORT`, dan `OTP_DEV_MODE`. Layanan aplikasi menggunakan `db:5432` dan `redis:6379` di jaringan privat. Isi pengaturan penyedia di `.env` sebelum membuka akses ke pengguna.

- **Login.** Siapkan `OTP_WEBHOOK_URL` HTTPS dan `OTP_WEBHOOK_SECRET` untuk OTP. Untuk Google, atur `GOOGLE_CLIENT_ID` dan origin yang diizinkan pada penyedia. Pastikan setidaknya satu cara masuk berhasil dari browser. Mode OTP pengembangan selalu nonaktif. Lihat [kontrak autentikasi](auth.md).
- **Pengingat.** Pengiriman eksternal memerlukan `NOTIFICATION_DELIVERY_ENABLED=true`. Untuk Web Push, isi `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, dan `VAPID_SUBJECT`. Untuk email atau WhatsApp, isi `NOTIFICATION_WEBHOOK_URL` HTTPS serta `NOTIFICATION_WEBHOOK_SECRET` minimal 32 karakter. Uji dengan penerima internal sebelum mengaktifkannya untuk pengguna.
- **Akses publik.** Pasang reverse proxy HTTPS pada host dan arahkan ke `127.0.0.1:3000`. Teruskan host publik dan protokol HTTPS. Cookie sesi produksi memakai atribut Secure. Aktifkan `TRUST_PROXY_IP=true` hanya jika proxy menimpa `X-Real-IP` dari klien dengan IP yang sudah diverifikasi.

## 2. Jalankan dan periksa

```bash
docker compose config --quiet
docker compose up -d --build
docker compose ps -a
docker compose logs --tail=60 init web worker
curl --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 3 \
  http://127.0.0.1:3000/api/v1/health
```

Pada volume PostgreSQL baru, proses inisialisasi memasang ekstensi dan membuat peran aplikasi tanpa hak superuser. Akses administratif `postgres` memakai soket lokal di dalam kontainer. Skrip menonaktifkan kata sandi jaringan peran tersebut. Batasi akses ke host, Docker, dan jaringan privat aplikasi.

Setelah database siap, layanan `init` menjalankan `npm run db:migrate` lalu `npm run db:seed` untuk memasang preset. Status `Exited (0)` pada `init` berarti selesai dengan sukses. Jika gagal, periksa lognya sebelum melanjutkan. Proses ini tidak memuat akun atau riwayat demo.

Layanan `web` dan `worker` menunggu inisialisasi selesai serta database dan Redis sehat. Endpoint kesehatan harus memberikan HTTP 200 dengan `data.status` bernilai `ready`. Kode 503 menunjukkan database, PostGIS, atau preset belum siap. Periksa juga log worker, alur masuk, dan pengiriman pengingat secara terpisah. Hasil pemeriksaan HTTP saja belum membuktikan penyedia eksternal berfungsi.

PostgreSQL menyimpan catatan servis dan antrean pengiriman di volume `pgdata`. Redis tersedia di jaringan internal dengan AOF di volume `redisdata`. Port database dan Redis tidak dipublikasikan. Jalankan `docker compose stop` untuk menghentikan layanan tanpa menghapus volumenya.

## 3. Cadangan

Buat cadangan sebelum migrasi dan secara terjadwal sesuai kebutuhan pemulihan. Contoh berikut menulis arsip di luar direktori proyek. File dapat memuat identitas, kredensial sesi, dan riwayat perjalanan. Enkripsi cadangan dan simpan salinan di lokasi terpisah dengan akses terbatas.

```bash
umask 077
mkdir -p "$HOME/motiva-backups"
backup="$HOME/motiva-backups/motiva-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose exec -T db pg_dump -U postgres -d motiva -Fc \
  --exclude-table-data=public.spatial_ref_sys > "$backup" &&
docker compose exec -T db pg_restore --list < "$backup" > /dev/null &&
printf 'Arsip terbaca di %s\n' "$backup"
```

PostGIS memasang ulang referensi spasial bawaannya. Jika Anda menambah sistem referensi koordinat khusus, cadangkan entri khusus tersebut secara terpisah. Simpan versi kode, berkas migrasi, serta konfigurasi rahasia yang diperlukan untuk pemulihan. Daftar isi yang terbaca perlu ditindaklanjuti dengan uji pemulihan.

## 4. Uji pemulihan terisolasi

Gunakan arsip tepercaya, versi aplikasi yang sesuai, dan proyek Compose baru dengan volume kosong. Gunakan variabel `backup` dari langkah sebelumnya atau tetapkan path arsip secara eksplisit. Hanya layanan database yang dijalankan selama uji agar data hasil pemulihan tidak memicu pengiriman OTP atau pengingat.

```bash
dr="motiva-restore-$(date -u +%Y%m%d%H%M%S)"
docker compose -p "$dr" up -d --wait db
docker compose -p "$dr" exec -T db pg_restore -U postgres -d motiva \
  --exit-on-error --single-transaction < "$backup"
docker compose -p "$dr" exec -T db psql -U motiva -d motiva -v ON_ERROR_STOP=1 \
  -c 'SELECT postgis_version(), count(*) AS preset FROM component_templates;' \
  -c 'SELECT count(*) AS catatan_servis FROM service_records;'
docker compose -p "$dr" stop db
```

Bandingkan jumlah catatan dengan sumber pada waktu pencadangan. Verifikasi akses peran aplikasi dan versi migrasi terakhir. Volume hasil uji tetap ada dan perlu dilindungi seperti data produksi. Saat terjadi insiden, hentikan penulisan, simpan kondisi terakhir, lalu validasi pemulihan di lingkungan terpisah sebelum memindahkan trafik. Tinjau antrean pengiriman yang tertunda sebelum menghidupkan worker.

## 5. Pembaruan dan rotasi

Untuk pembaruan, buat cadangan dan cek kompatibilitas migrasi. Pada jendela pemeliharaan, hentikan `web` dan `worker`, jalankan kembali langkah 2 dengan versi kode baru, lalu periksa kesehatan dan fungsi utama. Pertahankan salinan versi lama hingga pemeriksaan selesai. Jangan menghapus volume untuk memperbaiki kegagalan migrasi.

Skrip SQL awal hanya berjalan saat volume baru dibuat. Mengganti `POSTGRES_PASSWORD` di `.env` saja tidak mengubah kata sandi di database yang sudah berjalan. Untuk rotasi terencana, hentikan layanan aplikasi, buka `docker compose exec db psql -U postgres -d motiva`, gunakan perintah interaktif `\password motiva`, perbarui `.env` dengan nilai yang sama, dan buat ulang layanan. Rotasi `JWT_SECRET` dapat mengakhiri sesi dan membatalkan OTP yang masih aktif.
