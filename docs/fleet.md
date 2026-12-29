# Ringkasan perawatan beberapa motor

Pengendara dengan paket Pro aktif dapat meminta `GET /api/v1/fleet/overview?days=7&limit=10` menggunakan token aksesnya. Layanan membaca motor milik pengendara yang sedang masuk. Permintaan tidak menerima ID pengguna, ID organisasi, atau ID kendaraan lain.

| Parameter opsional | Nilai | Fungsi |
|---|---|---|
| `days` | Bilangan bulat 0–365, bawaan 7 | Batas prediksi dari hari ini dalam WIB, termasuk tanggal akhir. Nilai 0 mencakup komponen yang diperkirakan jatuh tempo hari ini atau sudah lewat. |
| `limit` | Bilangan bulat 1–100, bawaan 10 | Batas jumlah entri untuk masing-masing daftar prioritas dan jatuh tempo. Hitungan keseluruhan tetap mencakup semua komponen aktif. |

Bagian `data` berisi tanggal acuan `asOf`, batas `dueThrough`, jumlah motor `vehicleCount`, jumlah komponen aktif `componentCount`, jumlah komponen per status `counts` (merah, kuning, hijau), dan jumlah yang diperkirakan jatuh tempo hingga batas tersebut `dueCount`.

- `vehicles` memuat ID dan nama panggilan tiap motor, jumlah komponen aktif, hitungan per status, status komponen terburuk, prediksi tanggal terdekat, dan jumlah yang jatuh tempo dalam rentang. Motor tanpa komponen aktif tetap tercantum dengan status dan prediksi tanggal bernilai `null`.
- `priorities` mengurutkan komponen aktif dari sisa umur efektif terendah. Jika nilainya sama, tanggal jatuh tempo terdekat mendapat prioritas. Daftar juga dapat memuat komponen hijau.
- `upcoming` mengurutkan komponen dalam rentang tanggal menurut prediksi jatuh tempo terdekat, lalu sisa umur efektif terendah. Satu komponen dapat muncul di kedua daftar. Gunakan `vehicleId` untuk mencocokkan setiap entri dengan motor dalam `vehicles`.

Semua status dan prediksi menggunakan perhitungan yang sama dengan dasbor per motor. Tanggal prediksi komponen yang sudah melewati ambang jatuh tempo dibatasi pada hari ini. Data lokasi, alamat, pelat, rincian perjalanan, catatan servis, dan kontak pengguna tidak dikirim.

Akses ini hanya untuk membaca data perawatan milik satu akun. Fitur belum mencakup layar khusus armada, akun organisasi, berbagi kendaraan, pembagian tugas, atau pengelolaan pengemudi. Token tidak sah menghasilkan HTTP 401. Peran selain pengendara atau paket Pro yang tidak aktif menghasilkan HTTP 403. Parameter tambahan atau di luar batas menghasilkan HTTP 422.
