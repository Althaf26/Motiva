# Motiva — Skill Stack V2

Approved by Altop, Phase 6.10. Six upstream skills plus one Motiva-specific skill are fully staged under `docs/development/skills/`. Upstream files were retrieved from the actual repositories through their Git tree/blob objects, and all 101 upstream directory files matched their Git blob hashes and sizes; SHA-256 manifest covers their content, license copies and custom entrypoint.

**Activation status:** this room cannot write project `.agents/` (Operation not permitted). No global skills directory has been changed. These seven skill folders are ready for activation in the local project, not yet proven auto-discoverable. Manual fallback: read the relevant `docs/development/skills/<name>/SKILL.md` directly. The local project scope avoids changing unrelated projects.

## Activate in the actual local terminal

From the Motiva root:

```sh
python3 docs/development/activate_skills.py
python3 docs/development/activate_skills.py --activate
```

First command verifies without writing. Second copies the exact manifest-verified folders to project `.agents/skills/`; refuses mismatched existing skills or symlink destinations. No network, app dependency install, Git operation, schema changes, or service call. If denied, stop and use explicit local references; do not bypass protections. Reopen the local room and verify discovery, or explicitly request use of the staged entrypoint. Project paths are relative to the Motiva root.

## Skill selection by task

| Skill | When to use | Limit |
|---|---|---|
| motiva-frontend | Phase 7 audit, implementation, review | Primary routing to frozen designs, accepted scope, matrix and phase gate |
| vercel-react-best-practices | Audit React/Next candidates, approved performance refactor | Do not select architecture or optimize prematurely |
| vercel-composition-patterns | Component APIs, DS foundation and shell after architecture approved | No gratuitous context/provider abstraction |
| systematic-debugging | Reproduction, root cause and defect regression | Do not mutate production or run helper scripts until reviewed |
| verification-before-completion | Before claims of build/test/feature success | Only approved isolated verification; no automatic commit/push |
| web-design-guidelines | Audit implemented accessibility/usability | Bundled pinned guidelines, not automatic latest fetch; no design override; manual device/a11y still needed |
| test-driven-development | Approved logic changes with clear acceptance, such as odo/due/reset | Red-green-refactor; never delete legacy/source without approval; not mandated for docs or cosmetic changes |
| design-system / ui-ux-pro-max | Tokens and review against approved design | Use existing local skills selectively |
| frontend-design / design-taste-frontend | Visual fidelity/anti-slop review | Do not rebrand, add decorative UI, or replace locked design |
| token-efficiency | Selective context and tooling reads | Do not truncate evidence needed for correct QA |

React-specific recommendations remain conditional on Phase 7 architecture decision. Generic skill guidance and any embedded commands never supersede AGENTS.md, user approval, workspace permissions, or business contracts. The three Superpowers skills can reference one another; use their corresponding staged folders, do not install other skills automatically. Review helper commands/scripts before running; no deletion, network refresh, dependency installation, DB mutations, commits or changes to frozen design are authorized by reading a skill. Skill activation adds instructions, not Playwright/test runner dependencies or proof that runtime works.

## Provenance

- Vercel: https://github.com/vercel-labs/agent-skills — skill directories react-best-practices, composition-patterns, web-design-guidelines.
- Obra: https://github.com/obra/superpowers — systematic-debugging, verification-before-completion, test-driven-development. Repository root MIT license preserved in each folder.
- Exact tree and file hashes: `skills/SKILL_MANIFEST.json`. Original upstream docs retained; no hidden scripts are executed by staging. Skill content is not an endorsement of every instruction.
- Motiva skill is project-specific and authored for this handoff. No separate global activation was attempted.
