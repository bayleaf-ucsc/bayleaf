# BayLeaf security exhibit

**Operator and sole administrator:** Adam Smith, Associate Professor, Computational Media, UC Santa Cruz (<amsmith@ucsc.edu>)

**Exhibit updated:** 2026-12-22

**Review:** AI agents via OpenCode, supervised by Adam Smith.

## Scope of campus review

UCSC's Chief Information Security Officer and ITS security team cleared BayLeaf
on technical security grounds to handle data through
[Protection Level 3 (P3)](https://its.ucsc.edu/get-support/it-guides/data-and-it-resource-classification/data-protection-levels/).
BayLeaf remains faculty-operated. ITS does not operate or support it.

**Approval depends on the use.** Technical clearance does not authorize every
disclosure of student education records. No separate platform-wide Registrar
approval is pending. Users must establish that their particular use complies
with FERPA and any other applicable rules, including when they send records to
a tool or share them with other people. See the [privacy notice](../PRIVACY.md)
and [FERPA analysis](FERPA.md).

**Never submit P4 data**, including protected health information, payment card
data or personal information classified at P4. BayLeaf has no business associate
agreement it relies on for active inference. Selecting Sealed does not
change these limits.

<a name="1-architecture"></a>
<a name="2-data-handling"></a>
<a name="21-what-is-not-retained"></a>
<a name="23-zdr-boundary-disclosure"></a>

## Who can read prompts and responses?

| Service | Who processes the content | What the BayLeaf administrator can access |
|---|---|---|
| Chat | Open WebUI on DigitalOcean sends plaintext to OpenRouter and the selected provider. | Stored conversation history and uploads, including archived chats. |
| Standard API | A Cloudflare Worker forwards plaintext to OpenRouter and the selected provider. | Request metadata. The proxy neither logs nor caches prompts or completions. The administrator could deploy code that captures them. |
| Sealed API | The client verifies a Tinfoil enclave and encrypts the request to it before transmission. The enclave processes plaintext. | The relay sees ciphertext and metadata. It lacks the key to decrypt the request or response, even if the administrator changes the relay code. Client and provider assumptions are below. |

### Inference retention

BayLeaf's zero data retention (ZDR) policy covers **managed inference only**.
It excludes stored Chat history, tools, and personal endpoints users select
through Tether. OpenRouter provides commercial service under terms outside a
UC-negotiated contract.

BayLeaf enables [Verified ZDR Only](https://openrouter.ai/blog/announcements/verified-zdr/)
account-wide for Chat and Standard API inference. OpenRouter accepts either a
quarterly independent audit or Stripe's vendor security assessment. The badge
alone cannot establish that every provider underwent an independent audit.

**Safety Retention** separately controls whether providers may keep even
unflagged content for abuse prevention. BayLeaf disables every exception.
Check [account settings](https://openrouter.ai/settings/privacy) for Google,
OpenAI, All other models and any new groups. All Data Training options must
also be off, including publication and discounts.
[OpenRouter's policy](https://openrouter.ai/docs/guides/features/zdr) allows
retention of suspected child sexual abuse material for review, reporting and
legal preservation even under ZDR.

Providers receive operational metadata such as model, timing and token counts.
OpenRouter also receives the keyed API user's email for rate limiting; Tinfoil
receives account email metadata. See [subprocessors](../PRIVACY.md#subprocessors)
and the [dependency audit](DEPENDENCIES.md).

Chat offers curated proprietary and open-weight models. The Standard API
requires an OpenRouter model identifier linked to a resolvable Hugging Face
repository and rejects unverifiable models with HTTP 403. Sealed relies on
Tinfoil's catalog: BayLeaf cannot independently enforce an open-weight rule
on an encrypted model selection.

<a name="23a-zero-operator-access-posture-api"></a>
<a name="7-design-principles"></a>

### Sealed: limits on operator access

Standard has no standing operator access to content in transit, but no
attestation prevents a logging deployment. Sealed adds a technical barrier
at the relay. Its zero operator access claim depends on the following:

- **Client code.** In OpenChamber, users pin `opencode-tinfoil` locally. The
  extension requires the pin; a manually configured provider may load the
  latest package if the pin fails. A pin does not fix every transitive
  dependency. The extension and other local plugins can read prompts before
  encryption. BayLeaf's standard remote configuration can add plugins.
  See [client setup](../OPENCHAMBER.md) and [configuration details](../api/src/routes/llms.ts).
- **Who supplies instructions.** BayLeaf remote configurations deliver hosted
  skills. The extension fetches skills automatically, and the Sandbox
  configuration supplies a plugin. These can influence the agent before
  encryption. To limit that authority, review and pin the configuration locally.
  For Sealed, a manually configured provider with a pinned encryption plugin
  can run without the extension or BayLeaf remote configuration.
- **Conflict of interest.** BayLeaf's operator also maintains the encryption
  plugin. Build provenance lets reviewers check a release against public
  source. Users still trust the author unless they review the code themselves.
- **Verification and provider state.** The client must independently verify
  the router, enclave workload and encryption key. The
  [protocol model](../api/fv/ehbp-proverif/README.md) assumes a verified key.
  It does not validate [V3 verification](../api/README.md#sealed-v3-migration).
  The [earlier source review](../api/fv/evidence/2026-11-29-tinfoil-state-audit.md)
  cannot establish whether the current router keeps content retrievable later
  with BayLeaf's credential. That assumption needs separate confirmation.

The relay rejects plaintext instead of falling back to Standard. It can still
replay, interrupt or withhold traffic. Identity, timing, message sizes,
attestation challenges, host choices and billing remain visible. Non-streaming
usage metadata can reveal the executed model. Hybrid encryption depends on
client and enclave support; V3 alone does not guarantee it.

Campus Pass users share a Tinfoil key. Without a separate `user_cache_secret`
per person, cached-token counts can confirm that another user recently sent a
guessed prompt prefix. A default secret shared within one process or browser
page may cover several people. See [Sealed traffic and caching](../api/RETENTION.md#sealed-traffic-sealed-enabled).

<a name="post-quantum-migration"></a>

Hybrid TLS negotiation is independent of Sealed's application encryption.
See [outbound compatibility and rollback](../api/SERVICE-OPERATIONS.md#post-quantum-migration).

<a name="22-what-is-retained"></a>
<a name="24-retention-and-deletion"></a>

## Stored data and deletion

The administrator can access the stores below. Encryption at rest protects
storage media while leaving administrative access intact. Deletion from live
storage can precede expiry of provider recovery copies.

| Records | Storage and retention |
|---|---|
| [Chat](../chat/RETENTION.md) | DigitalOcean encrypted PostgreSQL holds accounts, settings, group grants and conversations. Users can delete conversations immediately. Daily cleanup removes active and archived conversations after 30 days of inactivity, subject to records holds. Database recovery copies can last seven more days. |
| Chat uploads | DigitalOcean Spaces encrypts files at rest. Deleting a conversation leaves attachments for a separate daily sweep of unreferenced files at least 24 hours old. |
| Model eligibility | Cloudflare KV caches definite eligibility verdicts for 24 hours. Unknown verdicts and request content stay out of this cache. |
| [API accounts](../api/RETENTION.md) | Cloudflare D1 holds identity, tokens, provider credentials, access records and sandbox references. Chat and API accounts have separate 18-calendar-month inactivity rules, subject to holds and exemptions. Profile data can last as long as the account. |
| API allowances | Cloudflare Durable Objects hold current spend windows, request markers and billing identifiers, without prompts or responses. Account retirement triggers meter erasure and deletion of the D1 reset audit log. Campus Pass meters expire an hour after the week ends. Recovery history can last another 30 days. |
| [Sandboxes](../api/RETENTION.md#code-sandbox-daytona) | Daytona hosts persistent files. Daily cleanup deletes the sandbox and its filesystem after 30 days without recorded activity. Revoking an API key alone leaves the sandbox intact. |
| [Inboxes](../inbox/DESIGN.md) | Cloudflare R2 and D1 store email and webhook payloads, headers and search data. Messages expire 90 days after receipt. Physical cleanup can lag; live recovery qualification remains incomplete. |
| [Rooms](../rooms/DESIGN.md) | Cloudflare stores shared entries and access metadata. Every link holder can export the whole room. Default expiry is 30 days; owners can extend it up to 90 days ahead at a time. Recovery copies can last 30 days after deletion. |
| [Operational telemetry](../telemetry/README.md) | Private Cloudflare D1 records include public page arrivals and aggregate service metrics. Live access ends within 90 days of observation. Physical deletion can lag, followed by up to 30 days of recovery history. |

<a name="4-subprocessors"></a>

See [subprocessors](../PRIVACY.md#subprocessors), [GitHub extension downloads](../PRIVACY.md#what-stays-on-my-device)
and the [dependency inventory](DEPENDENCIES.md).
Web tools send queries, URLs and page content to Tavily. Sandbox code and
files are accessible to Daytona. Review [direct integrations](../DIRECT-INTEGRATIONS.md)
separately when a local agent can access campus records. On service shutdown,
the operator will destroy BayLeaf databases and object storage. The operator
commits to at least 90 days' advance notice to UCSC. Users can export chats
during that time, subject to ordinary deletion schedules.

<a name="6-credential-management"></a>

### Credential custody

| Location | Credentials |
|---|---|
| DigitalOcean runtime | Database URL; encrypted environment variables for CILogon, session signing and object storage |
| Open WebUI admin settings and tool configuration | OpenRouter, Daytona and search keys; disabled Vertex and Bedrock connections |
| Cloudflare Worker secrets | CILogon, Daytona, OpenRouter provisioning and inference, Tinfoil administration and inference, campus pools and any configured credentials for disabled backends |
| Cloudflare D1 | BayLeaf key mappings and per-user OpenRouter and Tinfoil credentials |
| [Daytona Secrets](../api/SANDBOX-CREDENTIALS.md) | Sandbox-specific API credentials. Older installations may hold managed copies of ordinary keys until migration. |

<a name="3-authentication-and-access-control"></a>
<a name="31-chat"></a>
<a name="32-api-two-access-modes"></a>
<a name="33-model-access-control"></a>
<a name="5-rate-limiting-and-abuse-prevention"></a>
<a name="chat"></a>
<a name="api"></a>
<a name="sandboxes"></a>

## Access and spending controls

[Chat](../chat/DESIGN.md) and the [API](../api/src/routes/auth.tsx) use
CILogon sign-in. Chat checks the exact `ucsc.edu` email domain and relies on
the identity provider's assertion. The UCSC selection is editable. The API
also checks that UCSC issued the identity. Chat disables password login,
reconciles affiliation groups at sign-in, and grants model access to groups
or individuals. Per-user sliding request limits span models and include admins.

Campus Pass grants keyless access to supported inference and web tools from
UCSC network ranges. It grants [no sandbox access](../api/src/routes/sandbox.ts).
Account holders use revocable BayLeaf keys; the proxy keeps provider keys
server-side. App tokens carry approved scopes. Sandbox credentials have a
separate revocation control and can survive personal key revocation.

**API dollar allowances are enabled** in the [Worker configuration](../api/wrangler.jsonc).
Standard and Sealed share an account's five-hour session starting at first
admission and a weekly allowance resetting Monday at midnight Pacific.
App tokens and sandbox credentials draw on the owner's allowance. Only the
signed-in recipient can redeem an operator-granted reset on the dashboard.

Provider charges post after responses finish. Already admitted requests can
take spending over the limit; concurrency controls bound the number of such
requests, not their cost. Provider caps provide a backstop.

Campus Pass users on the same IPv4 address or IPv6 /64 share both meters
and cannot redeem resets. A weekly keyed hash identifies the meter without storing the raw
address. BayLeaf reads per-request cost from the passing Standard response
or Sealed usage header and estimates missing costs for successful requests.
See [metering logic](../api/src/allowances.ts), [Standard](../api/src/routes/proxy.ts)
and [Sealed](../api/src/routes/sealed.ts) enforcement.

<a name="8-limitations-and-honest-disclosures"></a>
<a name="9-contact"></a>

## Accountability and incident reporting

One administrator controls deployments and handles incidents. BayLeaf has
no formal incident response or change management process, scheduled penetration
testing or SOC 2 certification. Use the [vulnerability reporting policy](../SECURITY.md)
to report a security issue privately.
