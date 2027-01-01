# Review exit gate Phase 7.5

**Kedua paket dan uji ulang E-12j lulus CI dengan provider tiruan. Penutupan exit gate teknis menunggu keputusan Altop.** Altop menerima hasil untuk masuk review melalui E-12i. Source aplikasi pada review awal adalah `ee0546b` dan revisi perbaikan yang diuji adalah `8b8f172`. Remote `main` masih `dbd8bff`. [Decision log](DECISION_LOG.md) · [Bukti paket Google dan klaim](PHASE_7_5_AUTH_ONBOARDING_AUDIT.md#bukti-implementasi-paket-google-dan-klaim)

## Bukti yang diperiksa

| Area | Hasil review |
|---|---|
| Email/password dan verifikasi (SC-01-01/03/04/05) | CI `8f70b7a` lulus dan rangkaian ini dijalankan ulang pada `ee0546b`. Smoke meliputi registrasi pending, verifikasi dari perangkat lain, permintaan bersamaan, kedaluwarsa, penggantian email, retry Resend tiruan, reset dan pencabutan sesi. [CI paket pertama](https://github.com/Althaf26/Motiva/actions/runs/53052288240) · [Smoke email](../../.github/scripts/rider-email-smoke.cjs) |
| Google dan klaim (SC-01-02, bagian terkait SC-01-03/04/05) | CI lulus dengan JWKS dan pemilih Google tiruan, Resend loopback, adaptor WhatsApp tiruan dan PostGIS disposable. Skema uji membuktikan `sub` tertaut membuka akun lama, klaim dari dua tab selesai sekali, bukti dari browser lain ditolak untuk klaim majemuk, dan konflik menjaga akun asal. Klaim mempertahankan peran, kepemilikan bengkel, ID kendaraan dan histori servis pada fixture. [CI paket Google](https://github.com/Althaf26/Motiva/actions/runs/53105771781) · [Smoke identitas](../../.github/scripts/rider-identity-smoke.cjs) |
| Sesi dan `/workshop` | Log `ee0546b` menunjukkan login OTP rider dan bengkel, persetujuan QR, konfirmasi servis dan baca ulang satu catatan. Smoke sesi mencakup rotasi lintas tab, logout yang kehilangan respons serta retry manual. Tes kehilangan respons tersebut menjalankan logout, sedangkan tes klaim menjalankan konfirmasi paralel dan replay. |
| Onboarding dan DS V2 (SC-01-06, SC-09-06) | Bukti paket mencakup Motor pertama sesudah aktivasi, Nanti saja setelah reload, Beranda kosong dan CTA Garasi legacy. Bukti viewport dan keyboard lokal terbatas pada kontrol yang diperiksa. Resume di tengah wizard dan pemulihan draf saat sesi habis (SC-08-07) menunggu integrasi wizard. Reauth untuk penghapusan akun (SC-01-07) mengikuti Phase 7.11. |

Build, typecheck, 50 operasi API, unit, DOM legacy, integrasi PostGIS, HTTP dan smoke Chromium lulus pada run terakhir. `python3 docs/development/verify_starter.py` memverifikasi 671 artefak dan 654 PNG. Hasil desain, matriks runtime dan lima blocker rilis tetap mengikuti sumber kanonik. [Matriks uji](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Backlog](../handoff/Motiva-Development-Backlog-V1.csv)

## Temuan exit gate pada review awal

1. **Pemuatan Google tetap tampil saat SDK gagal.** Pada `ee0546b` di Chrome 159.0.8154.113, gunakan fixture `start` untuk membuka pemilih lalu blokir permintaan skrip GIS. Di 320×568 dan 1440×900, alert *Google Sign-In belum tersedia* dan status *Memuat pilihan masuk Google…* muncul bersamaan. Tombol Batal tetap mengembalikan pilihan metode. Acceptance perbaikan adalah status loading berhenti saat gagal, error tampil dengan jalur retry atau metode alternatif, dan tidak ada pembuatan akun maupun sesi. Kaitkan ke SC-01-02 dan SC-09-06. [Kontrol Google](../../src/rider/auth/GoogleButton.tsx#L41)
2. **Klaim kehilangan respons setelah commit belum punya bukti browser.** Uji dua tab dan replay lulus. Simulasikan commit yang sukses, putuskan respons setelah server menyimpan, lalu verifikasi bahwa pemeriksaan status menampilkan hasil sebelumnya tanpa membuat akun, sesi atau pengaitan tambahan. Cakupan ini mengikuti acceptance paket dan terpisah dari simulasi kehilangan respons logout. [Smoke klaim dua tab](../../.github/scripts/rider-identity-smoke.cjs#L103) · [Kontrak paket](PHASE_7_5_AUTH_ONBOARDING_AUDIT.md#scope-dan-acceptance-paket-google-dan-klaim-akun-lama)

## Uji ulang E-12j

- Google SDK diblokir di Chrome 159.0.8154.113. Uji regresi gagal pada kode awal karena status loading masih terlihat. Pada revisi perbaikan, 320×568 dan 1440×900 menampilkan pesan gagal tanpa status loading, dan Batal mengembalikan pilihan metode. Smoke CI mengulang kegagalan SDK, memeriksa jumlah akun dan sesi, lalu menguji Google Sign-In tiruan setelah SDK tersedia.
- Smoke klaim menjalankan `commit` pengaitan Google melalui server, membaca respons sukses, lalu memutus respons sebelum sampai ke browser. Browser melakukan tepat satu pemeriksaan status untuk ID klaim yang sama dan menampilkan hasil tersimpan. Jumlah akun, sesi dan pengaitan tetap sama saat replay. Uji klaim email dari dua tab tetap lulus. [Smoke identitas](../../.github/scripts/rider-identity-smoke.cjs)
- [GitHub Actions 53108986630](https://github.com/Althaf26/Motiva/actions/runs/53108986630) lulus pada `8b8f172`. Build, typecheck, 54 unit, DOM legacy, integrasi PostGIS, HTTP dan Chromium lulus. Regresi `/workshop` mengulang login OTP, persetujuan QR serta baca ulang tepat satu catatan servis.

## Provider nyata · NOT RUN

| Provider | Bukti staging yang masih dibutuhkan |
|---|---|
| Google Identity Services | Konfigurasi origin HTTPS dan client ID staging, alur pemilih/consent asli pada browser yang didukung, pembatalan popup, lalu akun baru dan kembali dengan JWKS resmi. Verifikasi respons saat script atau popup diblokir. [Setup GIS](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) |
| Resend | Sender/domain terverifikasi, status diterima provider dan diterima mailbox, tautan aktual untuk verifikasi, reset dan klaim, serta perilaku retry dan bounce. Jalankan ke mailbox uji yang diizinkan. [Send email](https://resend.com/docs/api-reference/emails/send-email) · [Domain Resend](https://resend.com/docs/dashboard/domains/introduction) |
| WhatsApp legacy | Adaptor dan template yang disetujui, penerimaan OTP pada nomor uji yang diizinkan, serta kegagalan pengiriman, kedaluwarsa, kirim ulang manual dan regresi login bengkel. [Kontrak adaptor](../auth.md#adaptor-untuk-email-dan-whatsapp) |

Review ini menggunakan log dan fixture. Akses konfigurasi aktif, pengiriman provider, perangkat fisik, keyboard virtual, pembaca layar dan signoff rilis masih terbuka.

## Kesiapan Phase 7.6

- **Siap untuk pembahasan kontrak.** Identitas stabil, sesi bersama, keputusan skip, dan jalur sementara ke Garasi legacy punya bukti. Phase 7.6 akan menyambungkan onboarding dan Garasi ke wizard kanonik yang sama. Tetapkan kontrak draf server per akun, retensi tujuh hari (E-12c), pemulihan saat sesi habis dan satu pembuatan kendaraan setelah konfirmasi. [Peta rute](../handoff/Motiva-Route-Map-V1.csv) · [Retensi draf](PHASE_7_5_AUTH_ONBOARDING_AUDIT.md#retensi-draf-dan-tujuan-cta--e-12c)
- **Implementasi menunggu gate berikutnya.** Untuk Garasi, sepakati scope katalog pasar Indonesia dan sumber per tahun/varian, asal dan hak pakai foto, fallback manual serta versi preset. E-08 dan DEV-QA-11/20 masih terbuka. Siapkan ruang lingkup pertama dengan SC-02-01, acceptance resume SC-01-06/SC-08-07 dan isolasi akun. Temuan auth di atas sudah lulus uji ulang. Penutupan exit gate teknis tetap menunggu keputusan Altop. Provider nyata tetap menjadi prasyarat sebelum rilis atau cutover. [Roadmap](FRONTEND_ROADMAP.md) · [Keputusan terbuka](DECISION_LOG.md#pending-decisions--engineering-proposals)
