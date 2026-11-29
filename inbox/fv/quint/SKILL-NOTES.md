# Candidate skill text: modelling Cloudflare Workers + D1 + R2 + KV in Quint

Terse lessons from the BayLeaf Inboxes spike (2026-11-29, Quint 0.35.0,
OpenJDK 27, Apalache 0.62.4, TLC via `--backend=tlc`). Written to be lifted into
a skill.

## Atomicity mapping (decide this first, write it at the top of the spec)

- One `env.DB.batch([...])` = one atomic action. It is a SQLite transaction;
  later statements see earlier statements' writes. Compute each statement's
  effect on a local `val` and thread it, in order (see `Commit` in `inbox.qnt`).
- One standalone `prepare(...).run()/.first()/.all()` = one atomic action. Two
  of them back to back are TWO actions, even if they sit on adjacent lines:
  the classic bug class is SELECT-then-UPDATE across an `await`.
- `INSERT ... SELECT ... WHERE <guard>` followed by `UPDATE ... WHERE EXISTS
  (row just inserted)` in one batch is a correct reserve pattern: model it as a
  single guarded action and it falls out as an invariant (counters match rows).
- R2 `put` = TWO actions: issue (into an `inflight` set) and land (into the
  object set). Landing must stay enabled after the Worker crashes or sees the
  put throw: providers can complete writes the caller considered failed.
- R2 `delete`, `list` = one action each. Merge a list with an immediately
  following D1 check only if you can argue no relevant write can intervene
  (write the argument in a comment).
- KV (not used here): model as eventually consistent; a read returns any value
  written within the propagation window, so keep a per-key history, not one value.
- Rate-limit bindings are approximate, per data centre pre-filters: abstract them
  away unless the property is about them, and say so.

## Crash and concurrency modelling

- Give every multi-await handler a program counter in a per-request record;
  add one `Crash` action that moves any non-terminal pc to `crashed`. Remote
  side effects already issued (puts) keep going.
- Library functions called from several places (here `removeMessages`) become
  a process keyed by `(caller, id)`, spawned by the caller's SELECT step. This
  exposes the gap between "pick the ids" and "act on them".
- Per-id processes instead of 50-id batches only ADD interleavings: fine for
  safety, mention it.
- Two clocks: SQL `unixepoch()` as the global monotone `now`; every JS
  `Date.now()` read as `now + skew`, skew nondeterministic in `[-S, S]` per read.
  `S >= 1` also stands for the delay between computing a JS timestamp and the
  batch executing. Run the property at `S = 0` and `S = 1` to attribute failures.
- Ghost/history variables (acked set, allocated seq, "ever dead") make
  cross-time properties checkable as state invariants. Never read them in
  code-derived guards.
- Write expected-to-fail invariants for DOCUMENTED windows (late write after
  finalize, event gaps after deletion). If they never fail, your exploration is
  not reaching that depth.

## Exploration: what actually worked

- `quint run` (Rust backend, default in 0.35) is fast (~2k-30k traces/s here)
  but uniform random choice is hopeless when one-shot destructive actions
  (retire, destroy) are enabled: they fire early and nothing else happens.
  ALWAYS add coverage witnesses (`C1_NoAck = acked == Set()`) and check that
  they are violated before believing any "No violation found".
- Fix coverage with restricted step relations (`--step=stepDeliver`) that are
  subsets of `step`. Violations found there are real behaviours of the full
  model; absence of violations is weaker evidence than for the full step.
- Deterministic scenario runs (`run fooTest = init.then(A).then(4.reps(_ => Tick))
  .then(B).expect(pred)`, `quint test --main=...`) are the best way to (a) check
  the model's mechanics and (b) present a counterexample a reader can follow.
- `quint verify` (Apalache, SMT) works on OpenJDK 27, but a spec with maps of
  records, folds and ~35 actions costs ~75 s for 3 steps. Hazards here need
  12+ steps. Use it only shallowly or on a cut-down module.
- `quint verify --backend=tlc` (explicit-state, exhaustive, multicore) is the
  right tool for a small finite configuration: shrink constants (2 messages,
  small clock bound) until it finishes, and report the state count.
- Keep sizes tiny and the clock bounded (`TMAX`); with a bounded clock you can
  only claim results for traces within that horizon.

## Install and syntax pitfalls

- `npm i -g @informalsystems/quint` (warns about protobufjs install scripts;
  harmless for run/test/verify here). Apalache and TLC are downloaded on first
  `verify` into `~/.quint`.
- Homebrew OpenJDK is keg-only: `export JAVA_HOME=/opt/homebrew/opt/openjdk
  PATH=$JAVA_HOME/bin:$PATH`. OpenJDK 27 worked for both Apalache 0.62.4 and TLC.
- `quint verify` has no `--out-dir`; it writes `_apalache-out/` into the CWD.
- `size` is a built-in: `val size = ...` fails with QNT101. Same for other
  built-in names; pick distinct local names.
- Records: spread update `{ ...r, f: v }` works, including on function results.
- Tuple-keyed maps: `tuples(A, B).mapBy(k => v)`, `m.get((a, b))`.
- `pure val`s cannot be overridden per instance; anything you want to vary
  between configurations must be a `const` bound in `import M(C = ...).*`.
- Several modules in one file are fine: one spec module plus thin instance
  modules (`module small { import inbox(...).* }`) selected with `--main`.
- Every action must assign every variable: bundle the database into one record
  variable (`d1`) so each D1 batch is one `d1' = ...`, which also documents
  atomicity.
