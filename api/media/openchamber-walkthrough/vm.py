#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""Make, prepare and remove the Lume macOS guest that record.py films.

  vm.py create          clone the Cua base, 2560x1440 virtual display, 6 CPU, 12 GB
  (caller)              lume run NAME --no-display          <- long-running, background it
  vm.py ip              wait for the guest's IP; write CTL/ip
  (caller)              ssh tunnel to spacesd (vm.py prints the command)  <- background it
  vm.py prep            everything inside the guest; leaves Safari on the launcher page
  vm.py reset           remove the extension and put Safari back in front (between takes)
  vm.py destroy         stop and delete the guest

State lives in CTL (default $WALKTHROUGH_WORK/ctl, outside git): name, ip, token,
askpass (the Cua base image's default login), known_hosts.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import secrets
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from record import CUA, URL, Guest, ocr, resolve  # noqa: E402

LUME = os.path.expanduser(os.environ.get("LUME", "~/.cua/runtimes/lume/0.7.0/lume.app/Contents/MacOS/lume"))
WORK = Path(os.environ.get("WALKTHROUGH_WORK", "~/.local/state/bayleaf-ops/openchamber-walkthrough")).expanduser()
BASE = "cua-base-57b1d14676cd"
DMG_URL = "https://github.com/openchamber/openchamber/releases/download/v2.8.2/OpenChamber-2.8.2-mac-arm64.dmg"
DMG_SHA256 = "4390e482bd9033d9c3dd30d5b6c4d1b7d4b8ec2dd8c218b04f55392dcf1726cd"  # GitHub asset digest
LAUNCHER = "https://api.bayleaf.dev/openchamber"


def ssh_env(ctl: Path) -> dict:
    return dict(os.environ, SSH_ASKPASS=str(ctl / "askpass"), SSH_ASKPASS_REQUIRE="force", DISPLAY=":0")


def ssh_base(ctl: Path) -> list[str]:
    return ["-o", "StrictHostKeyChecking=no", "-o", f"UserKnownHostsFile={ctl / 'known_hosts'}",
            "-o", "LogLevel=ERROR"]


def gsh(ctl: Path, cmd: str) -> str:
    ip = (ctl / "ip").read_text().strip()
    return subprocess.run(["ssh", *ssh_base(ctl), f"lume@{ip}", cmd], env=ssh_env(ctl),
                          capture_output=True, text=True, check=True).stdout


def gcp(ctl: Path, local: Path, remote: str) -> None:
    ip = (ctl / "ip").read_text().strip()
    subprocess.run(["scp", "-q", *ssh_base(ctl), str(local), f"lume@{ip}:{remote}"],
                   env=ssh_env(ctl), check=True)


def lume(*args: str) -> str:
    return subprocess.run([LUME, *args], capture_output=True, text=True, check=True).stdout


def guest_info(name: str) -> dict:
    d = json.loads(lume("get", name, "--format", "json"))
    return d[0] if isinstance(d, list) else d


def create(ctl: Path) -> None:
    name = f"bayleaf-video-{secrets.token_hex(3)}"
    lume("clone", BASE, name)
    lume("set", name, "--display", "2560x1440", "--cpu", "6", "--memory", "12")
    (ctl / "name").write_text(name)
    (ctl / "askpass").write_text("#!/bin/sh\necho lume\n")
    (ctl / "askpass").chmod(0o700)
    print(name)
    print(f"next, in the background: {LUME} run {name} --no-display")


def wait_ip(ctl: Path) -> None:
    name = (ctl / "name").read_text().strip()
    for _ in range(120):
        ip = guest_info(name).get("ipAddress")
        if ip:
            (ctl / "ip").write_text(ip)
            try:
                gsh(ctl, "true")
                break
            except subprocess.CalledProcessError:
                pass
        time.sleep(2)
    else:
        raise SystemExit("guest never answered over ssh")
    print(ip)
    print("next, in the background: ssh " + " ".join(ssh_base(ctl)) +
          f" -N -L 127.0.0.1:13211:127.0.0.1:3211 lume@{ip}   (with SSH_ASKPASS={ctl / 'askpass'})")


def dismiss_capture_consent(g: Guest, ctl: Path, seconds: float = 20) -> None:
    """macOS 26 asks once whether Cua Spacesd may capture the screen directly; allow it."""
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        shot = ctl / "prep.png"
        g.shot(shot)
        lines = ocr(shot)
        if any("bypass the system private" in l["text"] or "requesting to bypass" in l["text"] for l in lines):
            pt = resolve({"text": "Allow", "exact": True}, lines)
            if pt:
                g.click(*pt)
                print("allowed the spacesd screen-capture consent")
                time.sleep(1.5)
                continue
        time.sleep(2)
    (ctl / "prep.png").unlink(missing_ok=True)


def prep(ctl: Path) -> None:
    # spacesd: claim it with a fresh bearer token.
    # (A rerun keeps the token it already set: spacesd only lets the current holder re-init.)
    if not (ctl / "token").exists():
        tok = secrets.token_hex(24)
        subprocess.run([CUA, "spacesd", "call", URL, "SystemService/Init", json.dumps({"token": tok})],
                       check=True, capture_output=True)
        (ctl / "token").write_text(tok)
        (ctl / "token").chmod(0o600)
    g = Guest(ctl)

    # Retina-style 1280x720 points at 2x: readable UI, 2560x1440 pixels to zoom into.
    gcp(ctl, HERE / "setres.swift", "/Users/lume/setres.swift")
    gcp(ctl, HERE / "screenrec.swift", "/Users/lume/screenrec.swift")
    print(gsh(ctl, "cd ~ && swiftc -O setres.swift -o setres && swiftc -O screenrec.swift -o screenrec 2>/dev/null"
                   " && ./setres 1280 720 | tail -1").strip())

    # OpenChamber from the official DMG, checksum-verified on the host.
    dl = ctl / "dl"
    dl.mkdir(exist_ok=True)
    dmg = dl / Path(DMG_URL).name
    if not dmg.exists():
        subprocess.run(["curl", "-sSL", "-o", str(dmg), DMG_URL], check=True)
    if hashlib.sha256(dmg.read_bytes()).hexdigest() != DMG_SHA256:
        raise SystemExit("DMG checksum mismatch")
    gcp(ctl, dmg, "/tmp/oc.dmg")
    print(gsh(ctl, "hdiutil attach -nobrowse -quiet /tmp/oc.dmg -mountpoint /tmp/ocm"
                   " && ditto /tmp/ocm/OpenChamber.app /Applications/OpenChamber.app"
                   " && hdiutil detach -quiet /tmp/ocm && rm /tmp/oc.dmg"
                   " && codesign --verify --deep --strict /Applications/OpenChamber.app && echo codesign ok").strip())

    # A tidy desktop: no widgets. Then first-launch OpenChamber off camera.
    gsh(ctl, "defaults write com.apple.WindowManager StandardHideWidgets -bool true;"
             " defaults write com.apple.WindowManager StageManagerHideWidgets -bool true;"
             " killall WindowManager; true")
    # By path: "open -a" can miss an app LaunchServices has not registered yet.
    gsh(ctl, "open /Applications/OpenChamber.app")
    time.sleep(10)
    if "OpenChamber" not in gsh(ctl, "pgrep -lf /Applications/OpenChamber.app/Contents/MacOS/ || true"):
        raise SystemExit("OpenChamber did not start")
    dismiss_capture_consent(g, ctl)

    # The driver's own agent-cursor overlay would show up in the recording.
    st = json.loads(g.tool("get_agent_cursor_state")["structuredJson"])
    g.tool("set_agent_cursor_enabled", {"session": st["session"], "enabled": False})

    gsh(ctl, f"open -a Safari '{LAUNCHER}'")
    time.sleep(6)
    g.move(1180, 400)
    print("ready: Safari is on the launcher page, OpenChamber is running behind it")


def reset(ctl: Path) -> None:
    """Remove the BayLeaf extension through the UI, close Settings, bring Safari back."""
    g = Guest(ctl)
    gsh(ctl, "open -a OpenChamber")
    time.sleep(2)
    for want in ({"text": "BayLeaf", "exact": True, "region": [320, 100, 1280, 600]},
                 {"text": ["Remove", "• Remove"], "exact": True, "region": [320, 100, 1280, 200]}):
        shot = ctl / "reset.png"
        g.shot(shot)
        pt = resolve(want, ocr(shot))
        if not pt:
            print(f"reset: did not find {want['text']}; is the extension installed?")
            break
        g.click(*pt)
        time.sleep(1.5)
    (ctl / "reset.png").unlink(missing_ok=True)
    g.click(1200, 91)  # the Settings sheet's close button at 1280x720 points
    time.sleep(1)
    gsh(ctl, "open -a Safari; rm -f ~/take.mov")
    g.move(1180, 400)


def destroy(ctl: Path) -> None:
    name = (ctl / "name").read_text().strip()
    subprocess.run([LUME, "stop", name], capture_output=True)
    time.sleep(2)
    lume("delete", name, "--force")
    for f in ("name", "ip", "token", "known_hosts"):
        (ctl / f).unlink(missing_ok=True)
    print(f"deleted {name}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["create", "ip", "prep", "reset", "destroy"])
    ap.add_argument("--ctl", type=Path, default=WORK / "ctl")
    a = ap.parse_args()
    a.ctl.mkdir(parents=True, exist_ok=True)
    {"create": create, "ip": wait_ip, "prep": prep, "reset": reset, "destroy": destroy}[a.cmd](a.ctl)


if __name__ == "__main__":
    main()
