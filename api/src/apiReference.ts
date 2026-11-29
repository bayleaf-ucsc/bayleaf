/** Shared by the raw specification and its classical Scalar presentation. */
import type { Bindings } from './types';
import { ALT_BACKENDS, isBackendEnabled } from './constants';
import { maxGrantSeconds } from './grants';

export function apiOverview(env: Bindings): string {
  return `BayLeaf API serves the UC Santa Cruz campus community: Standard inference, encrypted Sealed inference, web tools and persistent Linux sandboxes. This is the HTTP reference, generated from the route definitions and Zod schemas that live beside the implementation.

## Start here

- **Connecting an agent or choosing a workflow?** Read [the agent integration guide](/llms.txt), including external Google Workspace and Canvas CLI integrations. Those CLIs call their own services, not BayLeaf inference routes.
- **Implementing an HTTP client?** Read the operations, schemas and examples below, or [the raw OpenAPI JSON](/docs/openapi.json). This page renders that same specification, not a separately maintained contract.
- **Inspecting how it works?** [Browse the source](https://github.com/bayleaf-ucsc/bayleaf/tree/main/api) or [ask for support](https://github.com/bayleaf-ucsc/bayleaf/blob/main/SUPPORT.md).

## Access and first request

Use standard base URL https://api.bayleaf.dev/v1. Obtain the current recommended model from [GET /recommended-model](/recommended-model), rather than hardcoding a documentation snapshot.

| Access | What it is for |
| --- | --- |
| API key | Personal account access; issue at [the dashboard](/dashboard). Send Authorization: Bearer with the key. |
| Dedicated sandbox credential | Access bound to one owner and sandbox, with separate rotation and revocation from the API key. Uses the owner’s existing allowances. No automatic expiry; kept in Daytona Secrets, not copied into guest files. See [custody and lifecycle](https://github.com/bayleaf-ucsc/bayleaf/blob/main/api/SANDBOX-CREDENTIALS.md). |
| Campus Pass | Omit Authorization on supported operations. [GET /campus-pass](/campus-pass) checks network eligibility, the approximate shared request allowance and whether the Standard pool is available without spending a request. |
| App token | Expiring, scoped delegation of an owner's account: selected-model standard inference, allowance and identity reads, web search/fetch, reads or archiving in bound inboxes, files in bound sandbox folders${env.ROOMS_ENABLED === 'true' ? ', and reading or managing all the owner\'s rooms' : ''}. See the Grants workflow and exact schemas below. No discovery, other sandbox operations or Sealed. |
| Browser session | BayLeaf's own dashboard/grant management; not a cross-origin app credential. Cookie-authenticated writes require the BayLeaf origin. |
| Inboxes | ${env.INBOXES_ENABLED === 'true' ? 'Enabled' : 'Disabled'} on this deployment. Owner operations accept API keys and sandbox credentials. App tokens can read or archive messages only in their bound inboxes with the appropriate scope. Campus Pass and browser sessions cannot make owner API calls. |
| Rooms | ${env.ROOMS_ENABLED === 'true' ? 'Enabled' : 'Disabled'} on this deployment. Owner operations accept API keys, sandbox credentials and rooms.* app tokens: not Campus Pass or browser sessions. Participants use rk_ capability links on bayleaf-rooms.dev. |

Public operations explicitly declare no authentication. An empty alternative on a campus-supported operation means keyless access is conditional on the trusted campus network, not that arbitrary off-campus requests are accepted. Sandbox and personal usage inspection require personal access. GET /whoami reflects the account email and credential kind a caller acts for (null email under Campus Pass; app tokens only with the identity.read scope). GET /directory/{cruzid} reflects one public campus directory entry for API key callers, uncached and capped per account.

## Inference and privacy boundaries

Standard inference uses OpenAI-shaped JSON through zero-data-retention endpoints on OpenRouter, restricted to verifiably open-weight models. Alternate Standard backends: ${ALT_BACKENDS.map(b => `${b.label}: ${isBackendEnabled(env, b.key) ? 'enabled' : 'disabled'}`).join('; ')}.

POST /v1/decisions evaluates named Choice, Noul and Score questions over text/JSON using the same backend allowance. A scoped token authorizes model slugs, not modalities; using a model in the wrong operation is rejected. Embedded images (PNG/JPEG) use Clef/Clef Flash/Clef Omni; audio (PCM16 WAV) and video (conventional MP4, no edit lists/fragments) require Omni. Media pins the Cloudflare ZDR endpoint with no fallback. Limits and format restrictions are described in llms.txt and api/DECISIONS.md. Still images cannot be combined with video, and videos with/without soundtracks cannot be mixed. No remote fetching, uploads, nested media parts or silent text fallback. Confidential decisions use the separate Sealed route (POST /sealed/v1/decisions with Tinfoil's decision-* models and native schema), with no media parity claimed.

Sealed is ${env.SEALED_ENABLED === 'true' ? 'enabled' : 'disabled'} on this deployment. It requires a client that verifies attestation and encrypts bodies with EHBP, not an ordinary plaintext OpenAI client. BayLeaf relays ciphertext without the enclave-bound decryption key. Standard and Sealed expose request metadata; BayLeaf retains no inference content. See [retention boundaries](https://github.com/bayleaf-ucsc/bayleaf/blob/main/api/RETENTION.md).

## Allowances and recovery

Computer use operates only on an already-running sandbox Desktop, through owner-authenticated /sandbox/computer/* methods. It never creates, starts or wakes compute. Open a generation-bound observation session first; screenshots recheck the Xfce session identity. Input and screenshot transit is uncached and unlogged, distinct from persistent applications/files/agent histories inside the sandbox. Toolbox reads do refresh Daytona activity. See the Sandbox operations and [agent workflow](/llms.txt#computer-use). No human/agent floor lock is implemented yet.

Inboxes are ${env.INBOXES_ENABLED === 'true' ? 'enabled' : 'disabled'}${env.INBOXES_PILOT_OWNER ? ' for operator-only qualification; other accounts receive 404' : ' for authenticated BayLeaf campus owners with API keys or sandbox credentials'}: email and HTTP reception stores sender-controlled content, unlike content-free inference. New email inboxes can optionally require verified DKIM domain allowlists and selector pins, capped at 1 MiB; omitted/null policy remains unrestricted. This authenticates domain signing authority, not a person. Check /inboxes/limits for effective restricted-creation availability. This is not zero data retention; the operator can technically read stored messages. Messages expire 90 days from receipt, regardless of reading or archiving. Addresses are not secrets. See the Inboxes operations for credentials, limits and asynchronous destruction.

Rooms are ${env.ROOMS_ENABLED === 'true' ? 'enabled for authenticated BayLeaf campus owners' : 'disabled'}: durable shared logs (JSON or Yjs) for static apps, relayed live to participants holding capability links on https://bayleaf-rooms.dev. Like Inboxes, rooms store participant content: this is not zero data retention, and the operator can technically read it. Each room ends at a fixed expires_at (default 30 days, at most 90) that use never extends. See the Rooms operations and [the participant contract](/docs/rooms.md).

Allowance units differ: dollars versus request counts. Use GET /usage or the API dashboard for account allowances and GET /campus-pass to check Campus Pass availability for Standard. An unknown reading does not mean the allowance is used up. Availability checks are advisory, never reservations or model-health guarantees.

App tokens are ${env.GRANTS_ENABLED === 'true' ? 'enabled' : 'disabled'}; the current maximum lifetime is ${maxGrantSeconds(env)} seconds. Follow the Grants workflow for direct issuance or visitor consent. Exact fields, expiry units, authentication alternatives and error examples are attached to those operations and schemas, not maintained as a second table in the agent guide.

Always handle the actual response: eligibility, limits, models and inference endpoints can change after discovery. Error schemas are operation-specific. App-token expiry/revocation requires explicit authorization again, not automatic renewal. Keep credentials out of URLs, logs and public page source.`;
}
