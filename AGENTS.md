# AGENTS.md

Public repository and live campus service. Never commit credentials or `.env`
files. Get explicit authorization before destructive or publishing actions
(see [Agent Conduct](#agent-conduct)).

---

## Project Overview

Adam Smith (Computational Media) operates **BayLeaf** for UC Santa Cruz.
[Chat](https://chat.bayleaf.dev) offers curated proprietary and open-weight
models. The [API](https://api.bayleaf.dev) restricts plaintext inference to
verifiably open-weight models and offers confidential inference through Sealed.

Keep **[Verified ZDR Only](https://openrouter.ai/blog/announcements/verified-zdr/)**
enabled account-wide for BayLeaf's OpenRouter traffic (Chat and plaintext API).
When provisioning or replacing an account, check [privacy settings](https://openrouter.ai/settings/privacy).
Select **All models, Verified ZDR only**. Keep every **Safety Retention**
exception off (Google, OpenAI, All other models and any new groups).
Keep all Data Training options off, including prompt publication and discounts.
API Sealed uses Tinfoil directly and bypasses these settings.

## Project Frame

BayLeaf describes itself as a **situated counterplatform for Generative AI at
UC Santa Cruz**. A counterplatform is not a rival seeking scale or a claim that
building infrastructure supersedes critique, organizing, policy, or refusal.
It is one situated mode of response: operating a platform makes alternative
technical and institutional terms concrete, usable, scrutinizable, and
revisable.

**Naming:** `BayLeaf` is the proper name; "situated counterplatform" describes
what it is. Do not use "BayLeaf AI Playground" or substitute "Counterplatform"
as a product-name suffix. Preserve "playground" only inside immutable external
identifiers or genuine historical quotations.

Treat AI as consequential but normal technology, neither autonomous nor
inevitable. Discuss risk at the level of situated use cases and sociotechnical
relations, not models or safeguards alone. Technical controls are interventions,
not proof that BayLeaf is safe by definition.

## Data posture: ZDR everywhere, ZOA where possible

Two distinct properties, often conflated:

- **ZDR (zero data retention)** applies to inference. Every inference
  path must exclude routine content retention and training. Verified ZDR adds
  assurance about the provider's commitments. See [PRIVACY.md](PRIVACY.md#subprocessors)
  for OpenRouter's exceptions. The API proxy stores no prompts or completions.
- **ZOA (zero operator access)**, as articulated in the
  [AWS Mantle design](https://aws.amazon.com/blogs/machine-learning/exploring-the-zero-operator-access-design-of-mantle/),
  is a stronger *access* property: there is no technical means for an operator
  to read user content even while it transits, enforced architecturally (no
  interactive shells, signed/attested code, encrypted-in-use). ZOA implies ZDR,
  but ZDR does **not** imply ZOA: a ZDR system can still let an operator tail a
  log or deploy a logging build.

The plaintext API gives operators no standing access to content. Keep Workers
observability off and never cache or log content. An operator could deploy a
logging build, so describe this as a ZOA posture. Treat any change to content
storage or logging as material. Sealed clients verify the enclave and encrypt
the model and body before BayLeaf sees them. Metadata remains visible.

Chat stores history for cross-device use. The administrator can read it.
Always distinguish stored conversations from inference.

---

## Repository Structure

Read the relevant **AGENTS.md before working on a service**. Keep its scripts
and analysis in that directory.

- [API](api/AGENTS.md): Cloudflare Worker, Campus Pass, keys, inference,
  search, sandboxes and the [HF artifact gateway](api/HF-GATEWAY.md).
- [Chat](chat/AGENTS.md): Open WebUI on DigitalOcean. See
  [DESIGN.md](chat/DESIGN.md) for configuration and recovery.
- [Monitoring](chat/probe/AGENTS.md): keep all probes in the private Worker.
  Verify synthetic chat deletion. Check the [probe guide](chat/probe/README.md)
  before enabling alerts. Test endpoint health, [UptimeRobot status](https://status.bayleaf.dev)
  and alert delivery separately.
- [Inboxes](inbox/AGENTS.md) and [Rooms](rooms/AGENTS.md) store content outside
  the inference guarantees. Also read the relevant design before editing:
  [email and webhooks](inbox/DESIGN.md) or [shared state](rooms/DESIGN.md).
- [Pouch](pouch/AGENTS.md): browser agent with a separate release process.
- [Telemetry](telemetry/AGENTS.md): private measurements, public collector status.
- `politics/` holds institutional reviews, accessibility reports and position
  papers. [DIRECT-INTEGRATIONS.md](DIRECT-INTEGRATIONS.md) covers Workspace and Canvas.

Keep `landing/` a single page at https://bayleaf.dev. Prefer root Markdown
for companion documents. Use absolute GitHub URLs from the landing page and
relative links between repository documents.

### Repo-local agent skills (experimental)

Use [bayleaf-ops-router](.agents/skills/bayleaf-ops-router/SKILL.md) for
recurring operations. Correct any playbook step that failed in practice before
recording the run. Keep current configuration in design documents and dated
results and deployment IDs in sibling `evidence/` files. Read evidence for
diagnosis only.

---

## Build / Lint / Test

Keep landing page content and controls usable without JavaScript. When editing:

- `landing/images/og-card.png`, the Open Graph share card. Regenerate with
  `./landing/images/make-og-card.py` after changing the tagline or the palette.
  Its source art is `chat/models/basic/profile.png`, the BayLeaf logo.
- `landing/arrival.js`, the self-hosted optional browser arrival bundle. Regenerate
  with `node telemetry/browser/build.mjs`; `telemetry/browser/config.json` owns
  its explicit activation state (currently true). Normal builds preserve that
  configured state. Do not hand-edit the bundle or enable collection implicitly.
- Recheck contrast, reflow and structure in `politics/VPAT-pages.md` after
  changing `landing/index.html` or `landing/style.css`. GitHub-rendered
  Markdown falls outside that report.
- Preserve the recent-posts and `current-models` markers and fallbacks.
  `scripts/build_pages.py` fills them from the blog RSS feed,
  `chat/models/basic/model.json` and `api/wrangler.jsonc` in the Pages
  artifact only. Never commit generated rows or model names.

**Local preview of the source fallback:** Use the VS Code **Live Server**
extension (right-click `landing/index.html` → *Open with Live Server*), which serves
on `http://localhost:5500` by default. To preview the generated site:

```bash
python3 scripts/build_pages.py --output /tmp/bayleaf-pages
python3 -m http.server 8000 --directory /tmp/bayleaf-pages
```

---

## Security & Privacy

### First-party telemetry

Follow the approved sources and fields in [telemetry/AGENTS.md](telemetry/AGENTS.md).
Never collect on tenant origins or authenticated diagnostics. Keep identifiers,
addresses, credentials and content out of measurements. Derive the coarse
network category transiently and discard the IP. Use source-scoped writers,
operator-only reads and a 90-day active maximum. Never publish Rooms metrics.
See [rollout evidence](telemetry/qualification/rollout.md) and [retention](PRIVACY.md).

- **No secrets in the repo.** No API keys, tokens, passwords, or `.env` files.
- Any code calling LLM APIs must use an approved ZDR path. Plaintext inference
  uses OpenRouter; Sealed inference uses Tinfoil and must remain encrypted from
  BayLeaf. Note the applicable boundary in comments.
- Invite codes, filter names, and internal operational details must not appear in
  committed files.

---

## Agent Conduct

Show the user a diff or summary and wait for approval before changing git
history or remote state. This includes commits, pushes, force-pushes, branch
deletion, deployments and GitHub settings.

---

## Git Workflow

**Deploy first, commit later** when testing authorized service changes in
production. Get separate approval to publish source. Preview Pages locally
before committing: pushes to `main` publish immediately. Pages also refreshes
daily at 08:17 UTC and on manual dispatch.

**Exception: Pouch releases.** `pouch/` is published in the opposite order: commit,
tag, attest, then deploy (`pouch/RELEASES.md`). Its tags and Sigstore attestations
are public and permanent.

Group related changes into a single coherent commit.

---

## Review Bots

Detail runs scheduled scans. Triage reports against the current code with
`detail bugs list --sort priority` and `detail bugs show <id>`. Check consent,
privacy and data loss independently of the scanner's priority and security labels.
Leave findings open until the fix is verified and closure is authorized.
CodeRabbit is available by mention when a PR would benefit from another review
(`.coderabbit.yaml`). Neither service is a merge gate. Greptile is retired.

- Fix plausible findings; don't change code just to please a bot. The PR's author
  decides when to stop fix rounds, and cosmetic suggestions alone never justify one.
  Docs that misstate permissions, consent, behavior, or evidence are not cosmetic.
- Address known substantive findings before merging. If a review was requested,
  read available summaries, threads and outside-diff findings across all pushes.
- After merging a reviewed PR, check for late findings. Fix, dismiss with a reason, or propose a
  follow-up (ask before opening it). If review is still running, say so in the handoff.

## Commit Style

```
add:    new content or feature
update: change to existing content or feature
fix:    bug fix
docs:   documentation only
chore:  tooling, deps, CI
```

Concise, imperative mood: `add screenshot gallery to about page` ✓

---

*BayLeaf is a convivial, sufficiency-capped degrowth artifact funded by a gift
economy and animated, in places, by an innovation-accelerationist pulse it
hasn't fully reconciled.*
