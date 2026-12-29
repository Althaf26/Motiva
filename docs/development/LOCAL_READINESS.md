# Local Workspace Preflight — Phase 6.10

Tanggal 29 Desember 2026 (WIB). Pemeriksaan read-only dilakukan pada workspace `~/Motiva`. Ini inventory, bukan hasil audit Phase 7.1 atau runtime QA.

| Item | Status | Hasil / tindakan sebelum coding |
|---|---|---|
| Project root | READY | source/client/API/schema/tests tersedia; buka folder ini pada room lokal. Verifikasi kembali `pwd`. |
| Starter docs dan freeze | READY | Native final copied dan SHA verified, 654 ekspor png, 7 preview DS historis, 29 page index, 1.775 frame refs, 31 text styles, token asli. |
| Node | PRESENT | 24.14.0; memenuhi package engine >=22.14. Verifikasi room baru. |
| npm | PRESENT | 11.9.0; warning config npm lama terlihat; belum audit/install. |
| Dependencies | PRESENT | node_modules ada; resolve Next 16.5.3, React 19.2.6, TS 5.9.3, Prisma 6.19.0, jsdom 27.0.1; integrity/build belum diuji. |
| Git | BLOCKER sebelum perubahan kode | Binary 2.50.1; `git rev-parse --show-toplevel` gagal, tidak terdeteksi repo di root. Jangan init/clone/push sendiri; tentukan source repo, branch/stable snapshot dan backup. |
| Docker/Compose | NEED CHECK | docker/colima/podman tidak ditemukan pada PATH saat cek; status layanan/instalasi belum diverifikasi. Existing README juga menyediakan jalur PostgreSQL mandiri. |
| DB, Redis, worker | NOT VERIFIED | Tidak membaca nilai .env/DB URL, tidak connect/start/migrate/seed. Buat dev/test isolated, pastikan target. |
| .env / credentials | PRESENT, NOT READ | .env dan .env.example ada; tidak disalin, tidak diubah, tidak dimasukkan ke zip. Konfigurasi baru auth/maps perlu review. |
| FigCraft | LOCAL APP + BASELINE READY / MCP AUTH REQUIRED | /Applications/FigCraft.app ada, native/PNG tersedia. Read-only MCP inspect mengembalikan authentication required pada room ini; reconnect di room baru bila dibutuhkan. |
| Font | PARTIAL | DM Sans Regular/Bold dan license ada di project; Barlow Semi Condensed Bold belum ditemukan dalam asset project. Metadata final tersedia; verifikasi versi dan lisensi. |
| Browser QA | NEED CHECK | Playwright Python CLI ditemukan; paket Node playwright/@playwright/test/@axe-core/playwright tidak ter-resolve di project. Browser binaries, izin, device testing belum diuji. |
| Skills | PRESENT PATHS | ui-ux-pro-max, frontend-design, design-system, design-taste-frontend, token-efficiency terbaca di ~/.agents/skills; room baru harus memverifikasi skill catalog/access. Tidak menginstal atau mengubah skill. |
| Runtime | NOT RUN | Build, lint/typecheck, unit/HTTP/E2E, browser, GPS, maps/email, DB dan a11y belum diuji di fase ini. |
| Production release | BLOCKED | Lima backlog & 83 runtime belum ditutup. |

## Aman untuk awal Phase 7.1

Dari project root:

```sh
pwd
python3 docs/development/verify_starter.py
node -v
npm -v
git rev-parse --show-toplevel
command -v docker
```

Perintah atas bersifat inventory; bila tidak tersedia lapor, bukan install otomatis. Cek package.json, package-lock.json, next.config.mjs, tsconfig.json, skrip client/build, source hierarchy, docs API, schema dan test. Jangan membaca .env untuk tujuan dokumentasi; gunakan nama config di .env.example.

### Sebelum menjalankan aplikasi/tes

1. Konfirmasi repo Git sumber dan backup stable. Bila repo memang belum ada, diskusikan inisialisasi lokal dan policy file besar, ignore .env/.env.*, node_modules, output build, artefak sensitif. Baseline native ~42 MB: tentukan penyimpanan/LFS atau local artifact sesuai strategi; jangan commit otomatis.
2. Pastikan DB/Redis/dev worker bukan production, test database khusus dan isolasi data. Review `scripts/local.mjs`, `scripts/integration.mjs`, README dan compose; setup lama menulis .env bila belum ada, menjalankan migrasi/seed/demo, dan menyalakan container. Jangan menjalankannya sebagai inspeksi.
3. Pastikan fake/test email, maps fixture dan notification disabled. Jangan mengeluarkan biaya dari provider, tidak mengirim email/notif aktual, tidak menjalankan seed pada DB yang belum diidentifikasi.
4. Setelah persetujuan dan verifikasi environment, jalankan baseline commands secara bertahap; simpan actual output dan failing cases. Jalankan ulang nanti untuk implementasi, jangan menyamakan dengan skenario final.

| Script existing | Catatan |
|---|---|
| npm run typecheck | typecheck existing TS, audit apakah side-effect cache |
| npm test | unit tests + notify bridge test; inspeksi fixture sebelum run |
| npm run test:client | build legacy HTML dan jsdom tests; bukan E2E visual |
| npm run test:integration / test:http | TEST_DATABASE_URL khusus localhost; migrasi/seed fixture dapat terjadi |
| npm run build | prisma generate + client generation + Next build; verifikasi env |
| npm run dev | client generation + Next dev loopback; verifikasi DB/session config |
| npm run worker | worker dengan efek notifikasi; hanya sandbox setelah review |

Jangan jalankan perintah di tabel secara otomatis hanya karena membuka room baru. Gunakan user approval dan environment yang sesuai. Untuk audit read-only awal tidak diperlukan runtime server, dan keterbatasannya wajib dicantumkan dalam report.

## Skill stack V2

Tujuh skill staged lengkap dan hash terverifikasi: 6 upstream dan 1 custom. Akses write ke .agents ditolak pada room cloud; belum ada aktivasi otomatis/global. Lihat SKILL_USAGE.md dan jalankan verifier/aktivasi dari terminal lokal bila berizin. Tidak ada perubahan pada runtime dependencies.

## Local agent tools

Skills dipilih sesuai subtask: UI review `ui-ux-pro-max`; component visual `frontend-design`/design-system; anti-generic checks `design-taste-frontend`; efisiensi context `token-efficiency`. Tidak perlu menjalankan semua di audit. Gunakan FigCraft read-only dan browser local untuk verifikasi visual setelah server aman. Install dependency/extension/skill baru hanya setelah kebutuhan dan persetujuan jelas.
