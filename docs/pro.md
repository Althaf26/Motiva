# Pengelolaan Pro oleh operator

Jalankan perintah ini dari direktori proyek pada host operator dengan akses ke database yang dituju. Batasi akses terminal dan `DATABASE_URL` kepada operator yang berwenang. CLI hanya memproses UUID akun pengendara yang sudah terdaftar. Aktivasi bersifat administratif dan tidak memproses pembayaran.

Ganti UUID contoh dan waktu kedaluwarsa dengan data yang telah diverifikasi. Cantumkan waktu mendatang dalam ISO 8601 dengan zona waktu, misalnya `+07:00` untuk WIB atau `Z` untuk UTC. Perintah tanpa `--confirm` hanya menampilkan kondisi lama dan usulan baru dalam UTC.

```sh
npm run db:pro -- activate d8dd21d5-06e2-42e6-971e-8ee612014ffe --expires 2030-12-31T23:59:59+07:00
npm run db:pro -- revoke d8dd21d5-06e2-42e6-971e-8ee612014ffe
```

Periksa pratinjau, lalu ulangi satu perintah yang dipilih dengan menambahkan `--confirm` di akhir. Aktivasi menetapkan tanggal akhir baru secara langsung. Pencabutan mengubah paket ke `free` dan menghapus tanggal akhir. Jika data berubah selama operasi, ulangi pratinjau. Hak akses diperiksa kembali pada permintaan API berikutnya.
