# Servis, perjalanan, dan biaya

Semua rute berikut memakai awalan `/api/v1/vehicles/{vehicleId}` dan token akses milik pengendara. Sistem memeriksa pemilik kendaraan untuk setiap permintaan. Respons JSON memakai pembungkus API standar. Nilai rupiah, kilometer, dan durasi dikirim sebagai angka. Respons buku servis berbentuk PDF.

| Metode | Rute | Hasil |
|---|---|---|
| GET | `/service-records` | Daftar servis menurut tanggal terbaru, lengkap dengan tindakan dan nama komponen saat servis |
| GET | `/service-records/{recordId}` | Satu catatan beserta semua tindakan |
| POST | `/service-records` | Catatan servis baru (201) |
| DELETE | `/service-records/{recordId}` | ID catatan yang dihapus |
| GET | `/service-records/export-pdf` | Buku servis A4 dengan seluruh riwayat, khusus Pro |
| GET | `/analytics/cost?year=2026` | Rekap biaya satu tahun dan per bulan, khusus Pro |
| GET | `/trips` | Daftar perjalanan dan keausan, tanpa koordinat |
| POST | `/trips` | Ringkasan perjalanan baru (201), tanpa koordinat |
| GET | `/trips/{tripId}` | Detail perjalanan, termasuk rute jika pemilik menyimpannya |
| DELETE | `/trips/{tripId}` | ID perjalanan yang dihapus |

Kirim header `Idempotency-Key` yang unik untuk setiap operasi tulis. Saat mengulangi permintaan yang sempat terputus, kirim kunci dan isi yang sama. Selama 24 jam, server mengembalikan hasil terdahulu untuk pengguna, metode, rute, dan kunci yang sama. Perubahan isi dengan kunci yang sama menghasilkan HTTP 409. Kunci berbeda menunjukkan operasi baru. Jangan mengulangi penyimpanan perjalanan dengan kunci baru apabila perjalanan tersebut sudah tercatat.

## Mencatat servis

Contoh isi `POST /service-records` berikut memakai dua UUID contoh. Ganti dengan ID komponen aktif dari dasbor motor.

```json
{
  "serviceDate": "2026-06-01",
  "odometerAtService": 12480.15,
  "totalCost": 95000,
  "workshopNameSnapshot": "Bengkel Contoh",
  "notes": "Termasuk ongkos kerja",
  "items": [
    {
      "vehicleComponentId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "action": "replace",
      "partBrand": "Contoh",
      "itemCost": 75000
    },
    {
      "vehicleComponentId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "action": "inspect"
    }
  ]
}
```

- Gunakan tanggal kalender `YYYY-MM-DD` sampai hari ini dalam WIB. Jarak boleh memakai dua angka desimal. Nominal biaya harus berupa bilangan bulat nonnegatif dalam rupiah.
- Isi satu hingga 200 tindakan. Pilih satu tindakan untuk setiap komponen. Pilihannya adalah `replace` (ganti), `inspect` (periksa), `clean` (bersihkan), dan `adjust` (setel). ID komponen ganda, asing, atau nonaktif ditolak.
- Nama bengkel, catatan, merek, dan biaya tiap item bersifat opsional. Analitik dan buku servis memakai `totalCost` sebagai total pembayaran, termasuk ongkos kerja dan potongan. Buku servis mencetak nilai per item jika positif.
- Hanya `replace` yang memperbarui acuan umur komponen. Tanggal dan kilometer harus sama dengan atau melebihi acuan sebelumnya. Penggantian hari ini pada kilometer terkini menghasilkan umur tersisa 100%. Riwayat lama tetap dihitung dalam biaya.
- Jika pembacaan lebih tinggi, transaksi menambah odometer sebesar selisih, mencatat sumbernya, dan menandai batas estimasi otomatis hingga hari ini. Pembacaan lebih rendah tidak menurunkan odometer.
- Identitas bengkel terverifikasi berasal dari sesi QR yang terhubung. Pengendara tidak bisa mengisi `workshopId` atau `isVerifiedPartner` secara langsung.

Untuk mengoreksi catatan, hapus catatan yang keliru lalu buat catatan baru. Penghapusan menghitung ulang acuan setiap komponen terkait dari pasangan `baseServiceDate` dan `baseServiceOdo`. Sistem menerapkan kembali setiap penggantian berdasarkan urutan penulisan `writeOrder`. Mengurutkan berdasarkan tanggal saja dapat memberi hasil berbeda ketika tanggal terbaru justru memiliki angka kilometer lebih rendah. Catatan servis yang dihapus tidak lagi dihitung dalam total biaya. Pembacaan odometer tetap tersimpan.

## Menyimpan perjalanan

Contoh isi `POST /trips` dengan rute pilihan pengendara.

```json
{
  "title": "Ke kampus",
  "distanceKm": 1.25,
  "durationSec": 180,
  "endedAt": "2026-06-02T08:15:00+07:00",
  "routeGeojson": {
    "type": "LineString",
    "coordinates": [[112.01, -7.81], [112.02, -7.81]]
  }
}
```

`distanceKm` dan `durationSec` wajib diisi. Jarak minimum 0,01 km dan durasi minimum satu detik. Durasi memakai detik bulat. Judul, kecepatan tertinggi `topSpeedKmh`, waktu mulai `startedAt`, waktu selesai `endedAt`, dan rute bersifat opsional.

Gunakan waktu ISO 8601 dengan zona eksplisit. Jika hanya satu waktu dikirim, server menghitung waktu lainnya berdasarkan durasi. Jika keduanya kosong, waktu penerimaan menjadi waktu selesai. Durasi aktif dapat lebih singkat daripada rentang waktu jika perjalanan sempat dijeda. Sistem mengizinkan selisih jam perangkat hingga satu menit untuk waktu selesai.

Koordinat GeoJSON berurutan bujur dan lintang. Gunakan 2–10.000 pasangan angka dalam rentang −180 hingga 180 untuk bujur dan −90 hingga 90 untuk lintang. Jika pengendara tidak ingin menyimpan lokasi, hilangkan `routeGeojson`. Sistem memakai jarak yang dilaporkan pengendara atau aplikasi. Rute tidak menjadi bukti independen jarak tempuh.

Penyimpanan menambah odometer dan mencatat log dalam transaksi yang sama. Masukkan jarak yang belum ditambahkan lewat pembaruan manual atau perkiraan. Keausan `wearSnapshotJson` dihitung dari jarak dan interval komponen aktif saat perjalanan disimpan. Setiap entri memuat `vehicleComponentId`, `name`, dan `pct`. Perubahan interval atau nama selanjutnya tidak memengaruhi riwayat ini. Menghapus perjalanan juga menghapus geometri rutenya, sedangkan angka odometer dan log jarak tetap tersimpan.

## Membaca biaya dan buku servis

Jika `year` tidak diisi, laporan memakai tahun berjalan dalam WIB. Hasil memuat `year`, `serviceCount`, `totalCost`, `distanceKm`, `costPerKm`, dan `months` untuk bulan 1–12.

Biaya mengikuti tanggal servis. Jarak mengikuti waktu log dalam WIB, termasuk pembaruan manual, perjalanan, estimasi, pembacaan bengkel, dan koreksi bertanda negatif. Saldo jarak tahunan dihitung langsung dari seluruh log tahun tersebut. Nilai yang ditampilkan paling rendah nol. Jika saldo tidak positif, `costPerKm` bernilai `null`. Jika saldo positif, biaya per kilometer dihitung dari total pembayaran dibagi jarak bersih dan dibulatkan hingga dua angka desimal. Perbedaan tanggal servis dan waktu memasukkan pembacaan dapat menggeser alokasi bulanan.

Buku servis menggunakan Helvetica standar PDF. Karakter di luar himpunan yang didukung font ditampilkan sebagai tanda tanya. Teks asli tetap tersimpan di basis data. Buku servis tidak menyertakan data lokasi perjalanan.
