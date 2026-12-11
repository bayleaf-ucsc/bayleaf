# Use Cases

Concrete recipes for getting work done with BayLeaf.

These are illustrative scenarios drawn from real campus use, written for people
who want to know *what BayLeaf is good for* before they invest time learning
it. Each entry names the situation, the recommended approach (which service,
which integrations, sometimes the literal prompt to start with), and any honest
caveats.

> **These are not speculative.** Each vignette below was lightly generalized
> from something a real BayLeaf user has actually done. Names, courses, and
> specifics have been blurred where appropriate, but the workflows, prompts,
> and integrations are the ones people are using right now.

> **Choosing a door:** Reach for [BayLeaf Chat](https://chat.bayleaf.dev) for a
> quick, mobile-friendly browser session (with optional toolkits like web search,
> code sandbox, or Google Workspace). Reach for
> [BayLeaf Sandboxes](https://sandbox.bayleaf.dev) when you want a hosted browser
> workspace (OpenCode Web, VS Code, JupyterLab, terminal) without installing
> anything or exposing files on your own computer. Reach for the
> [BayLeaf API](https://api.bayleaf.dev) through a desktop agent app like
> [OpenChamber](https://openchamber.dev/) when you want the agent working on files
> on your own computer and zero copies of the conversation stored on a BayLeaf
> server.

## Faculty

### Research: chasing down a half-heard funding opportunity

A colleague made passing verbal reference to a potentially relevant funding
opportunity, and you want to follow up without disrupting the flow of the
conversation, or losing the lead by tomorrow morning.

**With BayLeaf:** open BayLeaf Chat on your phone (you can install it as a
Progressive Web App so it lives on your home screen like a native app). Start a
new chat with the Basic model, enable the **Web Context** integration, and type
something like:

> I'm *{your name}*, faculty at UCSC. Help me track down the funding
> opportunity with a name like *{vague phrase}* and sketch how the work of my
> lab might fit it.

Send the message and put your phone away. By the time you return, the agent
will likely have used multiple web searches in a row to figure out who you are
and chase down the funder's details. The conversation syncs across devices, so
you can continue from your laptop later.

> **Tip:** If you often have research-flavored chats, put a line like
> `User is {academic webpage URL}` in your Chat system prompt so all future
> conversations are grounded in your academic identity without you having to
> reintroduce yourself each time.

### Teaching: rescuing a misconfigured Canvas group assignment

Yesterday you posted a group assignment on Canvas. Today, reviewing
submissions, you notice you forgot to mark it as a group assignment: now you
have a disorganized pile of individual submissions. Students figured it out
anyway (one person from each team submitted), but you still owe everyone group
credit and need to identify the missing teams. Clicking through Canvas at scale
is error-prone; pushing it back onto students invites confusion because most
assumed a teammate had it covered.

**With BayLeaf:** start a chat with the Basic model and enable the **Code
Sandbox** integration. If you've previously set up the
[`canvaslms`](https://github.com/dbosk/canvaslms) CLI in your sandbox, the
agent can act quickly: create a new correctly-configured group assignment,
append `[deprecated]` to the old one, and copy submissions and comments across,
attaching each one to the right team. In the same conversation you can then ask
*"so, which teams still haven't submitted?"* or *"draft a Canvas announcement
explaining the deprecation shuffle we just did."*

> **Caveat:** UCSC ITS reviewed BayLeaf and cleared it to handle data up to
> [Protection Level 3 (P3)](https://its.ucsc.edu/get-support/it-guides/data-and-it-resource-classification/data-protection-levels/),
> including student records at that level, but that is a security determination
> rather than blanket permission for every use. You are responsible for ensuring
> your workflow complies with FERPA and campus policy. Remember also that BayLeaf
> Chat and your sandbox store data accessible to the sole operator; read the
> [privacy notice](PRIVACY.md) before connecting student records.

## Students

### Cross-checking a draft against a rubric without uploading the draft

You're writing a class assignment in Microsoft Word and want to cross-check
your current draft against the rubric on Canvas. Your draft includes a personal
story you're comfortable sharing with course staff but *not* with the BayLeaf
administrator. Pasting the whole thing into a new Chat conversation would store
a copy in BayLeaf's database. Is giving up that privacy the price of
getting early feedback?

**With BayLeaf:** use the API instead of Chat. Pick a desktop agent app like
[OpenChamber](https://openchamber.dev/) or
[Goose](https://block.github.io/goose/) (they were built for programmers, but
work just as well on a folder of drafts and rubrics; a CLI tool like
[OpenCode](https://opencode.ai) or [Pi](https://pi.dev/) works too if you're
comfortable in a terminal). In OpenChamber, connect BayLeaf with the
[BayLeaf extension](https://api.bayleaf.dev/openchamber): one install button and
a browser sign-in, no terminal. OpenCode in a terminal uses
[one OpenCode command](https://api.bayleaf.dev/llms.txt) instead, and other
harnesses use the API as an
[OpenAI-compatible provider](https://api.bayleaf.dev/llms.txt). After
connecting, point the default agent at
<https://api.bayleaf.dev/docs/SKILL.md> for the rest of the setup. From then
on, your agent reads the relevant files directly from your laptop, sends only
what it needs to BayLeaf for inference, and keeps the only record of the
conversation on your own machine. The personal story stays local.

> **Tip:** This same pattern (local files, local transcript, BayLeaf only for
> inference) is the right default any time you're working with anything you
> wouldn't paste into a public chat: draft research, unpublished writing,
> anything covered by a confidentiality expectation.

## Staff

### Turning scattered email threads into a clean workflow doc

You're assembling workflow documentation for teammates in a Google Doc, but the
only existing record of how the workflow has been done in the past lives in
disorganized email threads and your own head. How do you gather that loose
context and assemble it into something shareable?

**With BayLeaf:** use either the **Google Workspace** integration in BayLeaf
Chat, or the [`gws`](https://github.com/googleworkspace/cli) CLI in a local
agent powered by the BayLeaf API. Either way, the agent can search your email,
follow links to other shared docs, and run a structured interview to grill you
for missing details before writing a compact summary into either your working
document or a private staging doc you review before publishing.

> **Tip:** Ask the agent to produce the interview questions *first*, before
> doing any writing. You'll catch missing context and wrong assumptions
> earlier, and you'll end up with a better document for less total effort.

## Contributing a use case

If you've used BayLeaf to do something concretely useful (and especially if it
was something the obvious tools made painful), consider contributing your own
write-up. Open a [GitHub issue](https://github.com/bayleaf-ucsc/bayleaf/issues/new)
with the situation, the approach you took, and any caveats worth flagging, and
we'll work it into this page.
