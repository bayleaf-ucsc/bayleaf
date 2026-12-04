#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""Poke the guest by hand while authoring steps.json (rehearsals, not takes).

  gx.py shot [OUT.png]          screenshot + OCR lines with centres (screen points)
  gx.py click X Y | gx.py move X Y
  gx.py tool NAME [JSON]        any cua-driver tool
  gx.py sh 'CMD'                shell in the guest
"""
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from record import Guest, ocr  # noqa: E402
import vm  # noqa: E402

CTL = Path(os.environ.get("WALKTHROUGH_WORK", "~/.local/state/bayleaf-ops/openchamber-walkthrough")).expanduser() / "ctl"
g = Guest(CTL)
cmd, *rest = sys.argv[1:]
if cmd == "shot":
    out = Path(rest[0]) if rest else CTL / "gx.png"
    g.shot(out)
    for l in ocr(out):
        print(f"{l['x'] + l['w'] / 2:6.0f} {l['y'] + l['h'] / 2:5.0f}  {l['text']}")
elif cmd == "click":
    g.click(float(rest[0]), float(rest[1]))
elif cmd == "move":
    g.move(float(rest[0]), float(rest[1]))
elif cmd == "tool":
    print(json.dumps(g.tool(rest[0], json.loads(rest[1]) if len(rest) > 1 else {}))[:3000])
elif cmd == "sh":
    print(vm.gsh(CTL, rest[0]))
