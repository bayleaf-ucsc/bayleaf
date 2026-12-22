# ProVerif spike: BayLeaf Sealed / Tinfoil EHBP against a credential-holding relay

Exploratory symbolic model for issue
[bayleaf-ucsc/bayleaf#182](https://github.com/bayleaf-ucsc/bayleaf/issues/182).
It asks which claims in the `api/src/routes/sealed.ts` comment block (L1-L117)
survive when the relay is BayLeaf at full power, and which depend on something
other than EHBP.

Spec checked: Tinfoil `encrypted-http-body-protocol` `SPEC.md` at commit
`69b1f780b52f769b9bbce80bb6e1335804f87a2b` (committed 2026-11-19). Sections
used: 4.3 framing, 4.4.1 response key derivation, 5.1-5.3 processing, 7.4
bodyless requests and bearer credentials, 7.5 limitations.

Companion evidence: the source audit of Tinfoil's attested router for
per-credential state, `../evidence/2026-11-29-tinfoil-state-audit.md`, which
addresses the statelessness assumption that query Q5 shows is load-bearing.
Line references to `sealed.ts` below are to its pre-#182 revision (414df4a).

**Scope for the [V3 migration](../../README.md#sealed-v3-migration).** The
model assumes an authenticated enclave key. It covers neither attestation
relay, router discovery, SDK verification nor the deployed Worker. Its results
apply only to the symbolic protocol and assumptions below. They do not qualify
new wire formats or clients. The dated source audit applies to the revisions
it names; it does not establish the state policy of a new router build.

This is a proof of concept by an agent, not a reviewed verification. Read
"What this does NOT show" before citing it.

## Threat model

- **Relay = attacker.** BayLeaf is not a process in the model; it is the
  Dolev-Yao network. It reads, drops, delays, reorders, replays, truncates and
  injects messages, and it rewrites everything outside the sealed body.
- **The relay holds the bearer credential.** `sealed.ts` substitutes
  `Authorization: Bearer ${serverKey}` (~L604-L624); in the model `tk` is a
  public constant. The relay also knows `pkS`, so it can originate its own EHBP
  sessions to the enclave and read their replies.
- **Honest parties:** clients (unbounded sessions, some with secret prompts,
  some with prompts chosen by the relay) and the enclave (unbounded sessions,
  private key `skS` never leaves it).
- ProVerif results hold for an **unbounded** number of sessions.

## Assumptions (explicit)

1. **Symbolic crypto.** DH is `exp(exp(g,x),y) = exp(exp(g,y),x)` only. HKDF,
   HPKE key schedule and Export are free constructors (random oracles). AEAD
   decrypts only with the exact key and nonce. No lengths, no probabilities, no
   low-order points, no nonce-reuse weakness (see M3 below).
2. **Attestation is out of scope.** The client starts with the authentic `pkS`.
   The `/sealed/attestation` relay (sealed.ts ~L485) is not modelled.
3. **`skS` stays in the enclave.** No compromise, so no forward-secrecy query
   (EHBP does not claim forward secrecy, SPEC 7.5).
4. **HPKE Base mode collapsed** to `shared_secret = H(DH, enc, pkS)` and
   `key/nonce/exporter = H(shared_secret, "ehbp request")`. The response secret
   is `Export(exporter, "ehbp response")`; `salt = enc || response_nonce` is
   public and passed as an attacker-visible argument of Extract (the error the
   earlier CryptoVerif attempt made was keeping it secret).
5. **Chunks abstracted.** Request: one non-empty chunk, sequence 0 (so SPEC
   5.2's ">= 1 byte before deriving response keys" holds by construction).
   Response: one chunk in the main model, two in `ehbp_q7_truncation.pv`.
   Nonce `base XOR i` is a constructor `xor_seq(base, i)`.
6. **The application** behind the enclave is `answer(prompt, s)` with fresh
   sampling randomness `s`, a private function: the relay can get answers only
   by asking the enclave, and can ask about any prompt it knows. In the main
   model the application is **stateless with respect to the credential**. That
   is the assumption Q5 removes.
7. Method, path, status and non-EHBP headers are not modelled, because nothing
   binds them (SPEC 7.5): the relay can rewrite them freely and no query here
   depends on them.
8. A ghost table `honest_enc` lets the enclave's event record whether an `enc`
   came from an honest client (instrumentation for Q4 only, not protocol
   behaviour).

## Results

Run `./run.sh`. ProVerif 2.05, each file under 1 s on an M3 Max. Lines below are
verbatim.

| # | Property | File | Expected | ProVerif RESULT |
|---|---|---|---|---|
| S0 | Sanity: honest exchange completes (non-vacuity) | ehbp_main.pv | reachable | `RESULT not event(ClientAccept(e,m_2,rn_6,r_2)) is false.` |
| S1 | Sanity: `skS` secret | ehbp_main.pv | true | `RESULT not attacker(skS[]) is true.` |
| Q1 | Request-body secrecy (syntactic) | ehbp_main.pv | true | `RESULT secret msec is true.` |
| Q1+Q2s | Strong secrecy of the prompt, end to end (request and response), relay knows both candidate prompts and can query the enclave on each | ehbp_q1q2_strong.pv | true | `RESULT Observational equivalence is true.` |
| Q2 | Response-body secrecy for every accepted response, including relay-chosen prompts | ehbp_main.pv | true | `RESULT secret rc_1,rc is true.` |
| Q3 | Non-injective response agreement on (enc, prompt, nonce, response) | ehbp_main.pv | true | `RESULT event(ClientAccept(e,m_2,rn_6,r_2)) ==> event(EnclaveResponded(e,m_2,rn_6,r_2)) is true.` |
| Q3i | Injective response agreement | ehbp_main.pv | true | `RESULT inj-event(ClientAccept(e,m_2,rn_6,r_2)) ==> inj-event(EnclaveResponded(e,m_2,rn_6,r_2)) is true.` |
| Q4n | Non-injective request agreement (honest encs) | ehbp_main.pv | true | `RESULT event(EnclaveAcceptH(e,m_2)) ==> event(ClientSent(e,m_2)) is true.` |
| Q4 | Injective request agreement | ehbp_main.pv | **false (replay)** | `RESULT inj-event(EnclaveAcceptH(e,m_2)) ==> inj-event(ClientSent(e,m_2)) is false.` and `RESULT (but event(EnclaveAcceptH(e,m_2)) ==> event(ClientSent(e,m_2)) is true.)` |
| Q5 | Response secrecy, enclave keeps per-credential state | ehbp_q5_stateful.pv | **false (attack)** | `RESULT secret rc is false.` |
| Q5b | Same state, retrieval bound to a secret handle inside the sealed body (SPEC 7.4 mitigation) | ehbp_q5b_bound.pv | true | `RESULT secret rc is true.` `RESULT secret rc2 is true.` `RESULT secret ridc is true.` |
| Q6 | Old-spec bodyless request with key header and encrypted response | ehbp_q6_bodyless_old.pv | **false (attack)** | `RESULT secret rc is false.` |
| Q7 | Client accepts only whole responses | ehbp_q7_truncation.pv | **false (truncation)** | `RESULT event(ClientAccept(e,m_1,rn_3,x)) ==> event(EnclaveResponded(e,m_1,rn_3,x)) is false.` |
| Q7p | What the client accepts is an authentic prefix | ehbp_q7_truncation.pv | true | `RESULT event(ClientAccept(e,m_1,rn_3,msg1(r0_3))) ==> event(EnclaveResponded(e,m_1,rn_3,msg2(r0_3,r1_2))) is true.` |
| Q7o | Two-chunk acceptance is exact (no reorder or swap) | ehbp_q7_truncation.pv | true | `RESULT event(ClientAccept(e,m_1,rn_3,msg2(r0_3,r1_2))) ==> event(EnclaveResponded(e,m_1,rn_3,msg2(r0_3,r1_2))) is true.` |

`rc_1,rc` in Q2: the client body is inlined twice (secret-prompt and
relay-chosen-prompt clients), and the query covers both copies.

### Sensitivity check (`./mutants.sh`)

A query that stays true when the protocol is broken proves nothing, so three
deliberate breaks were run against the same queries:

| Mutant | Break | Outcome |
|---|---|---|
| M1 | Response key from `Extract(enc \|\| nonce, constant)`: public salt only, no export secret | Q2, Q3, Q3i become false; strong secrecy "cannot be proved". Q1 still true (correct: the request is untouched). |
| M2 | KEM shared secret ignores DH (computable from `enc`) | Q1, Q2, Q3, Q4n all false; strong secrecy "cannot be proved". |
| M3 | Response nonce is a constant instead of `random(32)` | **Nothing changes.** All queries keep their values. |

M1 caught a defect in an earlier draft: before `ehbp_q1q2_strong.pv` gave the
attacker `topic(answer(m, s)) = m` (an answer reveals what it is about), that
file still proved equivalence under M1. It was testing request secrecy only.
M3 is a genuine blind spot, discussed below.

## Reading the attack traces

Graphs: `./run.sh --graphs` writes `traces/<model>/traceN.{dot,pdf}`
(`ehbp_main` trace2 is the S0 reachability witness, trace3 is Q4).

**Q4, replay (SPEC 7.5 "Replay a request").** The client seals prompt `a`
under `enc = g^skE` and sends it. The relay delivers `(tk, enc, body)` to the
enclave, which accepts and answers. The relay then delivers the *same* bytes a
second time; the enclave accepts again and produces a second, independently
sampled answer under a fresh response nonce. One client send, two enclave
acceptances. Both responses decrypt correctly for the client (Q3 ties each to
its own nonce), so the relay also **chooses which completion the user sees**,
or runs the prompt N times billed to the user's per-user Tinfoil key
(BayLeaf's own RPD counter, sealed.ts ~L560-L590, constrains nothing here,
since BayLeaf is the one replaying). Q3i holding means the client never accepts one response twice; it
does not stop this selection.

**Q5, stateful application.** The client's completion request is answered
and the enclave application stores `answer(msec, s)` under the credential
`tk`. The relay then opens *its own* EHBP session (ProVerif picks `enc = g`,
the simplest public value; any `g^x` the relay knows works the same) with a
`retrieve` operation in a validly sealed body and the same bearer header. The
enclave decrypts it, finds the stored answer for `tk`, and seals it to the
relay's session. The relay decrypts. No EHBP property was violated: Q1-Q3 are
about one exchange, and this is two exchanges joined by application state
keyed on a header the relay owns. Q5b shows the fix SPEC 7.4 prescribes:
authorise retrieval by a secret carried inside the sealed body.

**Q6, old-spec bodyless lane.** The trace does **not** use key substitution.
The relay forwards the client's GET honestly (the client gets its encrypted
response), then sends the same path with the same bearer header and its own
`enc`, and reads `lookup(tk, path)` from the reply. Against a relay that holds
the credential and sees the cleartext path, a bodyless request's response is a
function of things the relay already has, so it can always obtain it by
origination; substitution adds nothing. Substitution only matters for an
attacker that can rewrite `enc` but cannot see or reuse the bearer header,
which is not BayLeaf's position. The current spec (5.1, 5.2, 7.4) no longer
offers an encrypted response here, and its server requirement (open at least
one plaintext byte before deriving response keys) corresponds to the main
model's enclave, where response keys exist only after `adec` succeeds.

**Q7, truncation (SPEC 7.5 "Cut a body short").** The enclave sends
`two(c0, c1)`. The relay forwards `one(c0)`. The client authenticates chunk 0
and, because end of message is end of HTTP body, accepts a one-chunk message
the enclave never sent as a whole. Q7p shows the accepted text is an authentic
prefix; Q7o shows chunks cannot be reordered or swapped.

## Relevance to sealed.ts and #182

- The core claim "BayLeaf carries encrypted traffic but does not possess the
  enclave-bound key required to read it" is supported for request and response
  bodies of a single exchange, against the full-power relay (Q1, Q2, Q1+Q2s),
  **conditional on the enclave application being stateless with respect to the
  bearer credential** (Q5 vs main). That condition is about Tinfoil's service,
  not EHBP, as #182 states.
- The comment at sealed.ts L101-L104 ("cannot recover the user's prompt to ask
  anything meaningful, so that is forgery and cost abuse") is right under
  statelessness and wrong without it: Q5's attack needs no prompt, only the
  credential.
- Invariant 2's rationale (L81-L99) is stated in terms of key substitution.
  Under the #182 adversary the stronger reason is origination (Q6 trace).
  POST-only remains sound defense in depth; the comment's mechanism is the
  weaker of the two.
- Replay and response selection (Q4), truncation (Q7) and header/status
  rewriting (assumption 7) are things BayLeaf can still do, matching #182 item 3.

## What this does NOT show

- **Nothing computational.** Symbolic proofs say nothing about X25519, HKDF or
  AES-GCM security, probability bounds, or implementation bugs.
- **Nonce misuse is invisible here (M3).** In AES-GCM, two responses under the
  same key and nonce leak the XOR of plaintexts and enable forgery. Replay (Q4)
  makes the enclave answer the same `enc` repeatedly; only the random response
  nonce keeps those keys distinct. The model is blind to whether that matters.
  A computational model (CryptoVerif) would be needed.
- **Side channels:** chunk sizes, timing, token-length leakage (SPEC 7.2, 7.5).
- **The real Tinfoil middleware or SDK.** The model is of SPEC.md, not code;
  whether the deployed enclave runs a current middleware is unverified.
- **Attestation, key rotation, or compromise of `skS`.**
- **Request truncation** (multi-chunk requests where the enclave acts on a
  prefix) and the session recovery tokens of SPEC 6.
- **Whether Tinfoil's API is actually stateless** per credential. Q5 shows why
  it matters; it does not tell us the answer.
- **BayLeaf's TypeScript.** The relay is modelled as arbitrary, so no property
  of sealed.ts (allowlists, POST-only, nonce check) is verified or needed.
- The `answer` abstraction (assumption 6) is the weakest choice: real
  completions are correlated with prompts in ways an opaque function or a
  single `topic` destructor only approximates.

## Files

| File | Purpose |
|---|---|
| `ehbp.pvl` | Shared primitives (DH, HPKE collapse, HKDF, AEAD, labels, `answer`) |
| `ehbp_main.pv` | Current spec, stateless enclave: S0, S1, Q1, Q2, Q3, Q3i, Q4n, Q4 |
| `ehbp_q1q2_strong.pv` | `choice[m0,m1]` observational equivalence |
| `ehbp_q5_stateful.pv` | Per-credential stored responses: attack on Q2 |
| `ehbp_q5b_bound.pv` | Same state, request-bound retrieval: Q2 restored |
| `ehbp_q6_bodyless_old.pv` | Old-spec bodyless encrypted response |
| `ehbp_q7_truncation.pv` | Two-chunk response: truncation, prefix, ordering |
| `run.sh` | Run all, print RESULT lines; `--graphs` writes traces |
| `mutants.sh` | Sensitivity check M1-M3 in a temp dir |
| `traces/` | Generated attack-trace graphs (dot + pdf) |
| `SKILL-NOTES.md` | Reusable ProVerif-on-macOS lessons |

## Reproduction (macOS 27.2 arm64, 2026-11-29)

The opam `proverif` package (2.05) depends on `lablgtk` (GTK 2) for the
interactive simulator, and opam's depext step asks to `brew install gtk+`.
Building from the release tarball with `-nointeract` avoids GTK entirely.

```bash
# opam 2.6.1 from Homebrew, not yet initialised
opam init -y --bare --disable-sandboxing
opam switch create fv ocaml-base-compiler.5.3.0 -y
eval "$(opam env --switch=fv)"
opam install -y ocamlfind                       # 1.9.8; build-time only

curl -fsSLO https://bblanche.gitlabpages.inria.fr/proverif/proverif2.05.tar.gz
shasum -a 256 proverif2.05.tar.gz
# 4871f53c32ab4a04669a060c4886ba5d9080496963fb980a9a62d2c429ceabc4
tar xzf proverif2.05.tar.gz && cd proverif2.05
./build -nointeract                              # about 1 minute
cp proverif proveriftotex "$(opam var --switch=fv bin)/"

brew install graphviz                            # 16.1.2, optional, for --graphs

cd api/fv/ehbp-proverif
./run.sh && ./mutants.sh
```

Versions: opam 2.6.1, OCaml 5.3.0, ocamlfind 1.9.8, ProVerif 2.05, graphviz
16.1.2. Total runtime of all models: about 1 s.
