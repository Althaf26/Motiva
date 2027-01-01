# Garasi, komponen dan odometer

Gunakan awalan `/api/v1` dan token akses akun. Untuk penulisan, buat header `Idempotency-Key` yang unik per tindakan. Jika sambungan putus, gunakan kunci dan data yang sama selama 24 jam. Setelah kunci kedaluwarsa, periksa hasil sebelum mengirim lagi.

## Menambah motor

`GET /component-templates?transmission=matic_cvt` menampilkan preset. Nilai yang tersedia ialah `matic_cvt`, `bebek_semi`, `sport_manual` dan `electric`. Preset merupakan titik awal yang dapat disesuaikan dengan manual kendaraan.

Contoh `POST /vehicles` dengan estimasi 18,5 km setiap Senin sampai Jumat.

```json
{
  "brand": "Yamaha",
  "model": "NMAX 155",
  "year": 2024,
  "nickname": "Motor harian",
  "transmissionType": "matic_cvt",
  "currentOdometer": 12480.25,
  "dailyAvgKm": 18.5,
  "autoEstimateDays": [1, 2, 3, 4, 5],
  "autoEstimateEnabled": true,
  "isPrimary": true
}
```

Motor pertama otomatis menjadi motor utama. Server menyimpan kendaraan, catatan awal odometer, dan komponen dalam satu transaksi. Sebelum dipakai sebagai pengingat, sesuaikan angka dan tanggal acuan komponen pada motor bekas. Tanggal dan odometer pendaftaran menjadi nilai awal internal. Beranda menampilkan **Belum diketahui** sampai ada acuan yang dikonfirmasi. Isi salah satu atau kedua nilai acuan sesuai bukti yang tersedia.

`GET /vehicles` mengurutkan motor utama lebih dulu. `PATCH /vehicles/:vehicleId` menerima sebagian kolom profil serta pengaturan estimasi. Untuk mengganti motor utama, kirim `{"isPrimary":true}` pada motor tujuan. Jenis transmisi dan odometer tidak dapat diubah melalui profil. `DELETE /vehicles/:vehicleId` menghapus kendaraan berikut riwayatnya, mencabut sesi berbagi yang aktif, dan memilih motor pengganti jika diperlukan.

## Kesehatan komponen

Gunakan `GET /vehicles?attention=true` untuk ringkasan pengingat lintas motor. Tiap motor milik akun memiliki daftar `attention` berisi ID, nama komponen aktif dan ringkasan perawatan. Pemanggilan tanpa parameter tetap mengembalikan daftar kendaraan biasa.

`GET /vehicles/:vehicleId/dashboard` membaca satu snapshot kendaraan. `odometer` memuat log terbaru beserta sumber dan waktu atau `null`. Periksa juga `vehicle.isOdometerEstimated`. `activities` memuat hingga tiga aktivitas terbaru menurut hari WIB, waktu, lalu ID. Perjalanan dan servis mewakili perubahan odometer masing-masing. `lastService` memuat servis terakhir atau `null`. Data GPS hanya tersedia melalui detail perjalanan milik akun.

Untuk Beranda dan detail gunakan `components[].maintenance` dan `maintenanceSummary`. Tampilkan komponen mengikuti ID di `attentionIds`, `unknownIds`, dan `upcomingIds`. Jadwal berikutnya diurutkan menurut tanggal proyeksi. Komponen nonaktif dikeluarkan dari ketiga daftar.

| Kolom perawatan | Arti |
| --- | --- |
| `evidence` | `replacement` dari catatan penggantian, `manual` jika kedua acuan dikonfirmasi, `partial` jika hanya satu, atau `unknown` bila belum ada bukti. |
| `status` | Dahulukan `overdue` jika salah satu sisa negatif, kemudian `due` jika nol dan `soon` jika sisa interval yang diketahui paling banyak 30%. Selebihnya gunakan `unknown` bila acuan belum lengkap, atau `scheduled`. |
| `reason` | `distance`, `calendar`, `both`, atau `null` bila belum diketahui. |
| `remainingKm`, `remainingDays`, `targetKm`, `calendarDueDate` | Nilai yang belum diketahui dikirim sebagai `null`. Batas kalender memakai tanggal WIB. |
| `projectedDate` | Proyeksi terdekat berdasarkan pemakaian harian dan batas kalender yang tersedia. Nilai `null` jika tak cukup data atau batas telah tercapai. |
| `effectiveLifePct` | Persentase dari acuan yang diketahui. Nilai `null` jika tidak ada bukti. |

Kolom persentase lama di tingkat komponen masih tersedia bagi klien lama. Perhitungan ini memakai nilai awal internal untuk acuan yang belum dikonfirmasi.

| Nilai | Cara membaca |
| --- | --- |
| `lifeKmPct`, `lifeTimePct` | Persentase sisa interval jarak dan waktu sejak acuan servis |
| `effectiveLifePct` | Angka terendah dari kedua sisa interval, dibatasi 0–100 |
| `healthStatus` | Merah sampai 10%, kuning di atas 10% sampai 30%, hijau di atas 30%. Penentuan dilakukan sebelum pembulatan |
| `remainingKm`, `remainingDays` | Nilai negatif menandakan interval terlewati |
| `estimatedDueDate` | Tanggal WIB berdasarkan sisa waktu atau laju pemakaian, mana yang lebih cepat. Jika rata-rata jarak nol, sisa kalender berlaku selama batas jarak belum tercapai |

Contoh `POST /vehicles/:vehicleId/components` untuk komponen tambahan.

```json
{
  "customName": "Filter udara tambahan",
  "zoneKey": "cooling_intake",
  "kmInterval": 8000,
  "dayInterval": 365,
  "lastServiceOdo": 10000,
  "lastServiceDate": "2026-04-11"
}
```

Zona yang valid ialah `engine`, `cooling_intake`, `fluids_battery`, `wheels_brakes`, `transmission` dan `fuel`. Alternatifnya, gunakan `{"templateId":"<UUID preset>"}`. Untuk mengubah interval atau menonaktifkan komponen, gunakan `PATCH /vehicles/:vehicleId/components/:compId` dengan kolom terkait atau `{"isActive":false}`. Setelah ada riwayat penggantian, lakukan koreksi acuan melalui catatan servis. Penghapusan catatan akan menghitung ulang acuan dari riwayat yang tersisa.

## Odometer

`POST /vehicles/:vehicleId/odometer` menerima pembacaan absolut dalam kilometer dengan paling banyak dua angka desimal.

```json
{"odometerValue":12502.5,"expectedOdometer":12480.25,"source":"manual","forceOverride":false}
```

Jika perangkat lain mengubah pembacaan, `expectedOdometer` akan memicu HTTP 409 dengan `STALE_READING`. Muat ulang dasbor sebelum meninjau koreksi. Angka yang turun meminta konfirmasi `forceOverride` dan tetap tidak dapat melewati acuan servis atau komponen. `GET /vehicles/:vehicleId/odometer/logs?limit=100` memuat riwayat terbaru. Untuk halaman selanjutnya tambahkan `cursor` berisi ID baris terakhir.

Untuk Pro, `POST /vehicles/:vehicleId/odometer/ocr` menerima `{"imageBase64":"data:image/jpeg;base64,<data>"}`. Gunakan JPEG, PNG atau WebP maksimal 4 MiB. Setelah validasi dan pemeriksaan pemilik, server mengirim foto ke Google Cloud Vision menggunakan `GOOGLE_VISION_API_KEY`. Motiva tidak mengarsipkan foto. Batas saat ini 20 upaya per akun per hari WIB. Hasil `odometerValue` dengan `requiresConfirmation:true` masih berupa usulan. Setelah pengguna memeriksa angka, kirim pembacaan ke endpoint odometer dengan `source` bernilai `ocr`. Gunakan input manual saat pembacaan tidak tersedia.


## Tambah motor di preview

`GET /garage/setup` menyediakan katalog Indonesia yang tayang, opsi preset umum, draf terakhir akun dan status gate odometer. `GET /garage/setup?operationId=<uuid>` memeriksa satu operasi milik akun. Respons sukses yang pulih memuat `status: committed` dan `vehicleId`. Baca ulang daftar kendaraan sebelum menampilkan konfirmasi.

`POST /garage/setup` menerima aksi `draft`, `restart`, `review` dan `commit`. Perubahan draf memakai referensi `{draftId, revision}`. Draf hanya menyimpan jalur, langkah serta referensi katalog dan preset. Review mengikat intent yang sudah divalidasi ke `operationId`. Gunakan ID dan intent yang sama ketika status belum tercatat setelah timeout. Retry berlaku 24 jam, dan akses bukti commit berlaku 30 hari. Perubahan entri atau preset pabrikan perlu review ulang.

Pada DTO kendaraan, `odometer.status` dapat bernilai `known` atau `unknown`. `currentOdometer` dan `odometer.valueKm` berisi `null` saat belum diketahui. `POST /vehicles/:vehicleId/odometer` dengan `firstReading: true` dan `odometerValue` menetapkan pembacaan fisik pertama dengan delta nol. Server menahan servis dan trip numerik sebelum baseline. `RIDER_UNKNOWN_ODOMETER_ENABLED` mengendalikan pembuatan kendaraan baru dengan status ini.

## Arsip dan pemulihan

Daftar kendaraan default hanya memuat motor tersedia. `GET /vehicles?status=archived` memuat arsip, sedangkan `status=all` memuat keduanya. Histori servis, perjalanan dan odometer tetap dapat dibaca oleh pemilik. `GET /vehicles/:vehicleId/lifecycle` menampilkan status motor dan 50 entri pengingat terbaru.

Kirim `POST /vehicles/:vehicleId/lifecycle` dengan `Idempotency-Key` dan `revision` dari `lifecycleRevision`. Untuk `action: archive`, sertakan `wasActive` dan ID pengganti sesuai kebutuhan (`activeReplacementId`, `primaryReplacementId`). Untuk `action: restore`, sertakan pembacaan fisik `odometerValue`. Gunakan kembali kunci dan payload yang sama setelah respons hilang, kemudian baca ulang status. Pembacaan pemulihan memakai sumber `restore` dengan delta nol. Estimasi penambahan jarak tidak mengejar hari arsip, dan rata-rata jarak tetap tersedia untuk proyeksi.
