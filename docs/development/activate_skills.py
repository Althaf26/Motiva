#!/usr/bin/env python3
"""Verify portable Motiva skills and optionally activate them in project .agents/skills.

Default is read-only. Run --activate yourself in the actual local workspace with
permission; existing skill directories are never overwritten. No network calls.
"""
from pathlib import Path
import argparse
import hashlib
import json
import re
import shutil
import tempfile

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "docs/development/skills"
DEST = ROOT / ".agents/skills"
MANIFEST = SOURCE / "SKILL_MANIFEST.json"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify():
    data = json.loads(MANIFEST.read_text())
    names = set()
    for entry in data["skills"]:
        name = entry["name"]
        if not re.fullmatch(r"[a-z0-9-]{1,64}", name) or name in names:
            raise ValueError(f"Invalid skill name: {name}")
        names.add(name)
        directory = SOURCE / name
        paths = set()
        for f in entry["files"]:
            rel = Path(f["path"])
            if rel.is_absolute() or ".." in rel.parts or rel.as_posix() in paths:
                raise ValueError(f"Invalid file: {name}/{rel}")
            paths.add(rel.as_posix())
            p = directory / rel
            if p.is_symlink() or not p.is_file() or digest(p) != f["sha256"]:
                raise ValueError(f"Integrity failed: {name}/{rel}")
        actual = {p.relative_to(directory).as_posix() for p in directory.rglob("*") if p.is_file()}
        if actual != paths:
            raise ValueError(f"Extra or missing files: {name}")
        text = (directory / "SKILL.md").read_text()
        front = text.split("---", 2)
        if len(front) != 3 or front[0].strip() or not re.search(r"^name: "+re.escape(name)+r"\s*$", front[1], re.M) or not re.search(r"^description:\s*", front[1], re.M):
            raise ValueError(f"Invalid entrypoint: {name}")
    for rel, expected in data.get("extra_files", {}).items():
        if digest(SOURCE / rel) != expected:
            raise ValueError(f"Integrity failed: {rel}")
    return data["skills"]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--activate", action="store_true", help="Copy verified skill directories into the project's .agents/skills directory")
    args = ap.parse_args()
    skills = verify()
    print(f"Verified {len(skills)} staged skills.")
    if DEST.is_symlink() or DEST.parent.is_symlink():
        raise ValueError("Refusing a symlinked activation directory.")
    pending = []
    for s in skills:
        name = s["name"]
        dst = DEST / name
        if dst.is_symlink():
            raise ValueError(f"Existing symlink: {dst}")
        if dst.exists():
            exact = dst.is_dir() and all((dst/f["path"]).is_file() and not (dst/f["path"]).is_symlink() and digest(dst/f["path"])==f["sha256"] for f in s["files"])
            if not exact:
                raise ValueError(f"Existing different skill {dst}. No overwrite; review manually.")
            print(f"Already matching: {name}")
        else:
            pending.append(s)
            print(f"Ready to activate: {name}")
    if not args.activate:
        print("Read-only verification. No activation performed.")
        return
    DEST.mkdir(parents=True, exist_ok=True)
    for s in pending:
        name = s["name"]
        with tempfile.TemporaryDirectory(prefix=".motiva-skill-", dir=DEST) as tmp:
            staged = Path(tmp) / name
            shutil.copytree(SOURCE / name, staged)
            target = DEST / name
            if target.exists() or target.is_symlink():
                raise ValueError(f"Destination appeared: {target}; no overwrite.")
            staged.rename(target)
        print(f"Activated: {name}")
    print(f"Activation directory: {DEST}. Reopen local room and verify skill discovery.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as e:
        raise SystemExit(f"STOP: {e}")
