# Bengkel dan serah terima QR

Seluruh rute menggunakan awalan `/api/v1`, token akses akun, dan format respons umum Motiva. Kode QR hanya memberikan akses ke alur persetujuan. Pemindaian kode saja belum membuka data kendaraan.

## Direktori

`GET /workshops/nearby?lat=-6.20&lng=106.81&radius_km=10&official_only=true` menerima lintang −90 sampai 90, bujur −180 sampai 180 serta radius lebih dari 0 sampai 100 km. Radius bawaan 10 km. Pencarian awal hanya mencakup mitra aktif. Gunakan `official_only=false` untuk menyertakan bengkel lain. Hasil berisi paling banyak 100 lokasi terdekat, diurutkan berdasarkan `distanceKm`, lalu ID. Perhitungan memakai jarak geografis PostGIS dalam meter dan mengembalikan kilometer. Jarak ini tidak mengikuti rute jalan.

`GET /workshops/:slug` memuat nama, alamat, kota, telepon, koordinat bengkel, layanan, jam buka, status kemitraan dan ringkasan rating. Kedua rute mengikat nilai kueri sebagai parameter SQL.

## Alur dua akun

| Langkah | Akun | Permintaan dan hasil |
| --- | --- | --- |
| Pilih cabang | `workshop_admin` | `GET /workshop/me` mengembalikan cabang aktif milik akun tersebut. |
| Mulai | `workshop_admin` | `POST /workshop/handover/sessions` dengan `{"workshopId":"<uuid>"}` menghasilkan `token`, `qrDataUrl` berupa PNG, `status`, `expiresAt` dan identitas bengkel. |
| Tinjau | `rider` | `GET /handover/sessions/:token` menampilkan identitas bengkel dan masa berlaku. Periksa nama dan alamat sebelum memilih motor. |
| Izinkan | `rider` | `POST /handover/sessions/:token/authorize` dengan `{"vehicleId":"<uuid>"}` hanya menghubungkan satu kendaraan milik akun tersebut. |
| Pantau | `workshop_admin` | `GET /workshop/handover/sessions/:token` mengembalikan status. Klien dapat memeriksa berkala saat halaman aktif. |
| Periksa | `workshop_admin` | `GET /workshop/handover/sessions/:token/vehicle` tersedia selama status `connected` dan sebelum batas waktu. |
| Simpan | `workshop_admin` | `POST /workshop/handover/sessions/:token/complete` menghasilkan `serviceRecordId` dan status `completed`. |
| Batalkan | `rider` atau `workshop_admin` | Kirim `{}` ke `POST /handover/sessions/:token/revoke` bagi pemilik motor yang sudah terhubung, atau `POST /workshop/handover/sessions/:token/revoke` bagi bengkel saat status `pending` maupun `connected`. |
| Riwayat | `workshop_admin` | `GET /workshop/customers?workshopId=<uuid>` menampilkan maksimal 100 kunjungan terverifikasi terbaru. Hilangkan `workshopId` untuk menggabungkan cabang aktif milik akun. |

Bengkel aktif harus memiliki `isOfficialPartner=true` serta `partnerExpiresAt` yang masih berlaku atau kosong. Akun pemilik harus memiliki peran `workshop_admin`. Penetapan peran dan kemitraan dilakukan oleh pengelola. Akun pengendara tidak dapat mengaktifkan sendiri peran bengkel melalui alur QR.

Contoh isi permintaan penyelesaian servis, dengan tanggal dan ID komponen yang harus disesuaikan dengan pekerjaan aktual.

```json
{
  "serviceDate": "2026-01-15",
  "odometerAtService": 12480.5,
  "totalCost": 95000,
  "items": [
    {
      "vehicleComponentId": "1fc2b68b-6f7a-4be2-a4cf-9fd177b109f1",
      "action": "replace",
      "itemCost": 95000
    }
  ]
}
```

Kirim `Idempotency-Key` unik untuk setiap pekerjaan dan gunakan kembali kunci yang sama jika permintaan yang sama perlu dikirim ulang. Identitas bengkel dan kendaraan berasal dari sesi. Pencatatan servis, penerapan tindakan, perubahan odometer, penyelesaian sesi dan penyimpanan hasil idempoten berada dalam transaksi yang sama. Jika sesi dicabut, kedaluwarsa atau lebih dahulu diselesaikan oleh permintaan lain, seluruh perubahan permintaan yang kalah dibatalkan.

Tindakan `inspect`, `clean` dan `adjust` dicatat tanpa mengubah acuan penggantian. Tindakan `replace` memperbarui acuan hanya bila tanggal dan odometer sama atau lebih baru dari acuan yang berlaku.

## Privasi dan kedaluwarsa

- Kode berisi token acak 32 byte berbentuk base64url sepanjang 43 karakter. Kolom `handover_sessions.token` menyimpan digest SHA-256 berbentuk heksadesimal. Jangan menyimpan gambar QR atau token di log. Atur proksi dan pemantauan untuk menyamarkan segmen token pada URL serta koordinat dalam kueri direktori.
- Batas waktu 15 menit dihitung sejak pembuatan, termasuk waktu menunggu persetujuan. API menolak akses kendaraan tepat saat batas tercapai. Pekerja latar belakang memperbarui sesi terbuka yang lewat batas setiap lima menit.
- Respons kendaraan membatasi informasi pada merek, model, tahun, tipe transmisi, odometer, ID dan nama komponen aktif, zona dan sisa interval perawatan. Respons tersebut tidak memuat nomor pelat, alamat atau kontak pemilik, catatan pribadi, GPS maupun riwayat perjalanan.
- Riwayat kunjungan hanya mencakup transaksi bengkel yang berwenang. Buku servis pribadi dan servis cabang lain tidak ikut dibagikan. Pencabutan atau penyelesaian akses menutup pembacaan kondisi kendaraan.
- Bila status berubah bersamaan dengan tindakan, muat ulang status setelah HTTP 409. Kode kedaluwarsa memerlukan sesi baru. HTTP 404 juga digunakan jika akun tidak berhak melihat sesi.

## Verifikasi lokal

Jalankan `node --import tsx --test tests/workshop.test.ts` setelah dependensi dan klien Prisma tersedia. Pengujian ini memakai data sintetis dan pengganti transaksi lokal. Uji tersebut memeriksa validasi koordinat dan parameter PostGIS, penerbitan QR, batas tepat masa berlaku, penyaringan pemilik, persetujuan, benturan perubahan sesi, proyeksi data dan serialisasi biaya. Validasi kinerja PostGIS serta transaksi serentak memerlukan pengujian terpisah pada basis data uji.

## Pendaftaran mitra oleh operator

Pemilik terlebih dahulu masuk dengan email yang akan digunakan khusus untuk bengkel. Verifikasi kelayakan mitra dan kepemilikan akun sebelum memberi peran. Operator yang memiliki akses ke server membuat berkas JSON privat. Contoh berikut memakai data fiktif.

```json
{
  "ownerEmail": "pemilik@example.test",
  "name": "Bengkel Contoh",
  "slug": "bengkel-contoh",
  "address": "Alamat contoh",
  "city": "Jakarta Selatan",
  "lat": -6.26,
  "lng": 106.81,
  "servicesOffered": ["Servis rutin", "Transmisi"],
  "operatingHours": {"Senin":"08.00–17.00"},
  "phoneWa": null,
  "partnerExpiresAt": "2027-12-31T16:59:59Z"
}
```

Gunakan lokasi di luar direktori publik. Jalankan dari folder proyek dengan `DATABASE_URL` mengarah ke lingkungan yang tepat.

- `npm run db:partner -- ../mitra.json --promote` mengubah peran akun pengendara yang belum mempunyai kendaraan, mencabut sesi lama, dan mendaftarkan bengkel dalam satu transaksi. Pemilik perlu masuk lagi.
- `npm run db:partner -- ../mitra.json` menambah cabang atau mengganti informasi cabang milik akun bengkel yang sudah aktif. Sertakan seluruh isian untuk mempertahankan nilainya. Operator tidak dapat mengalihkan slug milik akun lain melalui perintah ini.

Kedua perintah langsung menyimpan perubahan jika validasi terpenuhi. Tanggal akhir yang tidak disertakan atau bernilai `null` berarti kemitraan tidak dibatasi waktu. Untuk mengakhiri kemitraan, perbarui data dengan tanggal akhir yang sudah lewat.

