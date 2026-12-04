#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""Record one take of a walkthrough in a Cua/Lume macOS guest.

Inputs:  steps.json: actions click, hover, scroll, type (targets found on screen
         by OCR text or given as a point), wait, wait_text (until text shows or,
         with gone, leaves), shell (a controller-only guest command) and claim
         (reads the sign-in request code into TAKE/claim.json for host approval)
Outputs: TAKE/take.mov (guest screen, no pointer), TAKE/events.json (click log),
         TAKE/shots/*.png (the screenshot each target was resolved from).

The real pointer is moved for each click, so hover states are genuine, but
the guest recorder (screenrec.swift, ScreenCaptureKit with showsCursor off)
leaves it out of the video; render.py draws a synthetic cursor instead.
Event times are seconds since the recorder reported it had started; each
action logs when its tool call began and returned ("t0", "t1").

Usage: record.py --ctl CTL_DIR --steps steps.json --take TAKE_DIR
CTL_DIR holds: token (spacesd bearer), ip, askpass, known_hosts, and the
spacesd tunnel must listen on 127.0.0.1:13211 (see README).
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import signal
import subprocess
import sys
import re
import time
from pathlib import Path

CUA = "/Applications/Cua Spaces.app/Contents/MacOS/cua"
URL = "http://127.0.0.1:13211"
HERE = Path(__file__).resolve().parent
OCR = HERE / "ocr"
GUEST_MOV = "/Users/lume/take.mov"
GUEST_REC = "/Users/lume/screenrec"  # built from screenrec.swift in the guest


class Guest:
    def __init__(self, ctl: Path):
        self.ctl = ctl
        self.env = dict(os.environ, CUA_ENV_TOKEN=(ctl / "token").read_text().strip())

    def tool(self, name: str, args: dict | None = None) -> dict:
        body = json.dumps({"name": name, "argumentsJson": json.dumps(args or {})})
        out = subprocess.run([CUA, "spacesd", "call", URL, "DriverService/CallTool", body],
                             env=self.env, capture_output=True, text=True, check=True).stdout
        return json.loads(out)

    def shot(self, path: Path) -> None:
        d = self.tool("get_desktop_state", {"max_image_dimension": 1280})
        for c in d["content"]:
            if "image" in c:
                path.write_bytes(base64.b64decode(c["image"]["data"]))
                return
        raise RuntimeError("no screenshot in get_desktop_state reply")

    def move(self, x: float, y: float) -> None:
        self.tool("move_cursor", {"scope": "desktop", "delivery_mode": "foreground", "x": x, "y": y})

    def click(self, x: float, y: float) -> None:
        # foreground: otherwise a click over a window that is not in front is refused (silently).
        self.tool("click", {"target": {"kind": "desktop", "display_id": "primary"}, "x": x, "y": y,
                            "delivery_mode": "foreground"})

    def start_capture(self) -> subprocess.Popen:
        return subprocess.Popen([CUA, "spacesd", "exec", "-i", URL, "--",
                                 GUEST_REC, GUEST_MOV],
                                env=self.env, stdin=subprocess.PIPE,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    def fetch(self, remote: str, local: Path) -> None:
        ip = (self.ctl / "ip").read_text().strip()
        env = dict(os.environ, SSH_ASKPASS=str(self.ctl / "askpass"), SSH_ASKPASS_REQUIRE="force")
        subprocess.run(["scp", "-q", "-o", f"UserKnownHostsFile={self.ctl / 'known_hosts'}",
                        f"lume@{ip}:{remote}", str(local)], env=env, check=True)


def vm_gsh(ctl: Path, cmd: str) -> str:
    ip = (ctl / "ip").read_text().strip()
    env = dict(os.environ, SSH_ASKPASS=str(ctl / "askpass"), SSH_ASKPASS_REQUIRE="force", DISPLAY=":0")
    return subprocess.run(["ssh", "-o", "StrictHostKeyChecking=no", "-o", f"UserKnownHostsFile={ctl / 'known_hosts'}",
                           "-o", "LogLevel=ERROR", f"lume@{ip}", cmd], env=env, capture_output=True,
                          text=True, check=True).stdout


def ocr(png: Path) -> list[dict]:
    if not OCR.exists():  # first use on a fresh checkout (vm.py prep, gx.py, record.py)
        subprocess.run(["swiftc", "-O", str(HERE / "ocr.swift"), "-o", str(OCR)], check=True)
    return json.loads(subprocess.run([str(OCR), str(png)], capture_output=True,
                                     text=True, check=True).stdout)


def resolve(target: dict, lines: list[dict]) -> tuple[float, float] | None:
    """Centre of the matching OCR line, in screen points (screenshots are 1280 wide)."""
    if "point" in target:
        return tuple(target["point"])
    wants = target["text"] if isinstance(target["text"], list) else [target["text"]]
    hits = [l for l in lines for w in wants
            if (l["text"].strip() == w if target.get("exact") else w in l["text"])]
    if "region" in target:
        x0, y0, x1, y1 = target["region"]
        hits = [l for l in hits if x0 <= l["x"] + l["w"] / 2 <= x1 and y0 <= l["y"] + l["h"] / 2 <= y1]
    if not hits:
        return None
    hits.sort(key=lambda l: (l["y"], l["x"]))
    h = hits[target.get("nth", 0)]
    if target.get("anchor") == "left":  # e.g. a chevron glyph at the start of the line
        return h["x"] + h["h"] / 2, h["y"] + h["h"] / 2
    return h["x"] + h["w"] / 2, h["y"] + h["h"] / 2


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ctl", type=Path, required=True)
    ap.add_argument("--steps", type=Path, required=True)
    ap.add_argument("--take", type=Path, required=True)
    a = ap.parse_args()
    spec = json.loads(a.steps.read_text())
    a.take.mkdir(parents=True, exist_ok=True)
    (a.take / "shots").mkdir(exist_ok=True)
    g = Guest(a.ctl)

    # Park the pointer somewhere neutral before capture starts.
    g.move(1180, 400)
    cap = g.start_capture()
    line = cap.stdout.readline()
    t0 = time.monotonic()
    if not line.startswith("started"):
        raise SystemExit(f"recorder did not start: {line!r}")
    now = lambda: round(time.monotonic() - t0, 3)
    events: list[dict] = [{"t": 0.0, "kind": "capture_start", "note": line.strip()}]
    time.sleep(2.0)
    pointer = (1180.0, 400.0)
    try:
        for i, st in enumerate(spec["steps"]):
            print(f"[{now():7.2f}] {st['id']}", file=sys.stderr)
            act = st["action"]
            shot = a.take / "shots" / f"{i:02d}-{st['id']}.png"
            if act == "wait":
                events.append({"t": now(), "kind": "mark", "id": st["id"], "at": list(pointer)})
                time.sleep(st["seconds"])
                continue
            if act == "shell":  # controller-only guest command (off camera in the edit)
                vm_gsh(a.ctl, st["cmd"])
                events.append({"t": now(), "kind": "mark", "id": st["id"], "at": list(pointer)})
                time.sleep(st.get("settle", 1.0))
                continue
            if act == "wait_text":  # until text shows (or, with gone, until it leaves)
                deadline = time.monotonic() + st.get("timeout", 30)
                last_seen = now()
                while True:
                    ts = now()
                    g.shot(shot)
                    here = resolve(st["target"], ocr(shot)) is not None
                    if here != bool(st.get("gone")):
                        break
                    last_seen = ts
                    if time.monotonic() > deadline:
                        raise SystemExit(f"timed out waiting in step {st['id']}")
                    time.sleep(0.3)
                events.append({"t": ts, "t0": last_seen, "t1": ts, "kind": "mark", "id": st["id"],
                               "at": list(pointer)})
                time.sleep(st.get("settle", 0.5))
                continue
            if act == "claim":  # read the request code off screen for the host-side approval
                g.shot(shot)
                text = " ".join(l["text"] for l in ocr(shot))
                m = re.search(r"claim\?c=([A-Z0-9]{4}-[A-Z0-9]{4})", text) or re.search(r"\b([A-Z0-9]{4}-[A-Z0-9]{4})\b", text)
                if not m:
                    raise SystemExit("no request code on screen")
                code = m.group(1)
                (a.take / "claim.json").write_text(json.dumps(
                    {"code": code, "url": f"https://api.bayleaf.dev/auth/claim?c={code}", "t": now()}))
                print(f"           request code {code}: approve it now", file=sys.stderr)
                events.append({"t": now(), "kind": "mark", "id": st["id"], "at": list(pointer)})
                continue
            deadline = time.monotonic() + st.get("timeout", 10)
            while True:
                g.shot(shot)
                pt = resolve(st["target"], ocr(shot))
                if pt or time.monotonic() > deadline:
                    break
                time.sleep(0.7)
            if not pt:
                raise SystemExit(f"target not found for step {st['id']}: {st['target']}")
            a0 = now(); g.move(*pt); a1 = now()
            events.append({"t": round((a0 + a1) / 2, 3), "t0": a0, "t1": a1, "kind": "move",
                           "id": st["id"], "at": list(pt), "from": list(pointer)})
            pointer = pt
            time.sleep(st.get("hover", 0.8))
            if act == "hover":
                time.sleep(st.get("settle", 1.0))
                continue
            a0 = now()
            if act == "click":
                g.click(*pt)
            elif act == "scroll":
                g.tool("scroll", {"target": {"kind": "desktop", "display_id": "primary"}, "x": pt[0], "y": pt[1],
                                  "direction": st.get("direction", "down"), "amount": st.get("amount", 10),
                                  "delivery_mode": "foreground"})
            elif act == "type":
                g.click(*pt)
                time.sleep(0.4)
                g.tool("type_text", {"text": st["text"], "scope": "desktop", "delay_ms": st.get("delay_ms", 110)})
            else:
                raise SystemExit(f"unknown action {act}")
            a1 = now()
            events.append({"t": round((a0 + a1) / 2, 3), "t0": a0, "t1": a1, "kind": act,
                           "id": st["id"], "at": list(pt)})
            time.sleep(st.get("settle", 2.0))
    finally:
        events.append({"t": now(), "kind": "capture_stop"})
        cap.send_signal(signal.SIGINT)
        cap.wait(timeout=30)
        (a.take / "events.json").write_text(json.dumps({"screen": spec["screen"], "events": events}, indent=1))
        time.sleep(1)
        g.fetch(GUEST_MOV, a.take / "take.mov")  # also after a failed step, for diagnosis
    print(f"wrote {a.take / 'take.mov'} and events.json", file=sys.stderr)


if __name__ == "__main__":
    main()
