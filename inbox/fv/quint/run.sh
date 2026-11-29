#!/usr/bin/env bash
# Reproduce the BayLeaf Inboxes Quint results. See README.md for what each line shows.
# Default: typecheck + deterministic scenarios + short simulations (no Java, ~5 min).
# LONG=1 adds the multi-core Java runs (TLC/Apalache), each capped by `timeout`;
# they saturate every core and did NOT finish exhaustively in 25-30 minutes.
# Requires node and `npm i -g @informalsystems/quint` (0.35.0 used); LONG=1 needs a
# JDK (OpenJDK 27 used; quint fetches Apalache 0.62.4 / TLC into ~/.quint).
set -u
cd "$(dirname "$0")"
SPEC=inbox.qnt
SAMPLES="${SAMPLES:-20000}"
STEPS="${STEPS:-200}"

quint --version

echo "### 1. typecheck"
quint typecheck "$SPEC" || exit 1

echo "### 2. deterministic scenarios (hazard replays, witnesses, sanity)"
quint test --main=scenarios "$SPEC"              # as built: H1, H2 reproduce
quint test --main=scenarios_daily "$SPEC"        # as built: H3 reproduces
quint test --main=scenarios_fixed "$SPEC"        # fixed: same interleavings, invariants hold
quint test --main=scenarios_fixed_daily "$SPEC"  # fixed: H3 interleaving refused

sim() { # module step invariant
  printf '%-12s %-14s %-24s ' "$1" "$2" "$3"
  quint run --main="$1" --step="$2" --invariant="$3" --max-samples="$SAMPLES" \
    --max-steps="$STEPS" "$SPEC" 2>&1 | grep -E '^\[(ok|violation)' | head -1
}

echo "### 3. randomized simulation (quint run, Rust backend)"
sim main stepDeliver C1_NoAck            # coverage: MUST be a violation
sim main step        C1_NoAck            # full step: shows the coverage problem
for st in step stepDeliver stepLifecycle; do sim main "$st" Safety; done
sim main stepDeliver I6_AckDurable       # H1, found without guidance
sim main stepDeliver I7_NoFalseNotFound  # H2, found without guidance
sim daily_skew1 stepDeliver I2_DailyCap  # H3 with skew
sim daily_skew0 stepDeliver I2_DailyCap  # H3 needs skew/delay
echo "### 3b. the fix (FIXED = true), same budget"
sim fixed stepDeliver   C1_NoAck         # coverage: MUST be a violation
sim fixed stepDeliver   I6_AckDurable
sim fixed stepDeliver   I7_NoFalseNotFound
sim fixed stepLifecycle I6_AckDurable
sim fixed stepLifecycle I7_NoFalseNotFound
sim fixed stepLifecycle Safety
sim fixed_daily stepDeliver I2_DailyCap

if [ "${LONG:-0}" = 1 ]; then
  export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk}"
  export PATH="$JAVA_HOME/bin:$PATH"
  java -version 2>&1 | head -1
  echo "### 4. explicit-state BFS (TLC), capped at 25 min each; reports depth reached"
  timeout 1500 quint verify --backend=tlc --main=main  --invariant=Safety "$SPEC" 2>&1 | grep -E 'Progress|violat|Error|Finished' | tail -2
  timeout 1500 quint verify --backend=tlc --main=small --invariant=Safety "$SPEC" 2>&1 | grep -E 'Progress|violat|Error|Finished' | tail -2
  echo "### 5. bounded symbolic check (Apalache), 3 steps"
  quint verify --main=main --invariant=I1_CountersMatch --max-steps=3 "$SPEC" 2>&1 | grep -E '^\[(ok|violation)'
  rm -rf _apalache-out
  echo "TLC leaves multi-GB checkpoints under \$TMPDIR/quint-tlc-*; delete them afterwards."
fi
