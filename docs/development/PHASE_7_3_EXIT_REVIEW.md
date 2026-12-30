# Review exit gate Phase 7.3

**Fondasi DS V2 siap menjadi basis App Shell.** Altop menerima hasil exit gate teknis dan menyetujui masuk pembahasan Phase 7.4 melalui E-10i. Lima blocker rilis dan status skenario kanonik masih terbuka. [Roadmap](FRONTEND_ROADMAP.md#milestone-phase-73) · [Pembahasan Phase 7.4](PHASE_7_4_SESSION_CACHE_DISCUSSION.md) · [Backlog](../handoff/Motiva-Development-Backlog-V1.csv) · [Matriks](../handoff/Motiva-Handoff-Test-Matrix-V1.csv)

## Revisi dan bukti integrasi

| Revisi yang diuji | Hasil dari GitHub Actions |
|---|---|
| Baseline `dbd8bff`, workflow `79ebbbf` | Pembanding legacy lulus. [Run 52581136781](https://github.com/Althaf26/Motiva/actions/runs/52581136781) |
| Fondasi `4e6e8e7` | Gate baseline dan smoke fondasi lulus. [Run 52583402892](https://github.com/Althaf26/Motiva/actions/runs/52583402892) |
| Komponen `2e4ad54` | Build, typecheck, 45 operasi API, 46 unit, 3 DOM, 11 integrasi, 84 HTTP dan dua smoke browser lulus. Suite Node mencatat nol gagal dan nol skip. Source branch `42c58e9` hanya menambah dokumentasi dari revisi ini. [Run 52657354811](https://github.com/Althaf26/Motiva/actions/runs/52657354811) |

Log CI terakhir mengonfirmasi login rider, login `/workshop`, persetujuan QR lewat kode tempel, penyelesaian servis dan pembacaan ulang satu catatan menggunakan DB disposable. Smoke tersebut memblokir service worker. Bukti lokal sebelumnya menguji service worker aktif untuk perpindahan halaman dan form masuk bengkel. PWA terpasang dan cutover worker masih memerlukan rehearsal. [Bukti komponen](PHASE_7_3_COMPONENTS.md#integrasi) · [Bukti fondasi](PHASE_7_3_FOUNDATIONS.md#integrasi-dan-regresi-legacy)

## Design freeze dan exit gate

Build ulang checkout bersih `42c58e9` lewat `npm run build`, tanpa `.env`, di macOS arm64, Node 24.20.0 dan Next.js 16.5.3. Smoke `.github/scripts/foundations-smoke.cjs` lulus di Chromium 158.0.8127.18 pada build produksi. Browser memakai fixture preview dan profil terisolasi. Verifier freeze lulus untuk 671 artefak termasuk 654 PNG. SHA-256 native `d0d63665ecd9f9609c077d17db0e5b25474fba63dcc6d6166c669540571b157e`.

| Rujukan | Bukti dan kesimpulan |
|---|---|
| SC-10-06 · Brand, Foundations dan Core Components | Wordmark mengikuti tema, favicon resmi diverifikasi di paket fondasi. Seluruh 41 token dan 31 gaya teks sesuai ekspor. Sampel angka 44/50 terukur 189,125 px lokal dan 190 px di CI untuk frame 171842 (190 px). Perbandingan visual memakai PNG 01 dan 02 serta referensi brand 00. Preview menggabungkan dua halaman referensi, menambah pemilih tema, merespons lebar layar dan memakai fixture interaktif. Contoh pilihan dan navigasi di halaman 02 berada di luar paket yang disetujui. |
| SC-09-04/05 · DEV-QA-08 | Sistem merespons perubahan OS, preferensi bertahan saat reload, tab dan profil terisolasi sesuai kontrak, override perekaman direset saat ditutup. Minimum rasio pasangan teks fondasi 5,26:1 terang dan 6,65:1 gelap. Batas kontrol/fokus 3,49:1 dan 5,42:1. Pemeriksaan tambahan hover/pressed untuk empat varian tombol aktif memberi minimum 6,03:1. |
| SC-09-01/02/03/08 · DEV-QA-15 | Perbandingan visual dan smoke pada 320×568, 390×844, 568×320, 768×1024, 1024×768 dan 1440×900, dua tema. Halaman tanpa overflow horizontal, dialog terjangkau dan target kontrol minimal 44×44 px. Pemeriksaan tambahan 320×330 pada teks 200% dan jarak teks yang diperbesar menjaga gulir vertikal dialog dan Escape. |
| SC-09-06/07 · DEV-QA-16 | Tab dan panah pada tema, fokus email invalid, asosiasi pesan error, Batal/Escape, siklus Tab/Shift+Tab, pemulihan fokus, reset visibilitas kata sandi, serta transisi gagal → skeleton → kosong lulus. Dengan preferensi reduced motion, tidak ada animasi aktif pada bagian komponen. Pengumuman status oleh pembaca layar masih perlu pengujian manual. |

Tangkapan baru disimpan di folder bukti lokal `exit-review/`, termasuk `review-grid.png`, tangkapan tiap viewport dan `exit-320x330-{light,dark}.png`. [Sumber desain dan prioritas frame](DESIGN_REFERENCES.md) · [Tes fondasi](../../.github/scripts/foundations-smoke.cjs) · [Tes komponen](../../.github/scripts/components-smoke.cjs)

## Kesiapan Phase 7.4

App Shell dapat memakai token, tipografi, tema dan komponen dasar yang sudah diuji. Acuan layout adalah page 07 (174690) untuk sidebar desktop, bottom nav mobile dan paritas fungsi. Gunakan prefix coexistence dan sesi API v1 bersama sesuai ADR. E-02 masih mencatat detail rotasi dan pemulihan sesi, versi TanStack Query dan konfigurasi cache. Rinci kontrak tersebut sebelum mengerjakan bagian shell yang bergantung padanya, termasuk pergantian akun atau kendaraan, logout lintas tab, dan pembatasan cache per akun/kendaraan. [ADR coexistence dan sesi](ADR-E-02c-e-COEXISTENCE-RENDERING-SESSION.md) · [ADR state/cache](ADR-E-02f-i-STATE-CACHE-FORM-DS-V2.md) · [Decision log](DECISION_LOG.md)

Untuk acceptance produk, DEV-QA-08 masih memerlukan tema lintas rute, login ulang, resume, peta dan perekaman. DEV-QA-15 masih memerlukan keyboard virtual, safe area, browser zoom 400% dan fokus serta CTA di perangkat fisik. DEV-QA-16 masih memerlukan pembaca layar untuk error dan status asinkron, alur kritis lintas halaman, serta pengukuran kontras di seluruh state yang digunakan. Pengukuran exit ini memakai Chromium desktop. Pekerjaan QA tersebut tetap mengikuti gate masing-masing, termasuk syarat rilis untuk kelima blocker.
