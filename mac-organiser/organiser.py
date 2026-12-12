#!/usr/bin/env python3
"""All in one sorter for macOS. Standard library only, nothing to install.

Usage:
  python3 organiser.py            sort the folders listed in config.json
  python3 organiser.py --dry-run  show what would move, move nothing
  python3 organiser.py --undo     put back everything from the last run
  python3 organiser.py PATH ...   sort specific folders instead
"""
import argparse
import json
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONFIG = HERE / "config.json"
LOG_DIR = Path.home() / ".organiser_logs"


def load_config():
    with open(CONFIG) as f:
        return json.load(f)


def notify(title, text):
    """macOS notification. Silently ignored on other systems."""
    if sys.platform != "darwin":
        return
    script = f'display notification {json.dumps(text)} with title {json.dumps(title)}'
    subprocess.run(["osascript", "-e", script], check=False)


def category_for(path, cfg, ext_map):
    name = path.name.lower()
    if cfg.get("screenshots_folder") and (name.startswith("screenshot") or name.startswith("screen shot")):
        return cfg["screenshots_folder"]
    return ext_map.get(path.suffix.lower(), cfg.get("other_folder", "Other"))


def free_name(target):
    """Avoid overwriting: file.pdf -> file (1).pdf -> file (2).pdf"""
    if not target.exists():
        return target
    i = 1
    while True:
        candidate = target.with_name(f"{target.stem} ({i}){target.suffix}")
        if not candidate.exists():
            return candidate
        i += 1


def sort_folder(folder, cfg, dry_run, moves):
    ext_map = {e.lower(): cat for cat, exts in cfg["categories"].items() for e in exts}
    category_names = set(cfg["categories"]) | {cfg.get("other_folder", "Other"), cfg.get("screenshots_folder", "")}
    skip_names = set(cfg.get("skip_names", []))
    skip_ext = {e.lower() for e in cfg.get("skip_extensions", [])}

    if not folder.is_dir():
        print(f"  skipped, not a folder: {folder}")
        return

    for item in sorted(folder.iterdir()):
        if item.name.startswith(".") or item.name in skip_names:
            continue
        if item.suffix.lower() in skip_ext:
            continue
        # leave normal folders alone (incl. ones we created), but treat .app bundles as files
        if item.is_dir() and item.suffix.lower() != ".app":
            continue
        if item.is_dir() and item.name in category_names:
            continue

        cat = category_for(item, cfg, ext_map)
        dest = free_name(folder / cat / item.name)
        print(f"  {item.name}  ->  {cat}/")
        if not dry_run:
            dest.parent.mkdir(exist_ok=True)
            shutil.move(str(item), str(dest))
            moves.append({"from": str(item), "to": str(dest)})


def save_log(moves):
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    log = LOG_DIR / f"run_{datetime.now():%Y%m%d_%H%M%S}.json"
    log.write_text(json.dumps(moves, indent=2))
    return log


def undo_last():
    logs = sorted(LOG_DIR.glob("run_*.json")) if LOG_DIR.exists() else []
    if not logs:
        print("Nothing to undo.")
        return 0
    last = logs[-1]
    moves = json.loads(last.read_text())
    restored = 0
    for m in reversed(moves):
        src, dst = Path(m["to"]), Path(m["from"])
        if src.exists() and not dst.exists():
            shutil.move(str(src), str(dst))
            restored += 1
            # remove the category folder if we emptied it
            try:
                src.parent.rmdir()
            except OSError:
                pass
    last.rename(last.with_suffix(".undone"))
    print(f"Restored {restored} item(s).")
    notify("Organiser", f"Undo done: {restored} item(s) restored")
    return restored


def main():
    p = argparse.ArgumentParser(description="All in one Mac sorter")
    p.add_argument("folders", nargs="*", help="folders to sort (default: from config.json)")
    p.add_argument("--dry-run", action="store_true", help="preview only")
    p.add_argument("--undo", action="store_true", help="undo the last run")
    args = p.parse_args()

    if args.undo:
        undo_last()
        return

    cfg = load_config()
    folders = args.folders or cfg["folders_to_sort"]
    moves = []
    for f in folders:
        folder = Path(f).expanduser()
        print(f"Sorting {folder}")
        sort_folder(folder, cfg, args.dry_run, moves)

    if args.dry_run:
        print("\nDry run, nothing was moved.")
        return
    if moves:
        log = save_log(moves)
        print(f"\nMoved {len(moves)} item(s). Undo with: python3 organiser.py --undo  (log: {log})")
    else:
        print("\nAlready tidy, nothing to move.")
    notify("Organiser", f"Sorted {len(moves)} item(s)")


if __name__ == "__main__":
    main()
