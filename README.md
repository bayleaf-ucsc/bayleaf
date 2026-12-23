# BayLeaf

BayLeaf is a situated counterplatform for Generative AI at UC Santa Cruz: an
experimental service operated by [Adam Smith](https://adamsmith.as) (Dept. of
Computational Media). It offers a working platform on different terms: local,
bounded, revisable, and answerable to the contexts in which it is used.

It is built by connecting shared projects, not by rebuilding a model company.
[Open WebUI](https://openwebui.com/) powers Chat, with BayLeaf's Python tools,
filters, and prompts running inside it. [OpenCode](https://opencode.ai/) and
[OpenChamber](https://openchamber.dev/) provide local agent experiences; the
Cloudflare-based BayLeaf API supplies inference, authentication, and client
configuration. OpenRouter and Tinfoil provide metered inference rather than
BayLeaf-operated GPUs. Providers serving open-weight models may use shared
inference stacks such as [vLLM](https://github.com/vllm-project/vllm)
and [SGLang](https://github.com/sgl-project/sglang); BayLeaf does not control
which stack handles a request. We contribute interoperable fixes upstream and
publish reusable integrations rather than maintaining campus-specific forks.

BayLeaf has undergone a security review by UC Santa Cruz ITS: the campus Chief
Information Security Officer (CISO) and his team cleared it to handle data up to
[Protection Level 3 (P3)](https://its.ucsc.edu/get-support/it-guides/data-and-it-resource-classification/data-protection-levels/).
That is a security determination, not blanket permission for every use of
regulated records and **not** an adoption of BayLeaf as an ITS-operated or
ITS-supported service; it remains faculty-operated. See [`SECURITY.md`](SECURITY.md)
and [`politics/SECURITY.md`](politics/SECURITY.md).

## Services

### BayLeaf Chat: [chat.bayleaf.dev](https://chat.bayleaf.dev)

An [Open WebUI](https://openwebui.com/) deployment offering curated AI models to
UCSC students, faculty, and staff. Features include:

- A **Basic** model backed by a rotating LLM and customized with a campus-aware
  system prompt
- Curated proprietary and open-weight models, all routed through OpenRouter ZDR
- **Invite-code-gated groups** for course-, department-, or role-specific models
  and toolkits
- **Web Context**, **Code Sandbox**, and read-only **Google Workspace** toolkits
- Rate and depth limits for fair, bounded access

### BayLeaf Sandboxes: [sandbox.bayleaf.dev](https://sandbox.bayleaf.dev)

Private, persistent Linux workspaces in the browser (backed by
[Daytona](https://www.daytona.io/)), with owner-authenticated launchers for
OpenCode Web, VS Code, JupyterLab, a file browser, a terminal, and a hosted
desktop. Meant as a quick place to run code or try file-working agents without
installing software or exposing files on your own computer.

### BayLeaf API: [api.bayleaf.dev](https://api.bayleaf.dev)

Metered inference, web tools, and sandbox access for desktop agent apps like
[OpenChamber](https://openchamber.dev/) (working on your own local folders,
whether notes, syllabi, spreadsheets, or code), scripts, and CLI tools:

- **Keyless inference and web-tool access** from the campus network (`169.233.x.x`)
- **API key access** for off-campus use (self-issued via the dashboard)
- **Web search & fetch**: search the web and extract clean page content from
  one or many URLs at a time, both backed by Tavily
- **Code sandbox**: persistent Linux environments (backed by
  [Daytona](https://www.daytona.io/)) for running code and working with files,
  authenticated with a personal API key (including on campus)
- Leaves system and developer instructions under the API caller's control
- **Plaintext inference via OpenRouter**, limited to models with a nonempty
  `hugging_face_id` and a resolving Hugging Face repository (missing, negative,
  or unavailable evidence fails closed with HTTP 403)
- **Sealed confidential inference via Tinfoil**, whose current catalog lists
  only open-weight models. The requested model and body are encrypted from
  BayLeaf, though non-streaming usage metadata can report the executed model

### Status: [uptime dashboard](https://stats.uptimerobot.com/tJ1Qkm7L0R)

Public uptime dashboard for BayLeaf services.

### Direct Agent Integrations

BayLeaf also documents ways for local agents to use campus services such as
Google Workspace and Canvas without routing those service API calls through
BayLeaf Chat or BayLeaf API. See the architecture, credential flows, and trust
boundaries in [`DIRECT-INTEGRATIONS.md`](DIRECT-INTEGRATIONS.md).

## Support

Questions, problems, or feature requests?
**[Open an issue](https://github.com/bayleaf-ucsc/bayleaf/issues)** on this repo.

This is a small, faculty-operated project. Response times are best-effort, but
every issue is read.

## Privacy

All active LLM inference uses **zero-data-retention (ZDR)** providers. Chat and
the API's Standard inference use [OpenRouter](https://openrouter.ai/); API Sealed
uses Tinfoil, with the requested model and body encrypted from BayLeaf. No LLM
provider routinely stores prompts or completions; see [PRIVACY.md](PRIVACY.md#subprocessors)
for exceptions. Vertex AI, AWS Bedrock, and NRP are
disabled and carry no traffic. Non-AI features that require persistent storage,
such as the Daytona-backed Code Sandbox, store user files by necessity.

## This Repository

- `api/`: BayLeaf API Cloudflare Worker ([api.bayleaf.dev](https://api.bayleaf.dev))
- `chat/`: BayLeaf Chat DigitalOcean App ([chat.bayleaf.dev](https://chat.bayleaf.dev)): workspace models, custom tools, filters, monitoring probe, and [design doc](chat/DESIGN.md)
- `sandbox/`: BayLeaf Sandboxes public home and managed-app dashboard ([sandbox.bayleaf.dev](https://sandbox.bayleaf.dev))
- `landing/`: Static GitHub Pages site published at [bayleaf.dev](https://bayleaf.dev): one comprehensive landing page (companion docs live as GitHub-served markdown: [GETTING-STARTED.md](GETTING-STARTED.md), [PRIVACY.md](PRIVACY.md), [SUPPORT.md](SUPPORT.md), [USE-CASES.md](USE-CASES.md), [DIRECT-INTEGRATIONS.md](DIRECT-INTEGRATIONS.md))
- `inbox/` and `rooms/`: Separate Workers for opt-in email/webhook inboxes (`bayleaf-inboxes.dev`) and shared-state rooms (`bayleaf-rooms.dev`)
- `telemetry/`: First-party aggregate telemetry collector (`telemetry.bayleaf.dev`)
- `politics/`: Position papers, dependency and account audits, university AI landscape, FERPA/HECVAT/security exhibits, and VPATs

This repo is **publicly visible**. It never contains API keys, credentials, or
other sensitive configuration.

## GenAI Disclosure

Nearly 100% of the code, documentation, and other project data in this
repository was created using generative AI in agentic coding tools. That is
deliberate: it shows that a university already has enough capacity to build and
run a service like this, without ceding control or responsibility to external
parties. Critics, allies, and other humans seeking a direct human connection
should contact [Adam Smith](mailto:amsmith@ucsc.edu) directly.

## Contact

[Adam Smith](mailto:amsmith@ucsc.edu) · [UCSC Directory](https://campusdirectory.ucsc.edu/cd_detail?uid=amsmith)
