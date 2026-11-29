#!/usr/bin/env bash
# Run each command in rooms.als headless with Alloy 6.2.0, in parallel, one JVM per
# command, then print a verdict table. Usage: ./run.sh [command-name ...]
set -euo pipefail
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk}"
export PATH="$JAVA_HOME/bin:$PATH"
JAR="${ALLOY_JAR:-$HOME/.local/share/alloy/alloy-6.2.0.jar}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${OUT:-$HERE/out}"
SOLVER="${SOLVER:-glucose}"
JOBS="${JOBS:-6}"
mkdir -p "$OUT"
if [ $# -gt 0 ]; then CMDS="$*"; else
  CMDS=$(grep -oE '^(check|run) [A-Za-z0-9_]+' "$HERE/rooms.als" | awk '{print $2}'); fi
printf '%s\n' $CMDS | xargs -P "$JOBS" -I{} sh -c \
  'rm -rf "$2/{}"; java --enable-native-access=ALL-UNNAMED -jar "$0" exec -f -q -s "$1" -t text -c "{}" -o "$2/{}" "$3" > "$2/{}.log" 2>&1 || true' \
  "$JAR" "$SOLVER" "$OUT" "$HERE/rooms.als"
fail=0
for c in $CMDS; do python3 - "$OUT/$c/receipt.json" "$c" <<'PY' || fail=1
import json, sys
try:
    r = json.load(open(sys.argv[1]))
except Exception as e:
    print(f"{sys.argv[2]:32s} ERROR (see {sys.argv[2]}.log)"); sys.exit(1)
for name, c in r["commands"].items():
    sols = c.get("solution") or []
    sat = any(s.get("instances") for s in sols)
    ms = sum(s.get("duration", 0) for s in sols)
    if c["type"] == "check":
        v = "COUNTEREXAMPLE" if sat else "holds in scope"
    else:
        v = "SAT (instance)" if sat else "UNSAT (vacuous!)"
    print(f"{name:32s} {c['type']:5s} {v:18s} {ms/1000:7.1f}s")
PY
done
# Verdicts are reported, not judged (some counterexamples are expected); exit
# nonzero only when a command failed to run or produced no valid receipt.
exit $fail
