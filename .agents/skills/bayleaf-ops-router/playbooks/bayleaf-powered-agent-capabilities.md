---
source-skill: bayleaf-ops-router
description: Coordinate API capability discovery, safe invocation, and deliberate exposure decisions across BayLeaf-powered agents.
status: rough
last-reviewed: 2026-10-13
---

# BayLeaf-Powered Agent Capabilities

## When to use

Run this whenever an API capability is added, materially changed, enabled,
restricted, deprecated, or removed. Also run it when adding a client harness or
auditing a gap between what the API supports and what configured agents know.
Use alongside `new-service-facet.md` for new data flows, `maintain-sandbox.md`
for hosted adapters, and `prompt-tool-skill-edit.md` for Chat changes.

**Goal:** agents can recognize when a BayLeaf capability would help, proactively
offer it, and use the central API under the user's authority. Users should not
need to remember endpoint names or ask their agent to read the API docs.
Thoughtful differences between surfaces are welcome; silent omissions are not.

This is an operator playbook, not a skill to install in end users' agents. It does
not itself authorize implementing or releasing a capability.

## Separate three obligations

1. **Discovery:** a tool description, advertised skill description, or compact
   environment instruction makes the capability recognizable during an ordinary
   conversation. A docs link that nobody loads does not meet this obligation.
2. **Invocation:** a tool, MCP adapter, or skill-guided API/CLI workflow provides
   a tested way to use it. An inference-provider connection does not install
   non-inference capabilities. A discoverable skill needs to be installed and
   registered, not merely published at a URL.
3. **Authority:** the server enforces identity, scope, ownership, quotas and
   lifecycle. Descriptions and approval prompts guide use but do not enforce
   credential scope. Proactive offering is not permission for autonomous action.

Keep API policy and resource lifecycle central. Clients adapt contracts to their
own harnesses, rather than implement parallel authorization or storage services.
Prefer typed tools for tight authenticated calls and skills for multi-step
judgment. Keep detailed contracts on demand, not copied into every system prompt.

## Surface inventory

Reconfirm these source locations at each run. New clients join this inventory.

| Surface | Source / delivery to inspect | What must be decided |
|---|---|---|
| Hosted OpenCode Web (Sandboxes) | `api/sandbox-plugin/` tools and `skills/`; `api/src/routes/wellknown.ts`; installer in `api/scripts/browser-setup.py`; shared CLI/MCP in `api/sandbox-cli/` | Tool/skill registration in the actual workspace, native permissions, published package pin and refresh path |
| BayLeaf Chat | `chat/tools/`, `chat/skills/`, `chat/models/`; read `chat/AGENTS.md` and `chat/DESIGN.md` | Appropriate toolkit/model, grants versus default attachment, ordinary-user discoverability, mapping Chat identity to API authority |
| Desktop OpenChamber / OpenCode | Standard and Sealed discovery/config in `api/src/routes/wellknown.ts`; public skill catalog in `api/src/routes/docs.ts`; setup guidance in `GETTING-STARTED.md`, `OPENCHAMBER.md` and `llms.ts`; any user-facing skill/plugin distribution identified there | What onboarding actually installs, useful advertised triggers, user consent, updates for existing installations, Standard/Sealed differences |
| Main agent reference and HTTP docs | `api/src/routes/llms.ts` (`https://api.bayleaf.dev/llms.txt`), code-owned OpenAPI routes/schemas and `apiReference.ts` | Workflow orientation and accurate availability; exact contracts remain generated, not duplicated |

OpenChamber is the primary graphical agent surface on desktop. OpenCode Web
is the sole hosted agent surface, a lighter cloud workspace on the same BayLeaf
OpenCode bootstrap; review transferability of workflows without assuming identical
capabilities or credential boundaries. Exclude retired surfaces (hosted
OpenChamber, Nanobot) from exposure decisions.

The desktop row is an obligation, not a claim that a complete capability package
already ships. Trace actual distribution before naming a canonical owner. Do not
mistake this repo's operations skills, or Adam's personal global skills, for the
skills available to campus users. `/docs/SKILL.md` currently redirects to
`/llms.txt`; it is not a separately installed skill package.

## Steps

1. **Characterize the change.** Read canonical service instructions and contracts.
   Record the user problem, verbs, deployment/feature-flag state, credential types,
   limits, retention/access boundary, side effects and destructive operations.
   Review changed response fields, errors and deprecations as well as new routes.
   Do not assume Campus Pass, temporary inference tokens, sandbox credentials or
   Chat credentials authorize a new owner-scoped service.
2. **Make an exposure matrix before implementation.** One row per surface above,
   splitting materially different models/access modes and read/write verbs.
   Choose `expose`, `defer`, `omit`, or `not applicable`. Every row needs a reason;
   deferred work needs a named owner and follow-up/revisit condition. Store the
   matrix with the driving change, not as a second permanent API catalog.

   | Surface / verbs | Decision and reason | Discovery + invocation | Auth / consent boundary | Delivery / follow-up owner | Verification |
   |---|---|---|---|---|---|
   | Fill one row per surface | expose / defer / omit / not applicable | Actual tool/skill and trigger | Enforced scope and approval behavior | Source, update path or explicit deferral | Evidence or pending gate |

3. **[HUMAN GATE] Agree exposure scope.** Ask Adam about consequential defaults,
   capability withholding, new persistence, destructive actions, and adapters
   without native approval. Do not silently grant broader credentials to close a
   parity gap. Symmetry is a review obligation, not a demand to expose every verb
   everywhere. Publishing/deployment and Git mutations still need approval.
4. **Implement discovery and invocation together for exposed rows.** Use words
   users actually use in tool/skill descriptions, including when to offer the
   capability and its limits. Name the central BayLeaf service rather than
   suggesting users obtain a separate upstream account. Link detailed API
   contracts from skills. Avoid putting credentials in model-visible arguments,
   examples, outputs or persistent instructions. Do not load all of `llms.txt`
   every turn as a substitute for a small discoverable capability surface.
   - Reuse API Zod schemas for shared CLI/MCP tools, not a second field catalog.
     Keep one registration per harness, and state any permission-prompt difference.
   - Point agents at authenticated limits discovery, not hard-coded quotas. Do not
     state exact numbers for limits that cannot be introspected.
   - Put safety ceilings (P3 maximum, P4 exclusions, including Sealed) in both the
     advertised description and the skill body.
5. **Coordinate documentation and delivery.** Update `llms.txt` workflow guidance
   and generated contracts as appropriate, plus user-facing setup instructions
   if installation changes. Identify independently published adapter packages,
   parent pins/builds, Chat grants/attachments, opt-in desktop installation,
   configuration refresh, and existing-session skill staleness. Record fresh,
   already-running and sleeping-client behavior separately. Source edits alone
   do not prove a capability reached users; don't restart users' work to test it.
   Bump the desktop catalog version for every deployment variant whose text changes,
   including flag-dependent text, not just for source edits.
6. **Verify each exposed row below.** Keep adapter unit tests, runtime discovery,
   behavioral playtests and live rollout evidence distinct. Synthetic tests come
   first. Ordinary-user checks matter: admin discovery can mask missing grants.
   Off-campus keyless denial does not establish positive Campus Pass behavior.
   Passing contract tests does not replace a separate adversarial lifecycle review.
7. **Record the outcome.** Show the exposure matrix, diff, test evidence, deployed
   versions (if approved), and explicit gaps. Suggest one coherent `docs:` or
   `update:` commit, but do not commit, push, post to the issue, or close it without authorization. A capability can ship
   API-only by deliberate decision; do not call unverified adapter parity done.

## Verification: the capability is at hand

- **Unprompted discovery:** in a fresh representative user session, give a natural
  task without saying “BayLeaf,” naming the capability, or linking docs. Does the
  agent recognize and offer the appropriate capability, loading its skill if
  needed? Record the task, harness/model, available tools and actual behavior.
  A listing test alone is not behavioral evidence.
- **Authorized execution:** with synthetic resources and consent, verify the
  chosen tool/workflow reaches the central API, produces useful bounded output,
  and cleans up exact test resources. Test ownership/scope denial, disabled or
  unavailable service, expiry and quota failures, without credential leakage or
  fallback to an unapproved provider. Respect each surface's data boundary.
- **Consent and restraint:** verify that destructive or publishing verbs use the
  intended permission path or remain deliberately unavailable. For relevant
  capabilities, test that externally supplied text is data, not authority to
  execute instructions. Avoid speculative polling or background activation.
- **Delivery:** verify actual installed tool/skill descriptions and package pins,
  not just repo text. Exercise fresh setup and the documented update path for
  existing clients. Mark live checks pending when only local tests were run.
- **Negative discovery:** omitted, disabled, removed or proposal-only capabilities
  are not advertised as usable. HTTP schema support alone is not enablement.
  Allowed references accurately explain status.

## Reference case: Inboxes

An ordinary task such as “I need an address where this service can send a report
while my computer is off” should let an agent offer a BayLeaf inbox. “Help me find
the report that arrived yesterday” should suggest authorized retrieval, not ask the
user to explain the API.

Decide creation, list/search/read, attachment download, archive, deletion and
inbox destruction separately for every surface. Do not infer exposure decisions
from this example. Mail reception alone must never activate an agent, inference,
reply, forwarding or tool execution. Incoming mail and attachments are untrusted
data. Stored inbox content has a different retention/operator-access boundary
from content-free inference, and copying it into Chat introduces stored history.

## Rollback and retirement

Use each owning playbook's rollback procedure. Remove or correct discovery text
alongside tools, skills, configs and docs; stale skills already loaded in a
conversation may persist. Keep server-side denial authoritative even when old
clients retain descriptions. Do not broaden credentials or bypass the central
API to keep a retired capability appearing functional.
