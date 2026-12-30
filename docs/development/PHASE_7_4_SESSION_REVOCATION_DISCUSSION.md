# Phase 7.4 · Kontrak pencabutan sesi asal dan uji dua tab

Altop menyetujui lock origin bersama `motiva-refresh`, perilaku reconnect, kontrak pencabutan dan skenario uji dua tab melalui E-02m–p. E-02q menetapkan preview anonim saat Web Locks tidak tersedia. [Decision log](DECISION_LOG.md) · [Fallback dan kesiapan](PHASE_7_4_READINESS_DISCUSSION.md) · [Reproduksi handler dan PostgreSQL](PHASE_7_4_SESSION_RACE_REVIEW.md)

## Kontrak yang disetujui

Tambahkan operasi pencabutan sesi asal secara aditif pada API v1, dengan kandidat `POST /api/v1/auth/session/revoke`. Endpoint lama dipertahankan selama coexistence. Operasi baru memverifikasi bearer yang masih berlaku dan mengambil pasangan akun serta sesi (sub, sid) dari klaim terverifikasi. Server menggunakan kredensial tersebut sebagai bukti keterikatan ke sesi asal meski sesi sudah dicabut. Pemeriksaan ini hanya berlaku untuk operasi pencabutan. Rute privat tetap menolak sesi yang sudah dicabut. Permintaan memakai pemeriksaan origin yang berlaku dan response private/no-store.

| Kondisi | Hasil yang diusulkan |
|---|---|
| Bukti valid dan sesi asal aktif | Cabut secara atomik. Balas 200 hanya setelah pencabutan tercatat. |
| Bukti masih valid dan sesi yang sama sudah dicabut atau kedaluwarsa | Balas 200 dengan hasil akhir yang sama. Pertahankan waktu pencabutan pertama. |
| Bukti kedaluwarsa, hilang, atau tidak dapat diikat ke sesi yang dikenali | Tolak dengan 401 generik. UI mempertahankan status belum terkonfirmasi. |
| Timeout, offline atau kegagalan server | Hasil belum terkonfirmasi. Percobaan manual dengan bukti sesi yang sama menghasilkan keadaan akhir yang sama jika server sudah sempat mencabutnya. |

ID operasi tambahan tidak diperlukan untuk perubahan satu arah ini. Target berasal dari bukti terverifikasi dan satu sesi hanya perlu dicabut sekali. Cookie refresh saat permintaan ulang tidak menentukan target. Operasi pencabutan mengabaikan cookie dan tidak mengirim `Set-Cookie`. Cookie yang masih menunjuk ke sesi tercabut akan ditolak saat refresh, lalu login eksplisit dapat menggantinya. Dengan demikian, respons pencabutan sesi A yang tiba setelah login sesi B tidak menghapus cookie B.

**Retry manual.** Tangkap bearer sesi asal sebelum membersihkan state UI. Pisahkan bukti itu dari adapter baca/tulis dan simpan hanya di memori operasi logout sampai ACK, kedaluwarsa atau halaman ditutup. Jika bukti hilang setelah reload, tampilkan bahwa pencabutan belum terkonfirmasi dan akhiri retry sesi asal dari tab itu. Penanda non-sensitif menahan bootstrap otomatis sebelum pengguna memilih masuk lagi.

## Rencana uji browser dua tab

Gunakan satu origin loopback, satu konteks Playwright dengan dua tab yang berbagi cookie, dan akun sintetis di PostgreSQL/PostGIS disposable. Jalankan kombinasi rider baru dengan rider baru, rider baru dengan `/`, serta klien legacy di `/workshop` dengan alur yang sesuai peran. Gunakan konteks terpisah untuk rider dan bengkel yang perlu menjalankan transaksi QR sebagai dua identitas sekaligus. Tahan atau lepaskan respons dengan kondisi yang ditentukan pengujian. Catat status HTTP, hasil baca privat, status UI dan perubahan sesi server tanpa mencatat nilai cookie atau token. Ulangi kasus coexistence relevan dengan worker legacy aktif.

| Skenario | Bukti lulus |
|---|---|
| Dua tab membuka app dan membutuhkan refresh bersamaan | Permintaan yang mengubah cookie tidak tumpang tindih. Kedua tab pulih ke sesi yang sama tanpa 401 akibat rotasi. |
| Logout ketika tab lain sedang refresh | Data pribadi langsung ditutup di kedua tab. Koordinasi lock menyelesaikan mutasi cookie sesuai urutan. Setelah ACK, akses dan refresh sesi asal ditolak. Respons lama tidak membuka kembali layar akun. |
| Respons logout hilang setelah commit | UI menunjukkan pencabutan belum terkonfirmasi. Reconnect saja menghasilkan nol request pencabutan. Retry manual yang sah mendapat ACK tanpa pencabutan ganda. |
| Logout offline, lalu tab pernah ditutup atau di-reload | Data akun tidak muncul kembali saat bootstrap. Tanpa bukti sesi asal, opsi retry yang bergantung pada bearer tidak tersedia. |
| Login sesi B sebelum retry atau respons sesi A selesai | Retry hanya dapat mencabut A. Cookie, cache dan akses B bertahan. Tab yang lama kembali aktif dan memvalidasi konteks sebelum menampilkan data. |
| Legacy, browser tanpa Web Locks dan profil kedua | Uji fallback secara terpisah. Profil kedua tetap dapat mengakses sesinya. Regresi login, portal bengkel, QR dan read-back histori tetap lulus. |

Browser dua tab untuk kontrak ini belum dijalankan. Bukti saat ini berasal dari handler dan transaksi PostgreSQL terisolasi, dengan hasil race tercatat pada dokumen reproduksi.
