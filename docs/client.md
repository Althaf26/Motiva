# Klien web Motiva

Jalankan `npm run dev` untuk pengembangan atau `npm run build` lalu `npm start` untuk hasil produksi. Buka `/` untuk garasi dan `/workshop` untuk portal mitra. Keduanya memerlukan server Motiva pada origin yang sama. Membuka HTML langsung melalui `file://` tidak menyediakan API.

## Sumber dan pengujian

`npm run client` menggabungkan berkas di `client/` ke `public/motiva.html`. Edit sumber di `client/` lalu jalankan ulang perintah ini. Gaya, ilustrasi, ikon, dan jenis huruf memakai aset prototipe. Pustaka Leaflet dan jsQR diambil dari instalasi npm lokal. Skrip build memeriksa sintaks JavaScript dan menyertakan lisensi pustaka serta fon.

| Modul | Fungsi |
| --- | --- |
| `model.js` | Pemanggilan API, sesi, pembacaan dasbor, penanganan galat dan pengiriman formulir |
| `auth.js` | OTP, Google, profil notifikasi, Web Push dan pendaftaran service worker |
| `home.js`, `garage.js` | Beranda, zona, motor, komponen, estimasi, odometer dan foto |
| `service.js` | Servis mandiri dan mitra, analisis biaya dan PDF |
| `trip.js` | Pencatatan manual, GPS, jejak perjalanan dan ekspor PNG |
| `shop.js` | Pencarian bengkel, peta, QR dan portal mitra |

Jalankan `npm run test:client` untuk membuat ulang HTML dan menjalankan pengujian jsdom. Pengujian memeriksa formulir OTP, pembaruan token bersamaan, navigasi, peran, tampilan masukan pengguna sebagai teks, isi permintaan dan pengiriman ulang setelah jaringan terputus. Respons jaringan disimulasikan di memori. Pengujian ini tidak memverifikasi penyedia eksternal, tampilan pada perangkat fisik atau izin perangkat.

## Sesi dan data

- Klien memakai `/api/v1` dan menyimpan token akses di memori tab. Token penyegaran dikelola melalui cookie HttpOnly. Permintaan penyegaran bersamaan digabungkan dalam tab dan diserialkan antartab jika Web Locks tersedia.
- Server menentukan kondisi komponen, estimasi jatuh tempo dan keausan perjalanan. Klien memuat ulang data setelah perubahan. Perubahan dari perangkat lain dapat dilihat melalui **Profil → Muat ulang data**.
- Setelah permintaan gagal, coba simpan ulang di formulir yang sama. Penambahan motor, komponen, odometer, perjalanan dan servis menggunakan ulang `Idempotency-Key` jika isi formulir tetap sama. Menutup atau memuat ulang halaman menghapus isian sementara.
- Service worker hanya menyimpan aset antarmuka publik. Data akun dan penulisan memerlukan koneksi. Tidak ada antrean perubahan luring.

## Fitur perangkat

Gunakan HTTPS atau localhost. Peramban dan sistem operasi menentukan ketersediaan izin.

- **GPS** merekam saat halaman terbuka. Layar diusahakan tetap menyala melalui Wake Lock bila tersedia. GPS di latar belakang bisa terhenti. Tinjau jarak sebelum menyimpan. Koordinat rute hanya dikirim ketika pilihan menyimpan rute dicentang. Jejak yang sudah disimpan ditampilkan sebagai gambar SVG lokal.
- **Direktori bengkel** menerima lokasi perangkat atau koordinat manual. Server menerima titik pencarian dan radius. Saat pengguna membuka peta, peramban memuat ubin OpenStreetMap untuk wilayah yang terlihat.
- **QR bengkel** dapat dipindai melalui kamera atau dimasukkan sebagai kode sesi. Kamera diproses di perangkat. Pengendara meninjau bengkel dan memilih motor sebelum memberi izin. Status diperiksa tiap empat detik saat halaman terlihat. Biarkan halaman terbuka sepanjang sesi. Kode hanya disimpan di memori tab. Menutup halaman tidak mencabut akses di server. Gunakan **Cabut akses** untuk mengakhirinya lebih awal.
- **Foto odometer Pro** menerima JPEG, PNG atau WebP sampai 4 MB. Pemilihan foto mengirim gambar ke server untuk pembacaan melalui Google Vision. Periksa dan simpan hasilnya secara manual.
- **Notifikasi** diatur di **Profil → Pengaturan notifikasi**. Untuk Web Push, aktifkan perangkat, berikan izin melalui peramban, lalu simpan preferensi. Email dan WhatsApp membutuhkan kontak yang terhubung. Pengiriman pesan dan pengingat membutuhkan konfigurasi penyedia serta worker yang berjalan.
