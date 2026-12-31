# Review exit gate Phase 7.4

**Temuan fokus yang menahan exit gate sudah lulus uji ulang.** Review awal menemukan kontrol yang tertutup bottom nav. Perbaikan E-10n sudah lulus lokal dan CI pada ketiga konfigurasi. Hasil ini siap ditinjau Altop untuk penutupan teknis Phase 7.4. [Definition of Done dan roadmap](FRONTEND_ROADMAP.md#definition-of-done-per-task)

## Bukti yang diverifikasi

| Area | Bukti |
|---|---|
| Sesi dan coexistence | Run 52661148798 lulus pada `e253f47`. Run App Shell mengulang refresh/logout dua tab, kehilangan respons logout, retry manual, reconnect tanpa retry otomatis, fallback anonim dan pemeriksaan worker legacy. [CI sesi](https://github.com/Althaf26/Motiva/actions/runs/52661148798) |
| Shell, konteks dan cache baca | Run 53047529423 lulus pada `8cea2a3`. Build, typecheck, 46 operasi API, 50 unit, 3 DOM, 11 integrasi DB dan 84 HTTP. Browser menguji Back/Forward, reuse cache fresh, satu refetch stale, A → B → A, deep link tidak valid, nol penulisan kendaraan dan isolasi sesi. Cold offline recovery dan 404 disimulasikan dalam browser. [CI App Shell](https://github.com/Althaf26/Motiva/actions/runs/53047529423) |
| Portal bengkel | Log CI terakhir mengonfirmasi login bengkel, persetujuan QR oleh rider, penyelesaian servis, dan pembacaan ulang tepat satu catatan. [Bukti pengujian paket](PHASE_7_4_APP_SHELL_IMPLEMENTATION.md#integrasi-github-actions) |
| Revisi dan integritas | Saat review awal, branch remote menunjuk `544f361`, dengan perubahan dokumen saja sejak revisi aplikasi yang diuji `8cea2a3`. Remote `main` tetap di `dbd8bff`. `verify_starter.py` lulus untuk 671 artefak termasuk 654 PNG. Native SHA-256 `d0d63665ecd9f9609c077d17db0e5b25474fba63dcc6d6166c669540571b157e`. |

## Kesesuaian App Shell dengan freeze

Pemeriksaan memakai page 07 (174690), frame Beranda 226923/231615, frame gelap 256642, dan Garasi 228027. Pola shell sesuai untuk lingkup preview. Sidebar desktop menampilkan enam tujuan. Bottom nav mobile memuat Beranda, Perawatan, Perjalanan dan Garasi. Pengingat dan Profil tersedia dari Beranda. Preview memakai DS V2, Switchback V2, serta status aktif yang terlihat. Pada enam viewport yang diuji, menu memenuhi target 44×44 px dan dokumen tidak mengalami overflow horizontal.

Preview menggunakan select native untuk pemilihan konteks, teks status perawatan yang lebih ringkas, serta kontrol sesi. Frame produk menunjukkan aksi Catat servis, Perbarui odometer dan Tambah motor. Implementasi aksi tersebut mengikuti paket fitur terkait. Paritas tampilan dan fungsi halaman produk secara penuh masih terbuka. [Referensi desain](DESIGN_REFERENCES.md) · [Scope paket](PHASE_7_4_NAVIGATION_VEHICLE_CACHE_DISCUSSION.md)

### Temuan baru · fokus tertutup bottom nav

Pengujian ulang Chromium 158.0.8127.18 pada build produksi terisolasi memakai fixture autentikasi, daftar dan dashboard. Buka Beranda, lalu tekan Tab berurutan dari awal halaman. Ukur posisi kontrol yang sedang fokus terhadap batas atas bottom nav yang fixed. Tangkapan ada di direktori bukti lokal `app-shell/exit-review/`.

| Viewport | Hasil aktual |
|---|---|
| 320×568 terang | Fokus Semua pengingat dan Profil tertutup. Batas bawah kontrol di y=553, sedangkan bottom nav mulai y=494. |
| 568×320 gelap | Fokus Status sesi dan Keluar tertutup. Batas bawah kontrol di y=320, sedangkan bottom nav mulai y=263. |
| 320×330 gelap, teks CSS 200% dan jarak teks diperbesar | Sebagian batas fokus pemilih kendaraan dan fokus Semua pengingat, Profil serta Keluar masuk area bottom nav. Cek ini memakai pembesaran teks CSS. |
| 390×844, 768×1024, 1024×768, 1440×900 | Urutan Tab yang diuji tidak menemukan kontrol tertutup bottom nav. |

CI sebelumnya memeriksa `:focus-visible` pada tautan navigasi. Temuan baru muncul ketika Tab bergerak dari navigasi ke konten dan aksi sesi. Acceptance perbaikan adalah seluruh kontrol berfokus terlihat dan dapat diaktifkan lewat keyboard di ketiga viewport yang gagal, termasuk saat Tab dan Shift+Tab melewati batas antara konten dan navigasi. Temuan merujuk SC-09-06 serta DEV-QA-15/16. [Matriks kanonik](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) · [Backlog kanonik](../handoff/Motiva-Development-Backlog-V1.csv)

### Uji ulang perbaikan · E-10n

App Shell mengukur tinggi aktual bottom nav, termasuk padding safe area yang dilaporkan browser. Tinggi ini menentukan ruang gulir untuk fokus dan ruang kosong setelah konten pada mode mobile. [Implementasi](../../src/rider/app/AppShell.tsx) · [Aturan scroll](../../src/rider/app/app-shell.module.css)

Tes regresi gagal pada kode lama di 320×568. Pada build produksi terisolasi `76fe815`, Chromium lokal 158.0.8127.18 lulus untuk Tab dan Shift+Tab pada 320×568 terang, 568×320 gelap, serta 320×330 gelap dengan teks CSS 200% dan jarak teks diperbesar. Setiap arah memeriksa lima kontrol: Kendaraan aktif, Semua pengingat, Profil, Status sesi dan Keluar. Kontrol yang berfokus berada di atas bottom nav dan status fokus terlihat. Build, typecheck, 50 tes unit, 3 tes DOM, 46 operasi API dan verifier freeze juga lulus. Tangkapan ada di direktori bukti lokal `app-shell/exit-review/fixed/`. [Tes fokus](../../.github/scripts/app-shell-focus.cjs)

[CI 53048694765](https://github.com/Althaf26/Motiva/actions/runs/53048694765) lulus pada `76fe815`, dengan Chromium 145.0.7632.6 dan PostgreSQL/PostGIS disposable. Ketiga konfigurasi fokus lulus dalam kedua arah. Smoke `/workshop` mengonfirmasi login, persetujuan QR dan pembacaan ulang tepat satu catatan servis. Gate juga meluluskan 50 unit, 3 DOM, 11 integrasi DB, 84 HTTP, smoke sesi dua tab serta App Shell.

## Kesiapan Phase 7.5

- **Siap membahas kontrak.** Pengelola sesi bersama, isolasi cache, DS V2 dan coexistence sudah punya bukti teknis. Mulai audit Phase 7.5 dari frame Masuk 216452/216999/218707 dan Welcome 216796/217343/219095, serta acceptance SC-01-01 sampai SC-01-06 yang relevan.
- **Gap autentikasi harus dipetakan sebelum coding.** API saat ini menyediakan OTP email/WhatsApp legacy, Google, refresh, logout dan pencabutan sesi. Schema punya kolom `passwordHash`, tetapi rute login/registrasi password, verifikasi email dan reset password versi rider belum tersedia di daftar rute. Tetapkan kontrak pengiriman verifikasi/recovery, kebijakan penghubungan identitas agar akun lama tidak ganda, serta transisi OTP legacy sebelum mengerjakan alur yang bergantung padanya. Google legacy sudah memiliki aturan linking, sehingga penyelarasan perlu memeriksa perilaku tersebut. [API auth legacy](../auth.md) · [Login Google legacy](../../src/lib/auth-login.ts)
- **Onboarding progresif.** Rinci skip, resume dan akun tanpa kendaraan. Pisahkan kesiapan onboarding dari wizard katalog serta tambah motor lengkap yang memiliki gate di Phase 7.6. Tentukan bukti fixture email/Google tanpa pengiriman nyata, regresi `/workshop`, dan perilaku saat sesi berakhir di tengah form.

Review ini menambah bukti lokal dan tidak mengubah status matriks atau backlog. Perangkat fisik, keyboard virtual, pembaca layar, browser zoom 400%, perpindahan worker saat cutover dan signoff rilis tetap mengikuti gate masing-masing.
