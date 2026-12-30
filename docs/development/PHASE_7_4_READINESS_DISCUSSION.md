# Phase 7.4 · Fallback Web Locks dan kesiapan implementasi

Kontrak pencabutan sesi asal dan skenario uji browser dua tab disetujui melalui E-02o–p. Altop menyetujui fallback preview anonim dan lingkup paket pertama melalui E-02q dan E-10j. Batas rute dan acceptance masih dibahas. [Decision log](DECISION_LOG.md) · [Pembahasan paket pertama](PHASE_7_4_FIRST_PACKAGE_DISCUSSION.md)

## Fallback preview yang disetujui

Periksa konteks aman dan ketersediaan `navigator.locks.request` saat masuk shell. Web Locks memberi eksklusi antar konteks yang mengikuti lock pada origin yang sama. BroadcastChannel hanya membawa pemberitahuan. Status di localStorage juga tidak menyediakan akuisisi atomik. Menutup tab lain secara manual tidak membuktikan bahwa tab lama atau konteks lain telah berhenti mengubah cookie. [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) · [Broadcast Channel](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API)

| Kondisi | Usulan |
|---|---|
| Web Locks tersedia | Gunakan lock bersama `motiva-refresh` pada operasi yang mengubah cookie. Jika lock harus ditunggu, tampilkan status yang tepat. Jika lock gagal, tahan operasi dan beri aksi coba lagi. |
| Web Locks tidak tersedia | Shell preview tampil anonim dengan penjelasan dan tautan ke rider legacy. Shell baru menahan pemulihan sesi dan login yang menerbitkan cookie. `/workshop` tetap menjadi pintu masuk portal legacy. Coexistence sesi rider baru dibatasi untuk konteks yang mendukung lock. |
| Tab yang sudah terautentikasi kehilangan kemampuan koordinasi | Hentikan operasi yang mengubah cookie. Untuk logout eksplisit, pencabutan sesi asal yang tidak mengubah cookie masih dapat berjalan dengan bukti sah, sesuai E-02o. Jika bukti atau koneksi hilang, pertahankan status belum terkonfirmasi. |
| Browser tanpa Web Locks menjadi target wajib rider baru | Rancang pengganti dengan jaminan yang bisa diuji untuk operasi lintas tab dan respons cookie terlambat. Mekanisme server yang hanya menserialkan transaksi DB belum menjamin browser menerapkan respons `Set-Cookie` dalam urutan yang sama. |

Trade-off fallback ini adalah cakupan preview lebih kecil. Legacy saat ini memakai refresh langsung saat lock tidak tersedia. Jalur tersebut mempertahankan akses yang ada dengan batas koordinasi yang sudah diketahui. Uji fallback dalam konteks dengan Web Locks dinonaktifkan. Periksa bahwa dua tab shell tetap anonim dan tidak mengirim refresh atau login pembentuk cookie. Verifikasi tautan legacy, portal bengkel, kegagalan lock saat runtime dan kondisi reconnect tanpa retry logout otomatis. [Refresh legacy](../../client/model.js)

## Kriteria kesiapan implementasi

| Kriteria | Status dan bukti yang diperlukan |
|---|---|
| Handoff desain | Exit gate teknis Phase 7.3 diterima. Pakai page 07 (174690) untuk sidebar desktop dan bottom nav mobile, serta DS V2 untuk kontrol, tema dan state. Tentukan frame per rute sebelum implementasi bagian itu. |
| Kontrak sesi dan isolasi | E-02j–q disetujui. Saat merinci paket, konfirmasi kontrak API v1 dan cakupan perubahan bersama pada klien rider lama serta portal. |
| Ruang lingkup paket | E-10j menetapkan sesi, coexistence dan shell anonim sebagai paket pertama. Rute dan acceptance ada di dokumen pembahasan paket. Pin versi TanStack Query sebelum paket cache. Gunakan pengukuran untuk menentukan freshness per resource. |
| Lingkungan dan verifikasi | GitHub Actions Ubuntu x64 dan DB disposable sudah terbukti pada Phase 7.3. Siapkan akun sintetis dan rencana bukti per skenario. Uji dua tab mencakup ACK pencabutan, cookie B, cache, kondisi tanpa lock dan regresi `/workshop`. Hasil lulusnya menjadi syarat review paket. |
| Otorisasi | Altop sudah menyetujui masuk pembahasan Phase 7.4. Eksekusi paket menunggu persetujuan eksplisit dan tetap berada dalam coexistence satu origin sesuai ADR. |

Rujukan acceptance awal mencakup SC-03-01, SC-08-01/04/07 dan SC-09-01. QA pada perangkat fisik, keyboard virtual dan pembaca layar tetap diperlukan menurut cakupan kanonik. [Roadmap](FRONTEND_ROADMAP.md) · [Referensi desain](DESIGN_REFERENCES.md) · [Matriks skenario](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)
