#!/usr/bin/env python3
"""Mac Organiser control panel.

Starts a small private web server on this computer only (127.0.0.1) and opens
the control panel in your browser. It closes itself a few minutes after you
close the tab. Standard library only.
"""
import json
import secrets
import sys
import threading
import time
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess

import organiser as core

HERE = Path(__file__).resolve().parent
STATE_FILE = core.DATA_DIR / "server.json"
IDLE_SECONDS = 240  # quit this long after the last sign of an open tab
TOKEN = secrets.token_urlsafe(24)
last_beat = [time.time()]


# ---------- actions the page can ask for ----------

def state(_body):
    cfg = core.load_config()
    return {
        "config": cfg,
        "defaults": core.load_defaults(),
        "folder_status": folder_status(cfg),
        "is_mac": core.IS_MAC,
        "data_dir": core.short(core.DATA_DIR),
        "schedule_installed": core.schedule_installed(),
    }


def folder_status(cfg):
    return {f: core.expand(f).is_dir() for f in cfg.get("folders", [])}


def save(body):
    cfg = core.save_config(body["config"])
    return {"config": cfg, "folder_status": folder_status(cfg)}


def reset(_body):
    cfg = core.save_config(core.load_defaults())
    core.set_schedule(cfg["schedule"])
    return {"config": cfg, "folder_status": folder_status(cfg)}


def preview(_body):
    cfg = core.load_config()
    moves, problems = core.plan(cfg)
    return {"moves": moves, "problems": problems, "folders": [core.short(core.expand(f)) for f in cfg["folders"]]}


def organise(body):
    cfg = core.load_config()
    moves, problems = core.plan(cfg)
    only = body.get("only")
    if only is not None:
        wanted = set(only)
        moves = [m for m in moves if m["from"] in wanted]
    done, errors, run_id = core.apply(moves, "manual")
    return {"moved": len(done), "errors": errors + problems, "run": run_id}


def history(_body):
    return {"runs": core.list_runs()}


def undo(body):
    return core.undo(body.get("id"))


def duplicates(_body):
    return {"groups": core.find_duplicates(core.load_config()["folders"])}


def trash(body):
    roots = [str(core.expand(f)).rstrip("/") + "/" for f in core.load_config()["folders"]]
    paths = [p for p in body.get("paths", []) if any(p.startswith(r) for r in roots)]
    done, errors = core.move_to_trash(paths)
    return {"trashed": len(done), "errors": errors}


def schedule(body):
    cfg = core.load_config()
    cfg["schedule"] = body["schedule"]
    cfg = core.save_config(cfg)
    return {"message": core.set_schedule(cfg["schedule"]), "config": cfg,
            "schedule_installed": core.schedule_installed()}


def pick(body):
    if not core.IS_MAC:
        return {"path": None, "error": "The folder picker only works on a Mac. Type the path instead."}
    prompt = core.applescript_str(body.get("prompt") or "Choose a folder")
    r = subprocess.run(["osascript", "-e", "activate", "-e", "POSIX path of (choose folder with prompt %s)" % prompt],
                       capture_output=True, text=True)
    if r.returncode != 0:
        return {"path": None}  # cancelled
    path = r.stdout.strip()
    if len(path) > 1:
        path = path.rstrip("/")
    return {"path": core.short(path)}


def reveal(body):
    p = core.expand(body.get("path", ""))
    if core.IS_MAC and p.exists():
        subprocess.run(["open", str(p)] if p.is_dir() else ["open", "-R", str(p)], capture_output=True)
        return {"ok": True}
    return {"ok": False, "error": "Can't open that here."}


def beat(_body):
    last_beat[0] = time.time()
    return {"ok": True}


ACTIONS = {
    "state": state, "save": save, "reset": reset, "preview": preview, "organise": organise,
    "history": history, "undo": undo, "duplicates": duplicates, "trash": trash,
    "schedule": schedule, "pick": pick, "reveal": reveal, "beat": beat,
}


# ---------- web server ----------

class Handler(BaseHTTPRequestHandler):
    server_version = "Organiser"

    def log_message(self, *args):
        pass

    def _host_ok(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("127.0.0.1", "localhost")

    def _send(self, code, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self._host_ok():
            return self._send(403, {"error": "forbidden"})
        if self.path in ("/", "/index.html"):
            html = (HERE / "ui.html").read_text(encoding="utf-8").replace("__TOKEN__", TOKEN)
            last_beat[0] = time.time()
            return self._send(200, html.encode("utf-8"), "text/html")
        if self.path == "/ping":
            return self._send(200, {"ok": True})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        if not self._host_ok() or self.headers.get("X-Token") != TOKEN:
            return self._send(403, {"error": "forbidden"})
        name = self.path.rsplit("/", 1)[-1]
        if name == "quit":
            self._send(200, {"ok": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return
        action = ACTIONS.get(name)
        if not action:
            return self._send(404, {"error": "not found"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(length) or b"{}")
            self._send(200, action(body))
        except Exception as e:  # show the problem in the page instead of crashing
            self._send(500, {"error": str(e)})


def running_instance():
    try:
        info = json.loads(STATE_FILE.read_text())
        urllib.request.urlopen(info["url"] + "ping", timeout=1)
        return info["url"]
    except Exception:
        return None


def watchdog(server):
    while True:
        time.sleep(5)
        if time.time() - last_beat[0] > IDLE_SECONDS:
            server.shutdown()
            return


def main():
    no_browser = "--no-browser" in sys.argv
    existing = running_instance()
    if existing:
        if not no_browser:
            webbrowser.open(existing)
        print("Organiser is already open at", existing)
        return
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    url = "http://127.0.0.1:%d/" % server.server_address[1]
    core.DATA_DIR.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps({"url": url}))
    threading.Thread(target=watchdog, args=(server,), daemon=True).start()
    print("Organiser is running at", url, flush=True)
    if not no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        try:
            STATE_FILE.unlink()
        except OSError:
            pass


if __name__ == "__main__":
    main()
