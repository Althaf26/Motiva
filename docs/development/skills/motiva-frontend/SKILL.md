---
name: motiva-frontend
description: Implement, review, or audit Motiva's frozen frontend using its local FigCraft baseline, semantic design system, route and scenario indexes, and development backlog. Use for Motiva Phase 7 tasks; do not use for unrelated projects or redesigning the approved UI.
---

# Motiva frontend workflow

Start at the Motiva workspace root. Read AGENTS.md and PROJECT_CONTEXT.md, then docs/development/README.md and the current phase in FRONTEND_ROADMAP.md. Read DECISION_LOG.md for relevant pending decisions. This skill routes to those sources rather than recreating them.

## Determine the phase and scope

- Phase 7.1 is read-only audit. Run `python3 docs/development/verify_starter.py`, inspect the existing code and use PHASE_7_1_AUDIT_TEMPLATE.md. Do not refactor, install dependencies, initialize Git, start services or change data; discuss architecture and wait for approval.
- Phase 7.2 is architecture decision-making, not implied approval to code. For implementation phases, identify the approved ticket/scope, target module, API dependencies, acceptance and relevant test IDs before touching source. If a decision is still open, propose options and pause at the gate.
- Read docs/development/SKILL_USAGE.md for complementary skills. Use only those relevant to the task, and do not apply generic aesthetics, automatic fixes, architecture changes, additional installs or test commands contrary to AGENTS.md, user approvals or the frozen contract.

## Locate exact design and acceptance

1. Consult docs/development/DESIGN_REFERENCES.md and docs/handoff/Motiva-Route-Map-V1.csv for module/page anchors. Filter docs/handoff/Manifest.csv by state and viewport; use exact frame IDs. Find saved PNG by frame ID via design/phase-6/frozen/Preview-Index.csv.
2. Prefer native FigCraft read-only for detailed hierarchy, component variants and geometry; use PNG, Tokens.json and Typography.json when disconnected. The Wave 2 state sample is not a replacement for the hi-fi visual hierarchy; page 10 governs confirmed transaction behavior, page 11 transitions/recovery, DS V2 and hi-fi visuals, page 07 responsive layout. Report contradictions or missing evidence rather than inventing visuals.
3. Filter Motiva-Handoff-Test-Matrix-V1.csv for scenario ID(s) and Motiva-Development-Backlog-V1.csv for DEV-QA acceptance. Keep originals intact. Scope mock fixture vs real data explicitly.
4. For approved implementation, adapt token/typography/component variants to the agreed architecture. Reuse components; preserve semantic roles, loading/empty/error/retry, focus and vehicle context. Check server-authoritative mutation outcomes; never translate example data to production facts.

## Review and handoff

- Compare actual rendered UI with the appropriate frame at 320/390/768/1024/1440 and relevant modes/states. Do not claim native-device, keyboard, screen reader or runtime coverage from screenshots alone.
- Reproduce defects and trace their root cause before patches. Use isolated test data, approved commands and actual results. Preserve legacy flows, avoid changes outside scope, and distinguish design PASS from runtime PASS.
- For each task report files, intended frame/SC-ID, actual evidence (command, exit code/result, screenshot/device when applicable), remaining gaps and next decision. Leave NOT RUN or OPEN unless acceptance was verified. The five release-gate backlog items and applicable runtime cases remain blocking; consult canonical matrix for status.
- Changes to locked UI or domain policy require a separate approved revision. Do not overwrite frozen design or reinterpret source-of-truth precedence.
