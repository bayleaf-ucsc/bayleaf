#!/usr/bin/env python3
"""Summarize an Alloy 6 text trace: per state, print only relations that changed.

Usage: python3 trace.py out/<command>/<command>-solution-0.txt
"""
import re, sys

states, cur = [], None
with open(sys.argv[1]) as f:
    lines = f.readlines()
for line in lines:
    line = line.rstrip("\n")
    m = re.match(r"-+State (\d+)( \(loop\))?-+", line)
    if m:
        cur = {}; states.append((cur, bool(m.group(2)))); continue
    if cur is None or "=" not in line or not line.startswith("this/"):
        continue
    k, v = line.split("=", 1)
    cur[k[len("this/"):]] = v.replace("$0", "").replace("$", "")

prev = {}
for i, (s, loop) in enumerate(states):
    diff = {k: v for k, v in s.items() if prev.get(k) != v}
    if i == 0:
        diff = {k: v for k, v in diff.items() if v != "{}"}
    print(f"-- state {i}" + ("  (lasso loops back here)" if loop else ""))
    for k, v in diff.items():
        print(f"   {k} = {v}")
    prev = s
