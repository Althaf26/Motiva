# Motiva — Design References

## Sumber kanonik

Native baseline portable di `../../design/phase-6/frozen/Motiva-Wave-2-V1.figcraft`. SHA-256: `d0d63665ecd9f9609c077d17db0e5b25474fba63dcc6d6166c669540571b157e`. File ini **byte-identical** dengan baseline di folder ArtCraft dan arsip Wave 2. Bukan fork untuk diedit. Hash manifest asli ada di `../handoff/Motiva-Design-Freeze-V1.json`. Jika perlu redesign, buat revisi terpisah dengan persetujuan user.

Urutan otoritas saat menerjemahkan:
1. P0 transaction/reconciliation: page 10, ID 183316, Present 214709.
2. Wave 2 special states/transitions: page 11, ID 216451, Present 260391.
3. Visual: Design System V2 dan hi-fi tiap modul pada native yang sama.
4. Responsive layout: page 07, ID 174690. Accessibility page 08, ID 174691. Page 09 adalah hasil audit historis. Wireframe dan varian lama tidak mengubah flow final.

Di FigCraft pilih baseline lokal read-only (jangan menekan Save setelah perubahan). Pilih exact frame melalui ID; jangan membuat ulang screenshot sebagai desain. Jika MCP tidak dapat terhubung, cek PNG lokal dan native app. Jangan mengarang ukuran atau warna yang belum dapat dibaca.

## Page IDs (visual)

| Area | Page ID | Catatan |
|---|---:|---|
| Brand | 171767 | Switchback V2 |
| Foundations | 171768 | token, typography, spacing |
| Core Components | 171769 | primitives |
| Product Components | 171770 | domain UI |
| Patterns | 171771 | patterns |
| Component Guidelines | 171772 | penggunaan |
| Application Examples | 171773 | contoh penerapan |
| Beranda Everyday Care | 1 | hi-fi desktop frame 2, mobile frame 20 |
| Perawatan V2 Hi-fi | 4279 | list/detail/action/service/riwayat |
| Garasi Hi-fi | 26426 | desktop 26770, mobile 26840 |
| Perjalanan Hi-fi | 44542 | maps/manual/GPS |
| Pengingat Hi-fi | 78135 | notifications |
| Profil & Pengaturan Hi-fi | 97917 | grouped settings |
| Autentikasi & Onboarding Hi-fi | 119574 | auth dan onboard |
| Konteks motor | 141725 | layout reference; contract pages 10–11 |

Full page listing 29 pages: `../../design/phase-6/frozen/Page-Index.csv`. Page IDs berasal dari file asli. Untuk task implementasi, ambil exact frame states, tidak hanya nama halaman.

## Cari frame dan render

- `../handoff/Manifest.csv` = 355 state × 5 viewport (1.775 referensi frame), flow/aksi, skenario ID.
- `../handoff/Motiva-Route-Map-V1.csv` = usulan URL dan anchor UI 320/1440 serta rujukan API lama; route belum disetujui.
- `../../design/phase-6/frozen/Preview-Index.csv` = index semua 1.775 frame refs; kolom PNG kosong berarti perlu buka native. `evidence/png/<Frame_ID>.png` berisi 654 ekspor asli Wave 2 (sebagian frame di luar index juga termasuk). Trace/present/legacy/endlog di evidence; tidak mengklaim screenshot semua states.
- `ds-v2-reference/` = tujuh preview halaman DS V2 historis dan Panduan asli, **light stage**, visual/pola referensi saja. Theme/special-state final dari native Wave 2 + Tokens.json, bukan preview DS lama.

Contoh exact Wave 2 anchors untuk mulai memahami state (geometri/visual utama tetap hi-fi).

| Area/state | 320 px | 390 px | 1440 px |
|---|---:|---:|---:|
| Masuk/login | 216452 | 216999 | 218707 |
| Welcome | 216796 | 217343 | 219095 |
| Beranda/home | 226923 | 228067 | 231615 |
| Perawatan/care | 233445 | 235235 | 240829 |
| Garasi/garage | 226883 | 228027 | 231569 |
| Katalog/varian | 219462 | 220912 | 225436 |
| Perjalanan/trip | 242105 | 243671 | 248525 |
| GPS review | 242954 | 244520 | 249464 |
| Pengingat/all | 250561 | 251669 | 255132 |
| Profil/profile | 216847 | 217394 | 219154 |
| Theme | 256009 | 256606 | 258460 |
| Beranda dark | 256045 | 256642 | 258502 |

## Tokens, font dan asset

- `../handoff/Tokens.json` = variabel semantic final Motiva · Interface, mode Light dan Dark, angka dimensi numerik. System mengikuti OS di runtime. Jangan salin nilai Light dari DS V1/DS tahap sebelum dark.
- `../../design/phase-6/frozen/Typography.json` = ekstraksi 31 text styles dari native frozen, bukan token baru. DM Sans Regular/Bold UI/headings, Barlow Semi Condensed Bold untuk Numbers/23, 38, 40, 44, 48 sesuai style. Metadata font: Barlow Semi Condensed Bold Version 1.408; DM Sans Version 4.004. Font yang dipakai browser harus diverifikasi, metadata FigCraft belum berarti file web-font ter-bundle.
- `../../brand/motiva-v2/` = Switchback V2 official: logo/wordmark light & dark, SVG, favicon, app icon/maskable; gunakan path asli. `../../design-system/assets/` terdapat DM Sans regular/bold + license; versi dan satuan font perlu dicocokkan terhadap design. Barlow web asset belum ditemukan pada project, wajib resolve saat 7.3; jangan memakai font lain diam-diam.
- Grafik tetap satu tone (status semantik berbeda sesuai kebutuhan). Kontras desain yang telah diukur ada di `../handoff/Kontras.csv` (bukan klaim AA runtime).
- Foto motor contoh prototipe belum merupakan katalog resmi; provenance wajib. `../handoff/Motiva-Catalog-Provenance-Template.csv` adalah template kosong. Gunakan fallback jika belum terverifikasi.

## FigCraft MCP workflow untuk room baru

1. Pastikan aplikasi FigCraft lokal terbuka dengan native file frozen, plugin/MCP terhubung ke room tersebut. Uji perintah read-only inspect_document depth kecil, cek nama/path/page dan dirty flag; jangan edit.
2. Cari page dan frame dari index. Baca hierarchy/dimensi/typography/interaction menggunakan tools read-only. Gunakan screenshot frame/PNG untuk review visual.
3. Bila auth/connection required, reconnect melalui app/plugin sesuai akses yang tersedia. Tidak menyimpan token/credential dalam project. Phase 6.10 probe mengalami `authentication required`, jadi belum terbukti online untuk room baru.
4. Fallback: native file + PNG + token + index. Jika detail tidak tersedia, catat blocker dan minta visual/akses; jangan mengganti UI berdasarkan dugaan.

Revisi desain hanya dengan feature/issue ID, alasan, approval, versi freeze baru dan audit dampak. Jangan menjalankan command mutasi pada freeze.
