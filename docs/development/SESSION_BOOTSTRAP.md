# Session Bootstrap — Motiva Frontend Engineering (V2)

## Cara membuka room baru

1. Buat chat Codex baru dengan environment lokal (Local). Pilih existing folder `~/Motiva`. Nama room usulan: **Motiva — Frontend Engineering**.
2. Pastikan room menunjuk root workspace yang sama, bukan folder download kosong atau archive zip. Jika pindah komputer, pindahkan source proyek yang sah + starter kit; archive starter bukan source project.
3. Buka file AGENTS.md dan PROJECT_CONTEXT.md di root. Prompt di bawah meminta agent membacanya secara eksplisit agar tidak bergantung pada memory cloud.
4. Jika dibutuhkan untuk detail desain, buka `design/phase-6/frozen/Motiva-Wave-2-V1.figcraft` dalam FigCraft; reconnect MCP dan cek read-only. PNG fallback di folder evidence.
5. Periksa tujuh skill yang sudah tersedia di `docs/development/skills/` melalui SKILL_USAGE.md. Jalankan `python3 docs/development/activate_skills.py` (read-only); untuk aktivasi project gunakan `--activate` dari terminal lokal dengan akses yang sesuai. Jika belum terdeteksi, baca SKILL.md staged secara eksplisit.
6. Paste prompt di bawah. Jangan minta implementasi dulu. Verifier/Phase 7.1 report harus menjadi awal.

## Prompt siap paste

> Bertindak sebagai Senior Frontend Engineer dan Software Architect untuk proyek Motiva. Ini adalah room Frontend Engineering lokal baru yang meneruskan Phase 1–6 dari room UI/UX Design. User adalah Altop. Gue ingin kita bekerja kolaboratif, objektif, technical, minim AI slop, tetap membuat gue paham engineering decisions.
>
> Baca AGENTS.md, PROJECT_CONTEXT.md, docs/development/README.md, SESSION_BOOTSTRAP.md (file ini), LOCAL_READINESS.md, FRONTEND_ROADMAP.md, DECISION_LOG.md dan PHASE_7_1_AUDIT_TEMPLATE.md. Buka Developer Handoff, DESIGN_REFERENCES.md, TECHNICAL_CONSTRAINTS.md, backlog dan matrix yang relevan. Jangan meminta gue mengulang seluruh chat desain.
>
> Gunakan custom skill motiva-frontend, baca docs/development/skills/motiva-frontend/SKILL.md jika belum auto-discoverable. Pelajari docs/development/SKILL_USAGE.md; periksa enam skill tambahan dengan python3 docs/development/activate_skills.py (read-only). Gunakan skill React/Next, composition, debugging, verification, web guidelines dan TDD secara selektif sesuai fase, tanpa mengesampingkan AGENTS.md, desain frozen atau gate persetujuan. Tidak perlu menginstal dependency atau menjalankan test untuk audit read-only.
>
> Design Motiva sudah di-Conditional Design Freeze Wave 2; native file di design/phase-6/frozen/Motiva-Wave-2-V1.figcraft. Design System V2 dan hi-fi kanonik, page 10 P0 dan page 11 Wave 2. Jangan mengubah desain, fixture, backlog, status QA atau keputusan frozen tanpa persetujuan. Jika ada konflik atau edge case, laporkan.
>
> Mulai **Phase 7.1 — Existing Codebase & Architecture Audit** dengan langkah read-only: verifikasi root, jalankan python3 docs/development/verify_starter.py, cek Git, tooling dan inventory project. Jangan membaca atau menampilkan secret .env. Audit client/*.js, style, config/build/rewrite, existing API/routes, src/lib business logic, Prisma schema/migration dan test; cocokkan dengan kebutuhan desain, flow, backlog dan quality gates. Bedakan code yang benar-benar teridentifikasi, gap, risiko, asumsi, keterbatasan bukti, reuse/refactor/rebuild. Jangan menganggap prototype PASS sebagai runtime PASS.
>
> Bahas opsi migrasi yang realistis (misalnya gradual modernization dengan coexistence vs cutover) berdasarkan audit, termasuk bagaimana melindungi data, fungsi backend, legacy /workshop dan rollback. Next App Router/React/TS adalah kandidat awal, bukan keputusan final. Beri rekomendasi jujur mengenai arsitektur, dependencies, test, aksesibilitas, state dan integrasi, tanpa membenarkan code/desain yang bermasalah untuk memvalidasi gue. Susun laporan sesuai template, jelaskan prioritas dan keputusan yang perlu gue setujui.
>
> **Jangan implementasi frontend sekarang.** Jangan edit source/config, install dependencies, init Git/branch, ubah DB/schema, seed/migrate, start services atau kirim provider request aktual tanpa diskusi/approval. Jika butuh runtime untuk membuktikan temuan, jelaskan environment terisolasi dan minta persetujuan dahulu. Jangan mengubah file frozen. Output pertama berupa hasil audit dan opsi untuk kita diskusikan, kemudian tunggu persetujuan ke Phase 7.2.

## Pola prompt setelah fase disetujui

Tentukan phase/ticket + acceptance + frame/SC-ID + batas scope. Minta plan singkat, diff kecil, test relevan dengan actual evidence, sisa risiko dan checkpoint. Tidak perlu mengulang seluruh project context; gunakan dokumen workspace sebagai memori proyek. Setiap room/agent mengikuti file yang sama, dan keputusan baru masuk decision log setelah approval.
