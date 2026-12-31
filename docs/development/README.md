# Motiva Frontend Development Starter Kit V2

Paket sesi Phase 7.4 lulus CI. Lihat [bukti paket sesi](PHASE_7_4_SESSION_IMPLEMENTATION.md), [pembahasan navigasi, kendaraan dan cache](PHASE_7_4_NAVIGATION_VEHICLE_CACHE_DISCUSSION.md) dan [roadmap](FRONTEND_ROADMAP.md). Catatan persiapan di bawah merekam kondisi Phase 6.10. Untuk room Codex lokal, pilih folder project Motiva.

## Read order

| Step | Dokumen kanonik | Kegunaan |
|---|---|---|
| 1 | [../../AGENTS.md](../../AGENTS.md) | Instruksi agent |
| 2 | [../../PROJECT_CONTEXT.md](../../PROJECT_CONTEXT.md) | Product + locked design context |
| 3 | [SESSION_BOOTSTRAP.md](SESSION_BOOTSTRAP.md) | Prompt siap paste untuk room baru |
| 4 | [LOCAL_READINESS.md](LOCAL_READINESS.md) | Preflight tooling/environment, blocker |
| 5 | [FRONTEND_ROADMAP.md](FRONTEND_ROADMAP.md) | Tahapan dan gate persetujuan |
| 6 | [DESIGN_REFERENCES.md](DESIGN_REFERENCES.md) | Baseline lokal, page/frame ID, token, aset |
| 7 | [TECHNICAL_CONSTRAINTS.md](TECHNICAL_CONSTRAINTS.md) | Integration boundaries, state, security, QA |
| 8 | [DECISION_LOG.md](DECISION_LOG.md) | Locked vs pending vs proposed |
| 9 | [PHASE_7_1_AUDIT_TEMPLATE.md](PHASE_7_1_AUDIT_TEMPLATE.md) | Output audit yang harus dihasilkan |
| 10 | [../handoff/Motiva-Developer-Handoff-V1.md](../handoff/Motiva-Developer-Handoff-V1.md) | Contract detail |
| 11 | [../handoff/Motiva-Development-Backlog-V1.csv](../handoff/Motiva-Development-Backlog-V1.csv) | DEVELOPMENT_BACKLOG (satu sumber status) |
| 12 | [../handoff/Motiva-Handoff-Test-Matrix-V1.csv](../handoff/Motiva-Handoff-Test-Matrix-V1.csv) | QA_TEST_MATRIX (satu sumber status) |

Baca index dan konteks dulu; buka file detail berdasarkan modul, bukan memasukkan semua 654 PNG dan seluruh matrix ke konteks sekaligus. Jangan buat duplikat backlog/QA matrix untuk nama lain. Salinan asli Wave 2 Retest di handoff immutable sebagai bukti historis.

## Skills V2

Tujuh skill sudah tersedia sebagai folder staged, bukan auto-discovery terverifikasi. Baca [SKILL_USAGE.md](SKILL_USAGE.md) dan jalankan `python3 docs/development/activate_skills.py` untuk memeriksa hash. Aktivasi opsional oleh user di terminal lokal (lihat panduan).

## Quick preflight (read-only)

Dari root Motiva:

```sh
pwd
python3 docs/development/verify_starter.py
python3 docs/development/activate_skills.py
git rev-parse --show-toplevel
node -v
npm -v
```

Verifier memeriksa integritas snapshot freeze, referensi frame/evidence, link dokumen dan kondisi status handoff awal; tidak membaca .env, tidak mengakses DB, tidak mengubah source. Setelah mulai mengubah backlog/matrix pada fase development, pemeriksaan status awal dapat melaporkan bahwa snapshot telah berevolusi; jangan reset pekerjaan untuk memuaskannya, gunakan jejak perubahan.

## Struktur aktual yang ditambahkan

- Root: AGENTS.md, PROJECT_CONTEXT.md.
- docs/development/: seluruh starter, preflight dan template.
- docs/handoff/: 13 file handoff Phase 6.9.5.5 asli (tidak diubah).
- design/phase-6/frozen/: native FigCraft checksum verified, 654 PNG evidence, 7 preview DS V2 historis, index page/frame, typography metadata dan checksum.
- brand/motiva-v2/: aset brand existing.
- design-system/: artefak desain lama yang perlu cross-check; jangan diperlakukan sebagai DS V2 final.

Full starter zip untuk recovery/transfer hanya berisi dokumen, baseline desain, evidence, aset brand/font yang tersedia dan referensi lama terpilih. Tidak berisi .env, database, file dependency atau aplikasi. Pada komputer yang sama gunakan workspace yang sudah tersedia; bila ekstrak di lain tempat lakukan di folder terpisah, verifikasi SHA dan gabungkan setelah review agar tidak overwrite perubahan.

## Batas fase

Tidak ada build/test runtime, migrasi, provider call, Git init, perubahan source, atau file desain yang diedit pada preparation. Sebagian lingkungan dan tools perlu diverifikasi lagi oleh room lokal. Phase 7.1 menghasilkan laporan dan rekomendasi; tunggu approval sebelum Phase 7.2/implementasi.
