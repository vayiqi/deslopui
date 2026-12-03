"""Install the pinned Deslop UI catalog. Python 3.9+ and Git 2.27+."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tempfile

LOCK = Path(__file__).resolve().with_name("skills.lock.json")


def checkout(repo, revision, paths, root):
    """Fetch one pinned tree per repository, checking out only selected folders."""
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", repo) or not re.fullmatch("[0-9a-f]{40}", revision):
        raise ValueError("Invalid source or revision")
    def git(*args):
        subprocess.run(["git", "-c", "core.hooksPath=" + str(root / ".git/disabled-hooks"),
                        *args], cwd=root, check=True, env=dict(os.environ, GIT_TERMINAL_PROMPT="0"))
    git("init", "-q")
    git("remote", "add", "origin", "https://github.com/" + repo + ".git")
    git("config", "remote.origin.promisor", "true")
    git("config", "remote.origin.partialclonefilter", "blob:none")
    git("fetch", "-q", "--depth=1", "--filter=blob:none", "origin", revision)
    folders = {str(PurePosixPath(p).parent) for p in paths}
    if "." not in folders:
        git("sparse-checkout", "set", "--no-cone", *["/" + d + "/" for d in sorted(folders)])
    git("checkout", "-q", "--detach", revision)


def copy_files(src, dst):
    for item in src.iterdir():
        if item.name in {".git", ".github", "node_modules", "__pycache__", ".venv"}:
            continue
        if item.is_symlink():
            raise ValueError("Unexpected symlink: " + str(item))
        target = dst / item.name
        if item.is_dir():
            if (item / "SKILL.md").exists():
                continue
            target.mkdir()
            copy_files(item, target)
        elif item.is_file():
            shutil.copy2(item, target)


def normalize(file, name):
    """Keep upstream instructions and metadata, giving each entry a unique ID."""
    text = file.read_text(encoding="utf-8-sig").lstrip()
    match = re.match(r"\A---[ \t]*\n(.*?)^---[ \t]*(?:\n|$)", text, re.M | re.S)
    meta, body = (match[1], text[match.end():]) if match else ("", text)
    meta = re.sub(r"^name:[^\n]*\n", "", meta, flags=re.M)
    if not re.search(r"^description:", meta, re.M):
        meta = re.sub(r"^[ \t]+description:", "description:", meta, count=1, flags=re.M)
    block = re.search(r"^description:[ \t]*[>|][-+]?[ \t]*\n((?:[ \t]+[^\n]*\n)+)", meta, re.M)
    if block:
        summary = " ".join(block[1].split())
        if len(summary) > 1024:
            body = "\n" + summary + "\n" + body
            short = summary[:1019].rsplit(" ", 1)[0] + "..."
            meta = meta[:block.start()] + "description: " + json.dumps(short) + "\n" + meta[block.end():]
    if not re.search(r"^description:", meta, re.M):
        meta += "description: Use the " + name.replace("-", " ") + " design skill when requested.\n"
    # Plain YAML descriptions from upstream sometimes contain an unescaped colon.
    # Preserve quoted values and ordinary block scalars.
    plain = re.search(r"^description:[ \t]+([^\n]+)\n(?![ \t])", meta, re.M)
    if plain and plain[1].strip() and plain[1].lstrip()[0] not in ('"', "'", '|', '>'):
        description = plain[1].strip()
        if len(description) > 1024:
            body = "\n" + description + "\n" + body
            description = description[:1019].rsplit(" ", 1)[0] + "..."
        meta = meta[:plain.start(1)] + json.dumps(description, ensure_ascii=False) + meta[plain.end(1):]
    file.write_text("---\nname: " + name + "\n" + meta + "---\n" + body, encoding="utf-8")


def install_one(root, dest, name, path, repo, revision):
    src = root / PurePosixPath(path).parent
    src.resolve().relative_to(root.resolve())
    if not (src / "SKILL.md").is_file():
        raise ValueError("Missing " + path)
    dest.mkdir(parents=True, exist_ok=True)
    final = dest / name
    if os.path.lexists(final):
        return False
    with tempfile.TemporaryDirectory(dir=dest, prefix=".deslop-") as tmp:
        stage = Path(tmp) / name
        stage.mkdir()
        copy_files(src, stage)
        normalize(stage / "SKILL.md", name)
        for lic in root.glob("LICENSE*"):
            if lic.is_file() and not lic.is_symlink() and not (stage / lic.name).exists():
                shutil.copy2(lic, stage)
        url = f"https://github.com/{repo}/blob/{revision}/{path}"
        (stage / ".deslop-source").write_text(url + "\n", encoding="utf-8")
        if os.path.lexists(final):
            return False
        stage.rename(final)
    return True


def main(argv=None):
    data = json.loads(LOCK.read_text(encoding="utf-8"))
    skills = data["skills"]
    cats = sorted({v[0] for v in skills.values()})
    p = argparse.ArgumentParser(description=__doc__)
    choose = p.add_mutually_exclusive_group(required=True)
    choose.add_argument("--all", action="store_true", help="Select the full directory")
    choose.add_argument("--category", choices=cats, action="append")
    choose.add_argument("--skill", nargs="+", metavar="ID")
    choose.add_argument("--list", action="store_true", help="Print IDs, categories and source links")
    target = p.add_mutually_exclusive_group()
    target.add_argument("--project", type=Path, help="Project folder for both apps (default: current directory)")
    target.add_argument("--global", dest="app", choices=["codex", "antigravity"])
    p.add_argument("--install", action="store_true", help="Download and install. Without this flag, only preview.")
    args = p.parse_args(argv)
    if args.skill and set(args.skill) - skills.keys():
        p.error("Unknown skill. Run --list for valid IDs.")
    if args.app:
        dest = Path.home() / (".agents/skills" if args.app == "codex" else ".gemini/config/skills")
    else:
        project = (args.project or Path.cwd()).expanduser()
        if not project.is_dir():
            p.error("Project directory does not exist")
        dest = project.resolve() / ".agents/skills"
    pending = defaultdict(list)
    skipped = installed = failed = 0
    for name, (cat, repo, path) in skills.items():
        if (args.skill and name not in args.skill) or (args.category and cat not in args.category):
            continue
        if not re.fullmatch("[a-z0-9-]+", name) or not re.fullmatch(r"[\w./-]*SKILL\.md", path) or '..' in path or path.startswith('/'):
            p.error("Invalid manifest entry " + name)
        rev = data["revisions"][repo]
        if args.list:
            print(name, cat, f"https://github.com/{repo}/blob/{rev}/{path}", sep="\t")
        elif os.path.lexists(dest / name):
            print("Keep existing", name)
            skipped += 1
        else:
            pending[repo].append((name, path))
            if not args.install:
                print("Add", name, "from", repo)
    if args.list:
        return 0
    print("Destination:", dest)
    if not args.install:
        print(sum(map(len, pending.values())), "to add,", skipped, "existing. Preview only. Append --install to apply.")
        return 0
    def fetch_group(group):
        repo, entries = group
        installed = skipped = failed = 0
        print("Fetching", repo, flush=True)
        rev = data["revisions"][repo]
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            try:
                checkout(repo, rev, [path for _, path in entries], root)
            except (OSError, ValueError, subprocess.CalledProcessError) as error:
                print(repo, error, file=sys.stderr)
                return 0, 0, len(entries)
            for name, path in entries:
                try:
                    if install_one(root, dest, name, path, repo, rev):
                        installed += 1
                    else:
                        skipped += 1
                except (OSError, ValueError) as error:
                    print(name, error, file=sys.stderr)
                    failed += 1
        return installed, skipped, failed

    with ThreadPoolExecutor(max_workers=3) as pool:
        for added, existing, errors in pool.map(fetch_group, pending.items()):
            installed += added
            skipped += existing
            failed += errors
    print(installed, "installed,", skipped, "existing,", failed, "failed.")
    return int(bool(failed))


if __name__ == "__main__":
    sys.exit(main())
