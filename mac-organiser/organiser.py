#!/usr/bin/env python3
"""Mac Organiser engine.

Standard library only, so it runs on the Python 3 that comes with macOS.
The control panel (app.py) and the command line both use this file.

Command line:
  python3 organiser.py              sort the folders from your settings
  python3 organiser.py --dry-run    show what would move, move nothing
  python3 organiser.py --undo       undo the last run
  python3 organiser.py PATH ...     sort specific folders instead
"""
import argparse
import hashlib
import json
import os
import plistlib
import shutil
import stat
import subprocess
import sys
import time
from collections import Counter
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_CONFIG = HERE / "default_config.json"
DATA_DIR = Path.home() / ".organiser"
CONFIG_FILE = DATA_DIR / "config.json"
HISTORY_DIR = DATA_DIR / "history"
PLIST_LABEL = "com.organiser.autosort"
PLIST_PATH = Path.home() / "Library" / "LaunchAgents" / (PLIST_LABEL + ".plist")
IS_MAC = sys.platform == "darwin"
PROTECTED = ["/System", "/Library", "/Applications", "/usr", "/bin", "/sbin",
             "/etc", "/private", "/var", "/opt", "/cores", "/dev"]
SCREENSHOT_PREFIXES = ("screenshot", "screen shot", "screen recording")


# ---------- small helpers ----------

def expand(p):
    return Path(os.path.expanduser(str(p).strip()))


def short(path):
    """/Users/paul/Downloads -> ~/Downloads"""
    s, home = str(path), str(Path.home())
    if s == home:
        return "~"
    if s.startswith(home + os.sep):
        return "~" + s[len(home):]
    return s


def is_protected(path):
    real = os.path.realpath(str(path))
    if real == "/":
        return True
    return any(real == p or real.startswith(p + "/") for p in PROTECTED)


def applescript_str(s):
    return '"' + str(s).replace("\\", "\\\\").replace('"', '\\"') + '"'


def notify(title, text):
    """macOS notification. Does nothing on other systems."""
    if not IS_MAC:
        return
    script = "display notification %s with title %s" % (applescript_str(text), applescript_str(title))
    subprocess.run(["osascript", "-e", script], check=False, capture_output=True)


def free_name(target, reserved=()):
    """Never overwrite: file.pdf -> file (1).pdf -> file (2).pdf"""
    cand, i = target, 1
    while os.path.lexists(str(cand)) or str(cand) in reserved:
        cand = target.with_name("%s (%d)%s" % (target.stem, i, target.suffix))
        i += 1
    return cand


# ---------- settings ----------

def load_defaults():
    return json.loads(DEFAULT_CONFIG.read_text(encoding="utf-8"))


def load_config():
    defaults = load_defaults()
    cfg = {}
    if CONFIG_FILE.exists():
        try:
            cfg = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
        except ValueError:
            cfg = {}
    for key, value in defaults.items():
        cfg.setdefault(key, value)
    return cfg


def _norm_ext(e):
    e = e.strip().lower()
    if not e:
        return ""
    return e if e.startswith(".") else "." + e


def _clean_list(items, fn=lambda s: s.strip()):
    out = []
    for item in items or []:
        v = fn(str(item))
        if v and v not in out:
            out.append(v)
    return out


def clean_config(cfg):
    d = load_defaults()
    c = dict(d)
    c["folders"] = _clean_list(cfg.get("folders", d["folders"]))
    c["categories"] = [{
        "name": str(cat.get("name", "")).strip(),
        "extensions": _clean_list(cat.get("extensions", []), _norm_ext),
        "destination": str(cat.get("destination", "")).strip(),
    } for cat in cfg.get("categories", d["categories"])]
    c["keyword_rules"] = [{
        "keywords": _clean_list(r.get("keywords", []), lambda s: s.strip().lower()),
        "destination": str(r.get("destination", "")).strip(),
    } for r in cfg.get("keyword_rules", [])]
    for key in ("screenshots_folder", "other_folder"):
        c[key] = str(cfg.get(key, d[key])).strip()
    c["date_subfolders"] = cfg.get("date_subfolders") if cfg.get("date_subfolders") in ("none", "year", "month") else "none"
    try:
        c["skip_recent_minutes"] = max(0, int(cfg.get("skip_recent_minutes", 0)))
    except (TypeError, ValueError):
        c["skip_recent_minutes"] = 0
    c["notifications"] = bool(cfg.get("notifications", True))
    c["skip_names"] = _clean_list(cfg.get("skip_names", d["skip_names"]))
    c["skip_extensions"] = _clean_list(cfg.get("skip_extensions", d["skip_extensions"]), _norm_ext)
    sch = cfg.get("schedule") or {}
    c["schedule"] = {
        "enabled": bool(sch.get("enabled", False)),
        "frequency": sch.get("frequency") if sch.get("frequency") in ("daily", "hourly") else "daily",
        "hour": min(23, max(0, int(sch.get("hour", 21)))),
        "minute": min(59, max(0, int(sch.get("minute", 0)))),
    }
    return c


def save_config(cfg):
    cfg = clean_config(cfg)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = CONFIG_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    tmp.replace(CONFIG_FILE)
    return cfg


# ---------- planning: decide where every file goes ----------

def _resolve_dest(dest, base):
    """Empty or plain name -> inside the folder being sorted. ~/ or / -> that exact place."""
    dest = dest.strip()
    if dest.startswith("~") or dest.startswith("/"):
        return expand(dest)
    return base / dest


def _label(dir_path, base):
    try:
        rel = Path(dir_path).relative_to(base)
        return base.name + "/" + str(rel)
    except ValueError:
        return short(dir_path)


def _choose(item, base, cfg, ext_map, rules):
    lname = item.name.lower()
    for rule in rules:
        for kw in rule["keywords"]:
            if kw in lname:
                return _resolve_dest(rule["destination"], base), 'name contains "%s"' % kw
    shots = cfg.get("screenshots_folder", "")
    if shots and lname.startswith(SCREENSHOT_PREFIXES):
        return _resolve_dest(shots, base), "screenshot"
    ext = item.suffix.lower()
    cat = ext_map.get(ext)
    if cat:
        return _resolve_dest(cat["destination"] or cat["name"], base), ext + " file"
    other = cfg.get("other_folder", "")
    if other:
        return _resolve_dest(other, base), "unknown type" if ext else "no extension"
    return None, None


def plan(cfg, folders=None, now=None):
    """Work out the moves without touching anything. Returns (moves, problems)."""
    now = now or time.time()
    folders = folders if folders is not None else cfg.get("folders", [])
    ext_map = {}
    for cat in cfg.get("categories", []):
        if cat.get("name"):
            for e in cat.get("extensions", []):
                ext_map.setdefault(e.lower(), cat)
    rules = [r for r in cfg.get("keyword_rules", []) if r.get("keywords") and r.get("destination")]
    skip_names = set(cfg.get("skip_names", []))
    skip_ext = {e.lower() for e in cfg.get("skip_extensions", [])}
    recent = max(0, int(cfg.get("skip_recent_minutes", 0) or 0)) * 60
    date_mode = cfg.get("date_subfolders", "none")

    moves, problems, reserved, seen = [], [], set(), set()
    for f in folders:
        base = expand(f)
        if not base.is_dir():
            problems.append("Folder not found: %s" % f)
            continue
        if is_protected(base):
            problems.append("Skipped a system folder for safety: %s" % f)
            continue
        if os.path.realpath(str(base)) in seen:
            continue
        seen.add(os.path.realpath(str(base)))
        try:
            items = sorted(base.iterdir(), key=lambda p: p.name.lower())
        except OSError as e:
            problems.append("Can't read %s (%s). On a Mac, allow access in System Settings, Privacy and Security." % (f, e.strerror))
            continue
        for item in items:
            name = item.name
            if name.startswith(".") or name in skip_names or item.suffix.lower() in skip_ext:
                continue
            if item.is_symlink():
                continue
            if item.is_dir() and item.suffix.lower() != ".app":
                continue  # leave normal folders alone, only .app bundles count as files
            try:
                st = item.stat()
            except OSError:
                continue
            if recent and now - st.st_mtime < recent:
                continue  # probably still downloading or being worked on
            target_dir, reason = _choose(item, base, cfg, ext_map, rules)
            if target_dir is None:
                continue
            if date_mode in ("year", "month"):
                target_dir = target_dir / datetime.fromtimestamp(st.st_mtime).strftime("%Y" if date_mode == "year" else "%Y-%m")
            if os.path.abspath(str(target_dir)) == os.path.abspath(str(base)):
                continue
            if is_protected(target_dir):
                problems.append("Skipped %s: destination is a system folder" % name)
                continue
            dest = free_name(target_dir / name, reserved)
            reserved.add(str(dest))
            moves.append({
                "from": str(item), "to": str(dest), "name": name,
                "dest_dir": str(target_dir), "dest_label": _label(target_dir, base),
                "reason": reason, "size": st.st_size, "folder": short(base),
            })
    return moves, problems


# ---------- doing the moves, history and undo ----------

def _missing_dirs(path):
    out = []
    p = Path(path)
    while not p.exists() and p != p.parent:
        out.append(p)
        p = p.parent
    return list(reversed(out))


def apply(moves, trigger="manual"):
    """Move the files. Returns (done, errors, run_id)."""
    done, created, errors = [], [], []
    for m in moves:
        src, dst = Path(m["from"]), Path(m["to"])
        if not os.path.lexists(str(src)):
            continue
        if os.path.lexists(str(dst)):
            dst = free_name(dst)
        try:
            new_dirs = _missing_dirs(dst.parent)
            dst.parent.mkdir(parents=True, exist_ok=True)
            created.extend(str(d) for d in new_dirs)
            shutil.move(str(src), str(dst))
            done.append({"from": str(src), "to": str(dst)})
        except OSError as e:
            errors.append("%s: %s" % (src.name, e.strerror or e))
    run_id = _save_run(done, created, trigger) if done else None
    return done, errors, run_id


def _save_run(done, created, trigger):
    HISTORY_DIR.mkdir(parents=True, exist_ok=True)
    now = datetime.now()
    run_id = now.strftime("%Y%m%d-%H%M%S-") + "%06d" % now.microsecond
    record = {"id": run_id, "time": now.isoformat(timespec="seconds"), "trigger": trigger,
              "moves": done, "created_dirs": created, "undone": False}
    (HISTORY_DIR / (run_id + ".json")).write_text(json.dumps(record, indent=2), encoding="utf-8")
    return run_id


def _read_run(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _dest_name(path):
    parent = Path(path).parent
    if parent.name[:4].isdigit():  # date folder like 2026 or 2026-12
        return parent.parent.name + "/" + parent.name
    return parent.name


def list_runs(limit=100):
    if not HISTORY_DIR.exists():
        return []
    runs = []
    for path in sorted(HISTORY_DIR.glob("*.json"), reverse=True)[:limit]:
        r = _read_run(path)
        if not r:
            continue
        dests = Counter(_dest_name(m["to"]) for m in r["moves"])
        top = ["%s (%d)" % (k, v) for k, v in dests.most_common(4)]
        if len(dests) > 4:
            top.append("+%d more" % (len(dests) - 4))
        runs.append({"id": r["id"], "time": r["time"], "trigger": r.get("trigger", "manual"),
                     "count": len(r["moves"]), "undone": r.get("undone", False), "summary": ", ".join(top)})
    return runs


def undo(run_id=None):
    """Undo one run (the latest not yet undone if no id is given)."""
    target = None
    if HISTORY_DIR.exists():
        for path in sorted(HISTORY_DIR.glob("*.json"), reverse=True):
            r = _read_run(path)
            if r and not r.get("undone") and (run_id is None or r["id"] == run_id):
                target = (path, r)
                break
    if not target:
        return {"restored": 0, "errors": [], "message": "Nothing to undo."}
    path, r = target
    restored, errors = 0, []
    for m in reversed(r["moves"]):
        src, dst = Path(m["to"]), Path(m["from"])
        if not os.path.lexists(str(src)):
            errors.append("%s is no longer there" % src.name)
            continue
        try:
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(src), str(free_name(dst)))
            restored += 1
        except OSError as e:
            errors.append("%s: %s" % (src.name, e.strerror or e))
    for d in sorted(r.get("created_dirs", []), key=len, reverse=True):
        try:
            os.rmdir(d)  # only removes folders we made that are now empty
        except OSError:
            pass
    r["undone"] = True
    path.write_text(json.dumps(r, indent=2), encoding="utf-8")
    return {"restored": restored, "errors": errors, "message": "Put back %d file(s)." % restored}


# ---------- duplicates ----------

def _hash(path):
    h = hashlib.sha256()
    try:
        with open(path, "rb") as fh:
            for chunk in iter(lambda: fh.read(1 << 20), b""):
                h.update(chunk)
    except OSError:
        return None
    return h.hexdigest()


def find_duplicates(folders, max_files=50000):
    """Identical files (same content) inside the folders and their subfolders."""
    by_size, seen, count = {}, set(), 0
    for f in folders:
        base = expand(f)
        if not base.is_dir() or is_protected(base):
            continue
        for root, dirs, files in os.walk(str(base)):
            dirs[:] = [d for d in dirs if not d.startswith(".") and not d.endswith(".app")]
            for fn in files:
                if fn.startswith(".") or count >= max_files:
                    continue
                p = os.path.join(root, fn)
                real = os.path.realpath(p)
                if real in seen:
                    continue
                seen.add(real)
                try:
                    st = os.lstat(p)
                except OSError:
                    continue
                if not stat.S_ISREG(st.st_mode) or st.st_size == 0:
                    continue
                by_size.setdefault(st.st_size, []).append((p, st.st_mtime))
                count += 1
    groups = []
    for size, items in by_size.items():
        if len(items) < 2:
            continue
        by_hash = {}
        for p, mtime in items:
            digest = _hash(p)
            if digest:
                by_hash.setdefault(digest, []).append({"path": p, "short": short(p), "mtime": mtime})
        for files in by_hash.values():
            if len(files) > 1:
                files.sort(key=lambda x: (x["mtime"], len(x["path"])))  # oldest first = suggested keeper
                groups.append({"size": size, "files": files})
    groups.sort(key=lambda g: -g["size"] * (len(g["files"]) - 1))
    return groups


def move_to_trash(paths):
    trashed, errors = [], []
    for p in paths:
        path = Path(p)
        if not os.path.lexists(str(path)):
            continue
        if IS_MAC:
            r = subprocess.run(["osascript", "-e", 'tell application "Finder" to delete POSIX file %s' % applescript_str(path)],
                               capture_output=True, text=True)
            if r.returncode == 0:
                trashed.append(p)
                continue
        bin_dir = Path.home() / ".Trash" if IS_MAC else DATA_DIR / "trash"
        try:
            bin_dir.mkdir(parents=True, exist_ok=True)
            shutil.move(str(path), str(free_name(bin_dir / path.name)))
            trashed.append(p)
        except OSError as e:
            errors.append("%s: %s" % (path.name, e.strerror or e))
    return trashed, errors


# ---------- auto run (launchd) ----------

def schedule_installed():
    return PLIST_PATH.exists()


def set_schedule(schedule):
    if not IS_MAC:
        return "Auto run only works on a Mac."
    uid = os.getuid()
    subprocess.run(["launchctl", "bootout", "gui/%d/%s" % (uid, PLIST_LABEL)], capture_output=True)
    if not schedule.get("enabled"):
        if PLIST_PATH.exists():
            PLIST_PATH.unlink()
        return "Auto run is off."
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    job = {
        "Label": PLIST_LABEL,
        "ProgramArguments": [sys.executable, str(HERE / "organiser.py"), "--scheduled"],
        "StandardOutPath": str(DATA_DIR / "autorun.log"),
        "StandardErrorPath": str(DATA_DIR / "autorun.log"),
    }
    if schedule.get("frequency") == "hourly":
        job["StartInterval"] = 3600
        when = "every hour"
    else:
        job["StartCalendarInterval"] = {"Hour": schedule["hour"], "Minute": schedule["minute"]}
        when = "every day at %02d:%02d" % (schedule["hour"], schedule["minute"])
    PLIST_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(str(PLIST_PATH), "wb") as fh:
        plistlib.dump(job, fh)
    r = subprocess.run(["launchctl", "bootstrap", "gui/%d" % uid, str(PLIST_PATH)], capture_output=True, text=True)
    if r.returncode != 0:
        subprocess.run(["launchctl", "load", "-w", str(PLIST_PATH)], capture_output=True)
    return "Auto run is on, %s." % when


# ---------- command line ----------

def main(argv=None):
    p = argparse.ArgumentParser(description="All in one Mac sorter")
    p.add_argument("folders", nargs="*", help="folders to sort (default: from your settings)")
    p.add_argument("--dry-run", action="store_true", help="preview only")
    p.add_argument("--undo", action="store_true", help="undo the last run")
    p.add_argument("--scheduled", action="store_true", help=argparse.SUPPRESS)
    args = p.parse_args(argv)
    cfg = load_config()

    if args.undo:
        res = undo()
        print(res["message"])
        for e in res["errors"]:
            print("  !", e)
        notify("Organiser", res["message"])
        return

    moves, problems = plan(cfg, args.folders or None)
    for pr in problems:
        print("!", pr)
    for m in moves:
        print("  %s  ->  %s" % (m["name"], m["dest_label"]))
    if args.dry_run:
        print("\nPreview only, nothing was moved.")
        return
    done, errors, _ = apply(moves, "auto" if args.scheduled else "quick")
    for e in errors:
        print("  !", e)
    msg = "Sorted %d file(s)." % len(done) if done else "Already tidy, nothing to move."
    print("\n" + msg + (" Undo with: python3 organiser.py --undo" if done else ""))
    if cfg.get("notifications", True) and (done or not args.scheduled):
        notify("Organiser", msg)


if __name__ == "__main__":
    main()
