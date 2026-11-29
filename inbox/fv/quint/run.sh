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
# Scenario tests assert their own expected outcome (hazard reproduces as built, is
# refused when fixed), so every one must pass.
fail=0
quint test --main=scenarios "$SPEC"              || fail=1  # as built: H1, H2 reproduce
quint test --main=scenarios_daily "$SPEC"        || fail=1  # as built: H3 reproduces
quint test --main=scenarios_fixed "$SPEC"        || fail=1  # fixed: same interleavings, invariants hold
quint test --main=scenarios_fixed_daily "$SPEC"  || fail=1  # fixed: H3 interleaving refused

sim() { # module step invariant expected(ok|violation|any)
  printf '%-12s %-14s %-24s ' "$1" "$2" "$3"
  local got
  got=$(quint run --main="$1" --step="$2" --invariant="$3" --max-samples="$SAMPLES" \
    --max-steps="$STEPS" "$SPEC" 2>&1 | grep -oE '^\[(ok|violation)' | head -1 | tr -d '[')
  echo "${got:-ERROR}"
  if [ -z "$got" ] || { [ "$4" != any ] && [ "$got" != "$4" ]; }; then
    echo "  expected $4"; fail=1
  fi
}

echo "### 3. randomized simulation (quint run, Rust backend)"
sim main stepDeliver C1_NoAck violation            # coverage: MUST be a violation
sim main step C1_NoAck any            # full step: shows the coverage problem
for st in step stepDeliver stepLifecycle; do sim main "$st" Safety ok; done
sim main stepDeliver I6_AckDurable any       # H1, found without guidance
sim main stepDeliver I7_NoFalseNotFound any  # H2, found without guidance
sim daily_skew1 stepDeliver I2_DailyCap any  # H3 with skew
sim daily_skew0 stepDeliver I2_DailyCap ok  # H3 needs skew/delay
echo "### 3b. the fix (FIXED = true), same budget"
sim fixed stepDeliver C1_NoAck violation         # coverage: MUST be a violation
sim fixed stepDeliver I6_AckDurable ok
sim fixed stepDeliver I7_NoFalseNotFound ok
sim fixed stepLifecycle I6_AckDurable ok
sim fixed stepLifecycle I7_NoFalseNotFound ok
sim fixed stepLifecycle Safety ok
sim fixed_daily stepDeliver I2_DailyCap ok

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

# Hazard replays are deterministic (step 2); sampled as-built hazards may be missed by
# chance, so only the fixed model's clean results and coverage witnesses are enforced.
exit $fail
