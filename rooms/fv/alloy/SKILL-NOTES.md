# Candidate skill text: Alloy 6 headless on a Mac for capability systems

Lessons from modelling BayLeaf Rooms (Cloudflare Worker plus one Durable Object
per room). Terse on purpose; promote to a skill if a second spike reuses them.

## Install and invoke

- Java: Homebrew `openjdk` is keg-only. `export JAVA_HOME=/opt/homebrew/opt/openjdk
  PATH=$JAVA_HOME/bin:$PATH`. OpenJDK 27 works with Alloy 6.2.0.
- Get the dist jar, not the app: `https://github.com/AlloyTools/org.alloytools.alloy/releases/download/v6.2.0/org.alloytools.alloy.dist.jar`
  into `~/.local/share/alloy/`. Find the newest tag with
  `curl -s https://api.github.com/repos/AlloyTools/org.alloytools.alloy/releases`.
- The jar is a dispatcher: `java -jar alloy.jar help`, `version`, `solvers`,
  `commands <file>`, `exec`. There is no `--help` on subcommands; a bad option
  prints the usage.
- Run: `java --enable-native-access=ALL-UNNAMED -jar alloy.jar exec -f -q -s glucose -t text -c <Name> -o <dir> model.als`.
  `-c` takes a command name, a glob or an index; `-o -` prints to the console;
  `-f` is needed when the output directory exists. The flag silences JDK warnings
  about the native SAT libraries.
- Native solvers ship in the jar for darwin/arm64: `glucose`, `minisat`,
  `lingeling.parallel`. Default `sat4j` is pure Java and slower.
- One JVM per command, several in parallel (`xargs -P`), beats one long
  sequential run: each temporal check here took 1 to 3 minutes.

## Reading results

- `receipt.json` per output directory: `commands.<name>.type` is `check` or `run`;
  a `solution[].instances` array is present only when the solver found one.
  For a check, an instance is a counterexample. No `solution` key means UNSAT.
- Lasso states print as `------State 4 (loop)-------`; a state-header regex that
  misses the suffix silently merges states and hides the violating step.
- The JSON does not show membership of `var sig`s. Use `-t text`: each
  `<name>-solution-0.txt` lists every relation per `State n`. A diff-per-state
  printer (see `trace.py`) turns 1000 lines into a readable story.
- The event idiom (below) makes a trace readable: the step's action is the
  non-empty `Ev.did` or `Ev.odid` in the next state.

## Modelling idioms that worked

- Every `await` is a scheduling point. Split each handler into a check step and an
  act step held apart by an in-flight atom (`Call`, `Req`) carrying the checked
  values. Code that runs synchronously inside one Durable Object turn is one step.
- Frame conditions are the main cost. Use `let unchanged[x] { (x)' = (x) }` and
  group preds (`keepRooms`, `keepCreds`, ...). Each transition must mention every
  `var` exactly once; a missing frame silently lets that relation change freely
  and makes checks pass or fail for the wrong reason.
- Record what a step did in a one-sig event log (`var did: ...`) that every other
  step empties. Properties then read like the spec: "once revoked, `after always`
  not in `actCred`".
- Separate what lives in memory from what lives in storage (here
  `DoDestroying` versus `DoExists`) and add an `evict` transition that loses only
  the memory part. That is where Durable Object reasoning breaks.
- Over-approximate triggers you cannot encode cheaply (cron, alarms, retries,
  failures). Safety that holds under more behaviours holds under the real ones;
  every counterexample then needs a hand check against the code.
- Model per-room storage as a relation on the room (`Room.table`), not a field
  on the credential pointing at its room, or room isolation is true by typing
  and the check is empty.
- Do not let one variable stand for two facts. Here "the destroying flag is set"
  and "a teardown is running" differ (one call can clear the flag while the
  other keeps going); merging them removed real behaviour.
- When you model a proposed fix, run the same checks on it and expect to be
  wrong the first time: the first fix variant here still failed, because its
  failure path was looser than the fixed code would be.
- Write a ten-line static check that every transition pred mentions every `var`
  (directly or through a frame group). It is cheaper than debugging a trace.
- Always ship (a) a mutant transition system with one guard removed that must
  produce a counterexample, and (b) `run` commands showing the interesting
  behaviours are reachable. Without both, "holds" may mean "vacuous".

## Temporal syntax gotchas (Alloy 6)

- Bounds: `for 3 but 2 Room, ..., 1..16 steps`. Checks are bounded model
  checking over lassos of at most that many states, not proofs.
- `after` is next state; `always`/`eventually` are LTL; primes are next-state
  values. `A implies after always B` evaluates `B` from the next state on, which
  is right when events are recorded in the post-state.
- `x.f` inside `after (...)` is evaluated in that later state; write it inside the
  temporal operator when the relation only becomes defined then.
- Precedence: `->` binds tighter than `+ - ++`, so `r - x -> Phase` removes the
  pairs, but `<:`/`:>` bind tighter than `->`; parenthesize anyway.
- The analyzer warns "Implicit in-line conjunction" for juxtaposed preds; it is
  harmless and expected with frame-group calls.
- `var sig X in Y {}` is the cheapest mutable set; JSON output omits it.

## Scope choice

- Two of each principal entity (owners, rooms, API credentials, calls) and
  three credentials found the real race in 12 to 15 transitions; one request,
  one ticket and one socket suffice because properties are per credential.
- Count the transitions your suspected counterexample needs before picking the
  step bound; the bound is on states, and a 15-transition story needs 16.
- Larger step bounds grow time faster than larger atom scopes here.

## Process

- Read the code for authority first; write the model second. The real finding
  came from noticing which object method does not re-check what (here
  `Room.create` clearing `destroying` and never consulting D1), then letting the
  solver produce the interleaving.
- For each counterexample, write the plain-language story, the code lines, and
  whether a real scheduler can produce it (message ordering across Worker
  invocations to the same Durable Object is not FIFO).
