# Position: Procure Inference, Preserve Agency

*Working position, revised with Adam in September and December 2026. These are
developing commitments, not a finished procurement specification.*

## The choice before the campus

Even when a university system signs a universal agreement for corporate AI
packages (as UCOP did with OpenAI in November 2026), the underlying choice
remains: treat AI as a monolithic vendor bundle, or separate it into clean,
protocol-bound layers.

Four distinct layers get fused together inside commercial chatbots:

- **Interfaces** (what you look at and type into, such as
  [OpenChamber](https://openchamber.dev/) or Open WebUI)
- **Providers / systems** (what handles identity, metering, and API routing,
  such as the BayLeaf API)
- **Execution environments** (where files live and programs run: your own
  computer, or a hosted workspace like BayLeaf Sandboxes)
- **Models** (the weights doing inference, such as `zai-org/GLM-5.3-Flash`)

A monolithic product (the Claude desktop app talking to the Claude platform and
Claude models) hides those seams. A modular stack separates them so you can
swap any piece. Crucially, modular remixing includes **desktop apps** running on
your own computer: pairing an open interface with metered campus inference shows
"agentic AI" for what it actually is, not an exotic new appliance, simply
another way to use your computer on your own folders, scripts, and tools.

Think of campus internet access: a university buys connectivity, not
subscriptions to a handful of approved websites. Models aren't as uniform as
electrical outlets (their capabilities, quirks, and interfaces differ), so
switching suppliers takes care. Still, changing an inference provider shouldn't
force an entire campus out of its working environment.

## Normal technology, not radical monopoly

Generative AI sits in a familiar succession: **Internet → Web → Cloud →
Generative AI**. Each layer built on the last, and the first three reshaped
university work without destroying higher education. That history argues against
both vendor hype and existential panic. Treating GenAI as consequential normal
technology leaves room for curiosity, criticism, experimentation, and selective
refusal.

The real danger isn't that the technology exists; it is Ivan Illich's
[radical monopoly](https://en.wikipedia.org/wiki/Radical_monopoly), where a
convenient tool hardens into an inescapable infrastructure (think Car Culture).
You don't have to be a ChatGPT customer to use AI, yet if every approved campus
option locks you into the same bundled terms, there was never really an
alternative.

BayLeaf aims instead for
[convivial tools](https://en.wikipedia.org/wiki/Tools_for_Conviviality) (bike,
not car): human-scale infrastructure that people can understand, repair, and
modify, simple enough to run on a fraction of one teacher's time rather than a
dedicated IT bureaucracy.

## Make the alternative eligible

An RFP can kill an architecture before anyone evaluates it. If an "AI solution"
has to come from one vendor with its own model, chat UI, history database, and
admin console, any campus-operated or unbundled arrangement is disqualified on
page one.

Procurement should evaluate the whole working arrangement, including campus-run
components and separately purchased pieces. Security, accessibility, support,
maintenance, and continuity still have to be met, and can be divided cleanly
between the university and its suppliers.

Campuses should ask:

- Can people use independently chosen desktop or web software with the inference
  service?
- Can the university swap inference suppliers without replacing everyone's
  interfaces, course materials, and workflows?
- Who retains content, who can read it today, and who has the power to change
  the system to read it tomorrow?
- Can courses and departments extend the service without maintaining a fork of
  its core software?
- What are the full costs, including operation, support, accessibility,
  integration, and exit?

Integrated products can still earn a place on campus, and a corporate vendor
with economies of scale could genuinely win a fair comparison on privacy or full
operating cost. They just shouldn't define the baseline for campus AI, because
autonomy and privacy carry real value that per-seat subscription pricing hides.

## Integrated chatbots should be optional

A campus can reject corporate bundles while still supporting selected uses of AI
on better terms. Objections to data retention, operator access, and vendor
lock-in ought to change what the university provides.

Ordinary campus services (such as degree advising) shouldn't require an
integrated chatbot. With a supported inference route and decent onboarding,
ordinary users can run alternative clients, including desktop apps: **exemption
from surveillance must not be a power-user-only feature.** Hosted campus chat
can sit alongside that route for people who want browser convenience.

This campus-level rule doesn't dictate every syllabus. Instructors may require
specific tools when teaching disciplinary methods. Our goal is to make open
alternatives easy to offer, rather than letting corporate packages look like the
only realistic option (how courses handle required tools remains a pedagogical
question for faculty and students to work out).

## Retention and operator access are different questions

"Not used for training" guarantees neither zero retention nor zero operator
access. A service can save nothing to disk and still let an operator inspect
live traffic or push an update that starts logging.

Procurement should separate five things:

- **Retention:** where prompts, replies, files, and histories persist.
- **Standing access:** which operators can routinely read content.
- **Change authority:** who could modify the service to start capturing content.
- **Architectural protection:** which operators are technically blocked from
  reading content, and how clients verify that block.
- **Metadata:** what stays visible even when content is protected.

A campus should support at least one route where neither campus nor provider
operators can read prompt content. Client support for attested, encrypted
inference is still young, so we accept weaker transitional routes (including
zero-retention proxies whose operator could still deploy logging) as long as
their limits are stated plainly.

Hosted chat and privately accessed inference have different custody boundaries.
Some operator visibility can be acceptable in a supported Chat service if users
have real exits: visibility should match what support requires, not grant a
blanket right to read people's work. Compare campus email with HTTPS traffic to
an outside mail server: providing connectivity doesn't require custody of
message content (though technical custody doesn't make records immune from legal
discovery or public-records law).

**Open tension:** how fast does the strongest private mode become usable by
ordinary people? As long as attested encryption takes extra setup while weaker
hosted chat is one click away, transitional pragmatism pulls against the
commitment that strong privacy shouldn't belong only to power users.

## AI legibility and local authorship

Conventional "AI literacy" mostly stops at turning passive consumers into
critical consumers inside someone else's read-only platform. If prompts, tools,
and context stay buried inside a monolithic chatbot, people barely see what is
shaping the output.

**AI legibility** asks the authoring questions instead:

- **Interfaces:** Can you change the interface someone works in?
- **Systems:** Can you offer a tool or service that another person's agent can
  use?
- **Models:** Can you steer a model's behavior by encoding experience into
  portable prompts and skills, rather than relying on centralized retraining?

Often the fastest way to build that literacy is to use an interface that didn't
come from a Big AI vendor, run it on your own computer, and then swap the
provider and model underneath it.

Institutional sovereignty alone doesn't guarantee agency: campus administrators
can become overseers, and instructor control is not student agency. Following
the open–closed principle, campus infrastructure should hold a stable core that
courses, labs, and staff units can extend with plain-text prompts, skills, and
authorized tools (loaded by participants' own agents) without forking the core
platform. Coding agents may lower the cost of maintaining those local
adaptations, though that stays a hypothesis until tested: if incompatible local
variants turn into persistent integration friction, that counts against them.

## Open weights and bounded provision

Paying for open-weight models puts money behind publishers who release usable
weights into a shared commons instead of locking capability behind closed
corporate APIs, even for people who never run weights locally. Publishing usable
weights is our current catalog bar, though open weights don't settle licensing,
training-data, or labor politics.

A campus catalog doesn't need every model. Exclusions should carry public,
contestable criteria and a way to request alternatives. Just as important, skills
and plain-text files built on a bounded campus service travel with participants
if they move to other providers or local hardware.

## Ecological sufficiency

Energy, water, hardware manufacturing, and disposal belong in any honest
accounting of AI infrastructure, and none of them are fully priced into token
bills. Cheaper or faster models are not a reason to expand usage without bound.

Campuses should aim for enough capability for worthwhile work: smaller models
where adequate, usage caps, and declining low-value computation rather than
treating frontier scale or rising usage as success. Usage caps and mid-sized
defaults don't by themselves prove a smaller environmental footprint (real
comparisons require workload and datacenter evidence), and operational reporting
should separate what is measured from what remains unknown.

## Dual power, municipalism, and what BayLeaf demonstrates

How do you push back against ChatGPT, Claude, and Gemini even as universities
sign systemwide deals for them? Not by founding another big AI vendor.

BayLeaf practices [dual power](https://en.wikipedia.org/wiki/Dual_power) (or
counterpower): building a working alternative alongside incumbents that changes
what looks possible. It is neither an outside IT vendor nor an official UCSC ITS
service; it has no budget, revenue, customers, or deliverables. As Saul Alinsky
put it in *Rules for Radicals*, "the price of a successful attack is a
constructive alternative." Our goal isn't to secure institutional funding or
adoption for BayLeaf itself, but to make modular alternatives credible and
impossible to dismiss as hypothetical.

It also follows [municipalism](https://en.wikipedia.org/wiki/Municipalism):
BayLeaf is 100% exclusive to UC Santa Cruz, not trying to scale into a
multi-campus platform. Other universities can copy and remix the same
open-source building blocks (desktop apps, web interfaces, API gateways, skills)
for their own communities, helped along by upstream patches we contribute back.

In production today, BayLeaf separates its roles honestly across three lanes:

- **BayLeaf Chat** is deliberately ChatGPT-like and monolithic, built for **harm
  reduction**: medium-sized curated ZDR models (both proprietary and
  open-weight), teacher-written system prompts, and no fees or data harvesting.
  It stores conversation history for cross-device use, which the operator can
  read.
- **BayLeaf API and BayLeaf Sandboxes** carry the **modular** stack: swappable
  desktop apps (like OpenChamber on your own computer), Daytona-backed browser
  workspaces, and plaintext OpenRouter ZDR inference restricted
  programmatically to open-weight models. The plaintext API retains no prompt or
  completion content, though a deployer could alter it to log (a zero-operator-access
  posture, not hardware attestation).
- **BayLeaf Sealed** relays end-to-end encrypted requests to attested Tinfoil
  enclaves so neither BayLeaf nor upstream operators can read prompts or model
  selection. Non-streaming usage metadata stays a separate boundary, and Tinfoil
  controls the enclave catalog.

BayLeaf still depends on commercial cloud and inference providers (audited in
[DEPENDENCIES.md](DEPENDENCIES.md)); the argument is about keeping those
dependencies legible and replaceable. Operating a real service proves an
alternative can run. Whether any particular use of AI is worthwhile remains a
question for the people and practices involved.
