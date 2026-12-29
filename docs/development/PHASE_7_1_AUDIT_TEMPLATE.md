# Phase 7.1 — Existing Codebase & Architecture Audit (template, belum dijalankan)

Output pertama untuk room Frontend Engineering. Tujuan: menentukan strategi migration secara objektif sebelum frontend coding. Ini template, bukan hasil final audit. Tidak boleh menyatakan PASS tanpa bukti.

## 1. Executive summary

- Workspace/root, baseline freeze hash, Git status, tooling, tanggal.
- Key findings dan recommendation singkat; keputusan user yang diperlukan.
- Scope dan batas inspeksi (static vs runtime, environment, files/commands).
- Subtask mana yang blocked, data yang belum diverifikasi.

## 2. Existing architecture inventory

| Area | File/route/symbol | Perilaku teramati | Evidence (path + line/command) | Confidence | Risk |
|---|---|---|---|---|---|
| Frontend entry/build/navigation | TBD | TBD | TBD | Unknown | TBD |
| CSS/design token/assets | TBD | TBD | TBD | Unknown | TBD |
| Auth/session/permissions | TBD | TBD | TBD | Unknown | TBD |
| API adapters/error/cache | TBD | TBD | TBD | Unknown | TBD |
| Domain/services/prisma | TBD | TBD | TBD | Unknown | TBD |
| GPS/maps/catalog/reminders | TBD | TBD | TBD | Unknown | TBD |
| Tests/worker/deploy/legacy | TBD | TBD | TBD | Unknown | TBD |

Indeks wajib: package scripts + lockfile, rewrite /workshop, modules client, API routes and response shapes, src/lib/health/garage/trips/service/auth/jobs, Prisma models/migrations, test fixtures, .env.example names only. Map dependency direction dan shared code. Hindari perubahan source dan secret values.

## 3. Gap matrix terhadap Phase 6

| Area / Requirement | Frame / SC-ID / DEV-QA | Existing route/code | Gap | Severity (P0–P2) | Reuse/Refactor/Rebuild/New | Backend dependency | Evidence / unknown |
|---|---|---|---|---|---|---|---|
| Auth + progressive onboarding | SC-01; referensi page 11 | TBD | TBD | TBD | TBD | TBD | TBD |
| Garasi / catalog / photos | DEV-QA-11/20 | TBD | TBD | TBD | TBD | TBD | TBD |
| Vehicle context, odo | SC-03/04; page 10 | TBD | TBD | TBD | TBD | TBD | TBD |
| Action-based maintenance | SC-05; page 10 | TBD | TBD | TBD | TBD | TBD | TBD |
| Beranda / chart | Manifest home | TBD | TBD | TBD | TBD | TBD | TBD |
| Manual route / GPS | SC-06 | TBD | TBD | TBD | TBD | TBD | TBD |
| Reminder / notifications | SC-07 | TBD | TBD | TBD | TBD | TBD | TBD |
| Profile / session / async state | SC-08/10 | TBD | TBD | TBD | TBD | TBD | TBD |
| Theme / responsive / a11y | DEV-QA-08/15/16 | TBD | TBD | TBD | TBD | TBD | TBD |

Gunakan actual test ID lengkap dari matrix; grup di atas hanya anchor. Per requirement, bedakan implemented, partial, missing, unknown, legacy conflicting; status audit implementation tidak mengganti QA runtime. P0 = blocker safety/data/core flow; P1 = fungsi penting; P2 = polish/quality, semua lima existing backlog tetap release blocker. Prioritas baru perlu rationale.

## 4. Reuse / Refactor / Rebuild decisions

| Candidate | Decision/usulan | Reason + evidence | Dependencies | Regression risk | Verification | Approval needed |
|---|---|---|---|---|---|---|
| TBD | TBD | TBD | TBD | TBD | TBD | TBD |

Jangan menyatakan "rebuild seluruh backend" tanpa menunjukkan incompatibility. Bedakan frontend UI, API contract, domain logic, DB/migration, shared portal. Review existing security, ownership, idempotency, health engine, data preservation.

## 5. Architecture options untuk diskusi Phase 7.2

Bandingkan minimal 2 realistis berdasarkan kode: mis. gradual replacement/coexistence dan controlled cutover. Pertimbangkan biaya migrasi/rollback, reuse, coupling, testability, design fidelity/performance, auth/session/SSR/client behavior, legacy /workshop, skill user dan deployment. Rekomendasi boleh tegas namun status PROPOSED.

| Option | Benefit | Drawback/Risk | Migration steps | Rollback | Condition to choose |
|---|---|---|---|---|---|
| TBD | TBD | TBD | TBD | TBD | TBD |

Usulkan keputusan ADR untuk routing, shared token/component strategy, data-fetch/cache, form/error, server/client boundary, API contracts, test strategy, accessibility, migration. Jangan install library sampai disetujui.

## 6. Environment, repository, testing

- Current Git state, origin/branch apabila tersedia (jangan expose credential), stable baseline dan backup proposal.
- Node/npm/dep versions, DB/Redis/local environment (no secret), browser/Playwright, font asset, MCP.
- Baseline test plan dengan command, data isolation dan side effects. Jika belum menjalankan, status NOT RUN dengan alasan. Bila perlu test nyata, minta approval terpisah.
- QA gate DEV-QA-08/11/15/16/20 + 86 tests; existing test coverage gap.

## 7. Risk register / recommendations / discussion

| ID | Risk/GAP | Impact | Severity | Suggested treatment | Owner role | Evidence |
|---|---|---|---|---|---|---|
| TBD | TBD | TBD | TBD | TBD | TBD | TBD |

Tutup laporan dengan keputusan yang harus user setujui untuk Phase 7.2, prerequisite dan recommended next step. Jangan implementasi, jangan ganti keputusan produk, jangan memberi estimasi palsu. Catat findings di laporan baru; update decision log hanya setelah approval.
