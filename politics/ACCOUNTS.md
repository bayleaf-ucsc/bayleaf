# Account Continuity Audit

BayLeaf is operated by one faculty member (`amsmith@ucsc.edu`). This document
inventories the accounts holding production state, which identity controls
recovery, and what continuity or wind-down would take if the operator stepped
away.

Companion to [DEPENDENCIES.md](DEPENDENCIES.md) (software and vendor exit
paths) and [SECURITY.md](SECURITY.md) (security posture and controls).

## Current accounts

| Account | Identity / structure | Holds | Continuity path |
|---|---|---|---|
| **Cloudflare** (`BayLeaf`, ID `1a49fb69291d42e23c4ed4dcffce5bbc`) | `amsmith@ucsc.edu`; named multi-member account (currently sole admin) | Workers (`bayleaf-api`, `bayleaf-sandboxes`, `bayleaf-probe`, `bayleaf-telemetry`, `bayleaf-inboxes`, `bayleaf-rooms`), D1, KV, R2, Durable Objects, DNS/registrar (`bayleaf.dev`, `bayleaf-proxies.dev`, `bayleaf-inboxes.dev`, `bayleaf-rooms.dev`) | Add a second Administrator; no resource migration needed. Unrelated personal research projects were separated into their own Cloudflare accounts in Oct 2026. |
| **DigitalOcean** (Team `BayLeaf / UCSC`, slug `bayleaf-ucsc`) | Root account `adam@adamsmith.as`; `amsmith@ucsc.edu` is co-owner of the dedicated team | BayLeaf Chat App Platform (`f1a1e758-…`), Postgres `bayleaf-chat-db`, Spaces `bayleaf-ucsc-storage` | Promote a second team owner and remove personal access without rebuilding resources. Live resource IDs and recovery steps live in [`chat/DESIGN.md`](../chat/DESIGN.md). |
| **GitHub** (`bayleaf-ucsc` org) | `rndmcnlly` (verified for `amsmith@ucsc.edu`); org verified to `ucsc.edu` | `bayleaf-ucsc/bayleaf` repo, GitHub Pages (`bayleaf.dev`), public GHCR Chat images | Add a second org Owner. General-purpose spinoffs (`lathe`, `owui-cli`, `gws-toolkit`, OpenCode/OpenChamber plugins) stay outside the org as upstream open-source tools. |
| **CILogon** (InCommon Federation) | Institutional OIDC client registration; admin contact `amsmith@ucsc.edu` | UCSC authentication client for Chat and API | Update institutional admin contact via CILogon. |
| **Google Cloud** (`gws-cli-playground-ucsc` active; `bayleafchat` dormant) | `amsmith@ucsc.edu`; GCP projects | Internal `@ucsc.edu` OAuth client and `gwsQuotaConsumer` quota project for Google Workspace tools (`gws-cli-playground-ucsc`); disabled Vertex AI project (`bayleafchat`) | Add a second `roles/owner` principal on the project (and billing account). |
| **OpenRouter, Tinfoil, Daytona, Tavily** | `amsmith@ucsc.edu`; personal vendor accounts | Inference API keys (OpenRouter, Tinfoil), ephemeral sandboxes (Daytona, 30-day inactivity reaper), web search/extract (Tavily) | Rotate or re-issue API keys and update Worker/App secrets. No durable account records live in these vendors outside active sandboxes. |

## Continuity posture

Every account holding BayLeaf state is either rooted in `amsmith@ucsc.edu`
(so account recovery runs through UCSC identity rather than a personal Gmail)
or isolated in a dedicated service team where `amsmith@ucsc.edu` is co-owner
(DigitalOcean, where DO does not support cross-account transfer of managed
Postgres or App Platform apps without a full rebuild).

Bus factor today is **1** by choice: no second administrator has been added.
Adding one on Cloudflare, DigitalOcean, GitHub, and GCP is a dashboard
operation rather than a rebuild.

## What this is not

- **Not a proposal for UCSC IT to adopt BayLeaf.** The point is to avoid
  stranding users in an untransferable personal-account tangle, whether the
  future is shared stewardship or an orderly shutdown.
- **Not a security model.** MFA, secret handling, and threat boundaries live in
  [SECURITY.md](SECURITY.md).
- **Not vendor neutrality.** Replacing the underlying vendors themselves is
  tracked in [DEPENDENCIES.md](DEPENDENCIES.md).
