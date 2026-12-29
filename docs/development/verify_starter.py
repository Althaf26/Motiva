#!/usr/bin/env python3
"""Read-only check of the Phase 6.10 starter snapshot. Python standard library only."""
from collections import Counter
from pathlib import Path
import csv
import hashlib
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
DEV = ROOT / "docs/development"
HANDOFF = ROOT / "docs/handoff"
FROZEN = ROOT / "design/phase-6/frozen"
failures = []
warnings = []


def check(condition, message):
    if not condition:
        failures.append(message)


def sha(path):
    hasher = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            hasher.update(block)
    return hasher.hexdigest()


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def verify_hashes(base, hashes):
    for name, digest in hashes.items():
        p = base / name
        check(p.is_file(), f"Missing: {p.relative_to(ROOT)}")
        if p.is_file():
            check(sha(p) == digest, f"Checksum mismatch: {p.relative_to(ROOT)}")


def main():
    required = [
        ROOT / "AGENTS.md", ROOT / "PROJECT_CONTEXT.md",
        DEV / "README.md", DEV / "SESSION_BOOTSTRAP.md",
        DEV / "DESIGN_REFERENCES.md", DEV / "LOCAL_READINESS.md",
        DEV / "TECHNICAL_CONSTRAINTS.md", DEV / "FRONTEND_ROADMAP.md",
        DEV / "DECISION_LOG.md", DEV / "PHASE_7_1_AUDIT_TEMPLATE.md",
        HANDOFF / "Motiva-Developer-Handoff-V1.md",
        HANDOFF / "Motiva-Development-Backlog-V1.csv",
        HANDOFF / "Motiva-Handoff-Test-Matrix-V1.csv",
        HANDOFF / "Motiva-Route-Map-V1.csv",
        HANDOFF / "Motiva-Catalog-Provenance-Template.csv",
        HANDOFF / "Motiva-Design-Freeze-V1.json",
        FROZEN / "Motiva-Wave-2-V1.figcraft",
        FROZEN / "Frozen-Assets-SHA256.json",
        ROOT / "brand/motiva-v2/wordmark-light.svg",
        ROOT / "brand/motiva-v2/wordmark-dark.svg",
    ]
    for p in required:
        check(p.is_file(), f"Missing required: {p.relative_to(ROOT)}")
    if failures:
        return
    freeze = read_json(HANDOFF / "Motiva-Design-Freeze-V1.json")
    verify_hashes(HANDOFF, freeze["source_files_sha256"])
    native = FROZEN / "Motiva-Wave-2-V1.figcraft"
    check(sha(native) == freeze["design_baseline"]["sha256"], "Native design differs from approved Wave 2")
    assets = read_json(FROZEN / "Frozen-Assets-SHA256.json")["files_sha256"]
    verify_hashes(FROZEN, assets)
    actual_files = {p.relative_to(FROZEN).as_posix() for p in FROZEN.rglob("*") if p.is_file() and p.name != "Frozen-Assets-SHA256.json"}
    check(actual_files == set(assets), "Frozen asset listing differs from manifest")
    pages = read_csv(FROZEN / "Page-Index.csv")
    types = read_json(FROZEN / "Typography.json")
    check(len(pages) == 29 and {183316, 216451} <= {int(r["Page_ID"]) for r in pages}, "Unexpected page index")
    check(len(types["text_styles"]) == 31, "Unexpected type style count")
    manifest = read_csv(HANDOFF / "Manifest.csv")
    previews = read_csv(FROZEN / "Preview-Index.csv")
    expected = {(r["State"], w, r[w]) for r in manifest for w in ("320 px", "390 px", "768 px", "1024 px", "1440 px")}
    actual = {(r["State"], r["Viewport"], r["Frame_ID"]) for r in previews}
    check(len(manifest) == 355 and len(previews) == len(expected) == 1775 and actual == expected, "Frame/preview index inconsistent")
    for r in previews:
        png = r["PNG_relative_to_frozen"]
        available = FROZEN / "evidence/png" / (r["Frame_ID"] + ".png")
        check(bool(png) == available.is_file(), f"Preview availability mismatch for {r['Frame_ID']}")
        if png:
            check(FROZEN / png == available, f"Preview path mismatch for {r['Frame_ID']}")
    png_count = len(list((FROZEN / "evidence/png").glob("*.png")))
    check(png_count == 654, f"Expected 654 prior PNGs, found {png_count}")
    check(len(list((FROZEN / "ds-v2-reference").glob("*.png"))) == 7, "Missing DS V2 preview")
    original = read_csv(HANDOFF / "Motiva-Wave-2-Retest-V1.csv")
    tests = read_csv(HANDOFF / "Motiva-Handoff-Test-Matrix-V1.csv")
    backlog = read_csv(HANDOFF / "Motiva-Development-Backlog-V1.csv")
    original_ids = {r["Test ID"] for r in original}
    check(len(tests) == len(original) == len(original_ids) == 86 and {r["Test ID"] for r in tests} == original_ids, "Scenario IDs differ from freeze")
    check(len(backlog) == 5 and {r["ID"] for r in backlog} == set(freeze["backlog_ids"]), "Missing/duplicate release-blocking backlog IDs")
    check(all(r["Bukti_wajib"].strip() and r["Acceptance_development"].strip() for r in backlog), "Backlog lacks acceptance/evidence")
    partial = {r["Test ID"] for r in original if r["Design Status"] == "PARTIAL"}
    linked = {t for r in backlog for t in r["Kasus_partial"].split(";")}
    check(len(partial) == 7 and partial == linked, "Partial scenario mapping inconsistent")
    for b in backlog:
        for sid in b["Kasus_regresi"].split(";"):
            t = next((r for r in tests if r["Test ID"] == sid), None)
            check(t is not None and b["ID"] in t["Development Backlog IDs"].split(";"), f"Missing regression cross-link {b['ID']} {sid}")
    dcnt = Counter(r["Design Status"] for r in tests)
    rcnt = Counter(r["Runtime Status"] for r in tests)
    if dcnt != {"PASS": 79, "PARTIAL": 7} or rcnt != {"NOT RUN": 83, "N/A": 3} or any(r["Status"] != "OPEN" for r in backlog):
        warnings.append("Working backlog/matrix differs from initial Phase 6.10 status. Review actual evidence and version history; do not reset or mark tests PASS automatically.")
    # Check actual relative Markdown link destinations in the entry index.
    for link in re.findall(r"\]\(([^)]+)\)", (DEV / "README.md").read_text()):
        if "://" not in link and not link.startswith("#"):
            check((DEV / link).exists(), f"Index link unresolved: {link}")
    # Validate the V2 skill snapshot without activation.
    import subprocess
    staged = DEV / "activate_skills.py"
    if staged.is_file():
        skill_result = subprocess.run([sys.executable, str(staged)], capture_output=True, text=True)
        check(skill_result.returncode == 0, "Staged skill verification failed: " + skill_result.stdout + skill_result.stderr)
        print(skill_result.stdout.strip())
    print(f"Root: {ROOT}")
    print(f"Native SHA-256: {sha(native)}")
    print(f"Frozen assets verified: {len(assets)}; PNGs: {png_count}; state/frame refs: {len(manifest)}/{len(previews)}")
    print(f"Backlog: {len(backlog)}, partial cases: {len(partial)}, design: {dict(dcnt)}, runtime: {dict(rcnt)}")
    print("No application build, runtime tests, Git, DB, credentials or provider calls executed.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError) as e:
        failures.append(str(e))
    for warning in warnings:
        print("WARN:", warning)
    for failure in failures:
        print("FAIL:", failure)
    if failures:
        print("Starter integrity FAILED; inspect differences, do not overwrite work automatically.")
        sys.exit(1)
    print("Starter integrity OK (document/evidence only; not runtime QA).")
