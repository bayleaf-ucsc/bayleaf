# Getting Started Guide

This guide is intended for members of the campus community who are new to BayLeaf. You might be a Generative AI critic, a seasoned Claude user, a refugee from Gemini, a custom claw operator, or a curious Muse/Dots user. Regardless of your background, this guide will help you get started with BayLeaf Chat and the BayLeaf API.

BayLeaf is free to use for anyone with a UCSC identity. It covers almost every use case of mainstream chat and agent services while offering levels of control over the experience and user privacy that are not available from any other consumer or institution-facing platform.

By learning to use BayLeaf, you are actively participating in politically engaged resistance to hype-driven corporate influence over the use of Generative AI in higher education.

## Browser-based Chat

This section of the guide helps people who might otherwise be reaching for the browser-based chat features of [ChatGPT.com](https://chat.openai.com) or [Claude.ai](https://claude.ai). We'll get to helping you log in and use BayLeaf Chat in a moment, but there are some aspects of browser-based chat services you should understand first to use them responsibly.

### Privacy and Capability

Web-based chat services offer you consistent access to your conversations across any of your devices with browsers (e.g. laptops and smartphones). In exchange for this convenience come two important limitations:

- Privacy: Whoever runs the web-based chat service needs to be able to access your chat data. On BayLeaf Chat, only a single system operator is capable of leveraging this access, whereas entire teams are capable of doing this on other services. You can often use your profile settings in these services to opt out of having your data used for future model training. For BayLeaf Chat specifically, your data is not stored, even temporarily, by our inference providers, and there is no need for a manual opt-out step.

- Capability: Browser-based chat interfaces usually can't access files on your computer, so conversations often remain speculative and ungrounded until you copy-paste or drag in files that might be relevant to the conversation.

BayLeaf Chat offers the Web Context and Code Sandbox toolkits in the composer. Web Context can send search terms to Tavily. Code Sandbox lets an agent run programs that can send data to other sites. A toolkit selection applies to the current chat and can stay enabled on later messages. Enable it when needed and turn it off in the composer when you're done.


### Logging In

In your browser, visit <https://chat.bayleaf.dev/>. If this is your first time visiting, you'll see a message like:

> Sign in to BayLeaf (Open WebUI)\
> 🔑 Continue with UCSC

Chat works on or off campus. Sign in with an identity that supplies a `ucsc.edu`
email; Chat refuses sign-in if the asserted email has a different domain. Without a UCSC account,
you can still use [Pouch](https://pouch.bayleaf.dev/) for files and local models.

[Open WebUI](https://github.com/open-webui/open-webui) is the open-source software we run to operate our chat services. It doesn't provide inference services on its own. It's just, as the name suggests, a web-based user interface for accessing inference services that the BayLeaf platform obtains from other providers.

When you click Continue, you'll be taken to a logon page for [CILogon](https://www.cilogon.org/). CILogon is a federated user authentication system that supports more than 5,000 identity providers, including many higher education institutions. We've customized the logon page to make it easy for you to use "University of California, Santa Cruz" as your identity provider. When you click Log On on the provider selection page, you'll be redirected through our campus-specific authentication system (Duo). Your password never goes to BayLeaf systems. Instead, BayLeaf only learns what the consent screen shows. Here's what it looks like for me:

> `displayName`: Adam M Smith\
> `eduPersonPrincipalName`: amsmith@ucsc.edu\
> `eduPersonScopedAffiliation`: Faculty@ucsc.edu, Employee@ucsc.edu, Member@ucsc.edu\
> `givenName`: Adam\
> `mail`: amsmith@ucsc.edu\
> `nullAffiliation`: Faculty, Employee, Member\
> `surname`: Smith

That's it. BayLeaf trusts CILogon's assertion that I have a specific name, campus email address, and a few specific affiliations. Everyone at UCSC is a "Member," but "Faculty" and "Employee" tags depend on your employment status. There's a "Student" tag as well, but I don't personally have that one. If you want a conversational agent on BayLeaf Chat to know more about you than what's given here, you'll need to provide that information.

### Basic Chat

Once you are logged into the BayLeaf Chat site, you'll see a page that looks and works a lot like you might expect from ChatGPT. There's a sidebar on the left you can use to organize your previous chats, and you can compose a message to start a new conversation in the main panel.

![BayLeaf Chat with past conversations in the left sidebar, an active conversation in the main panel, and the message box at the bottom.](docs-assets/owui-conversation.png)

*A conversation in BayLeaf Chat. This example uses Brace, a course-specific agent, but the sidebar and message box work the same way with Basic.*

By default, you'll be talking to the Basic agent. There are other agents, but they are usually available to people added to specific user groups. Don't worry about those for now.

Try asking Basic, "What's BayLeaf?" Your browser may ask whether you want to allow BayLeaf Chat to access your location. You can accept or reject this as you see fit. Basic doesn't use your location for anything, but the interface proactively asks for this in case you later want to customize your setup to, for example, treat you differently when you are specifically on campus or traveling abroad.

The answer to "What's BayLeaf?" probably doesn't look like the one you'd get from ChatGPT: It seems to know what BayLeaf is without even having to do a web search. Every conversation with Basic starts from what's called a system prompt, a block of text (written by me, not you) that sets the context for the conversation to come, sometimes customizing the chat character's personality or grounding key situational facts. This mechanism gives Basic some information about the BayLeaf Chat project itself, and it includes some affiliation-specific notes as well (e.g. special advice for users in the Faculty or Student roles).

Now try asking a much more specific question like "What programming language is BayLeaf written in?" The model likely won't answer right away. You might see a thinking (also called reasoning) block you can expand to see an internal note from the agent like: "I don't know; could check repo but web-search skill available this turn? Skills are listed as available – I can load web-search skill." After that thought, it might visibly reply, "My self-knowledge doesn't include that, but I could [...]" Then you might see it use the `view_skill` tool to look up a skill called `web-search`. The result of that operation is another (hidden by default) block of text (also written by me) explaining to the agent what our Web Context toolkit is and how and when to guide the user to enable it. At this stage, you might even see another thinking block: "The skill says it requires enabling in the UI; I don't have an actual search tool callable here. So I can't check. Be honest." Finally, it'll compose the main message replying to you, explaining that while it can't look up the information directly, it could if you followed the on-screen instructions to enable a specific toolkit. It might close: "If you flip on Web Context, I'll pull the GitHub repo and give you a language breakdown from the actual source."

If you are done with this conversation, you can start a new one or close the window. The sidebar’s Delete option removes the conversation from the live database. DigitalOcean recovery copies can retain the deleted rows for seven more days. Unreferenced attachments remain until the next eligible daily sweep after they are 24 hours old. See [Chat retention](chat/RETENTION.md).

### Toolkits

#### Web Context

Continuing our "What programming language is BayLeaf written in?" vignette from above, let's enable the recommended toolkit. In the little diamond menu (labeled Integrations) in the message box, select Tools, then Web Context, then use the slider to enable the toolkit. Toolkits grant agents access to collections of tools they can call to reach beyond the current conversation's context. We saw one built-in tool above: `view_skill`.

You can think of our skill system as a kind of internal wiki maintained by me, filled with advice for how the agent should handle special situations. There's no privacy risk in consulting this wiki, and reading its pages can't have any destructive side effects by itself, so the `view_skill` tool is available to Basic by default.

Once you've enabled Web Context, reply to Basic, "I've enabled it now" (or even just informally say, "Try now"). You'll likely see some thinking blocks and calls to the `search` and `extract` tools as the agent looks up more information about itself using a web search engine and pulls source code directly from GitHub. After a bit of poking around, it might report, "It's a polyglot repo – TypeScript for the API layer, Python around the Open WebUI chat service." But you shouldn't trust this answer simply because the agent looked up the sources. If you click to expand those `search` and `extract` tool calls, you can see which terms it used for its search, which URLs it visited when extracting content from public web pages, and which specific chunks of content it extracted. If you don't want to dig around yourself, you might instead just reply, "Link to specific sources for me," and the agent will (likely) reply with an organized list of the relevant sources.

The Open WebUI software BayLeaf Chat uses offers an "Attach Webpage" feature you can use to share one specific web page with the active agent. This feature is much more limited than the Web Context toolkit, as it only shares one specific page without allowing the agent to reach out to the web and chase links to gather context beyond the initial URL you provide. As is often the case with these agents, you give up a little bit of privacy and control to give your agent more capability.

#### Code Sandbox

Sometimes you want your agent to do more than just chat and read web pages with you. Maybe you want it to download and visualize a public dataset, propose and show you a new design for your personal homepage, or even build and run a custom app to help you in some other way not anticipated by the designers of Open WebUI. For many of those situations, you might reach for the Code Sandbox toolkit.

Code Sandbox uses the [Lathe](https://lathe.tools/) coding agent harness to operate a private [Daytona sandbox](https://www.daytona.io/) on your behalf, letting your agent create and edit files, run programs, and host network services. Again balancing privacy and capability, Code Sandbox lets you do *most* of what you might do in a desktop app like ChatGPT or Claude (formerly Codex and Claude Cowork) while making sure that the agent only works with the files in an isolated sandbox, not your personal computer. If you were curious about *Agentic AI*, this is it. It's mostly just chatbots using computers, and you can do a lot of stuff with computers.

It's okay if you don't know what you'd personally do with the Code Sandbox toolkit. The Basic agent has enough information about BayLeaf and the Code Sandbox toolkit to recommend enabling this feature when it might be specifically relevant at some point in a conversation.

A few things to know about this rather open-ended sandbox feature:

- Files created in your sandbox persist across chats. This can be useful, but the convenience might tempt you to store things in the sandbox that would be better stored on your own physical device.
- New sandboxes reserve 1 vCPU (bursting to 2), with 2 GiB RAM and a 10 GiB disk cap. Imported sandboxes keep their previous allocations.
- A sandbox pauses after about one idle hour or 24 hours of continuous running. Pausing freezes programs and keeps their state. Stopping explicitly ends programs and keeps files.
- Links to managed apps such as VS Code are private to your signed-in account. Chat and the API can also create public preview links: anyone holding one can open the exposed app. Keep terminals and editors private.

You can delete a sandbox from the BayLeaf API dashboard. Deletion permanently removes its files and histories. BayLeaf also deletes eligible paused or stopped workspaces after a longer period of inactivity. See the [retention policy](api/RETENTION.md) for the current settings. To provision a replacement, start an app that provisions workspaces at [BayLeaf Sandboxes](https://sandbox.bayleaf.dev/) or use the sandbox API. Chat's Lathe tool can resume an existing workspace.

Like your other conversation data, the contents of your sandbox are accessible by the service operator (me). I'd probably sooner destroy your sandbox than look inside it, but do keep operator access in mind. If you want to have conversations and files that aren't visible to the operator, we have something for you, but you'll have to leave the browser to get it: desktop apps.

#### Google Workspace

Because UC Santa Cruz uses Google Workspace for email and other services, BayLeaf Chat offers an experimental integration toolkit. Once you turn on the Google Workspace toolkit, your agent will gain consent-gated access to Gmail, Calendar, Drive, Spreadsheets, and other Google Workspace services. You'll get a new permission prompt each time the agent wants to escalate access to another service capability. Our positive-consent features might feel tedious, but that's how we're trying to let you navigate the privacy–capability landscape yourself on a per-conversation basis. At the time of writing, our Google Workspace toolkit is configured for read-only access.

Before you try to use this feature for any serious work, you should familiarize yourself with Simon Willison's [lethal trifecta for AI agents](https://simonw.substack.com/p/the-lethal-trifecta-for-ai-agents) (because you'll be right in the middle of it).

### Other Toolkits

Depending on your affiliation and group membership, there might be other toolkits available to you. Enabling a toolkit is generally a non-destructive operation. So, if you are curious about a toolkit, enable it and ask the agent what it is now capable of doing with that toolkit.

On a technical level, [toolkits are Python classes](https://docs.openwebui.com/features/extensibility/plugin/tools/development) exposing methods that the agent can call as tools. Toolkits can expose administrative settings, called valves, that let the installer configure the toolkit's behavior. For example, the Web Context toolkit has an admin valve for controlling the API key we use to access the Tavily search engine on your behalf. Toolkits can also expose user-facing settings, called user valves. Some user valves in the Code Sandbox allow advanced users to specify values for environment variables used when the agent runs programs in the sandbox. In the past, we've deployed course-specific toolkits that could read assignment details from Canvas, allowing instructors and TAs alike to customize the course-specific agent's behavior directly from Canvas without logging into BayLeaf Chat to make changes.

### Customization

If you find yourself repeatedly sharing information with the agent in each new conversation, you might want to put that in your personal System Prompt. In the bottom-left corner of the Open WebUI display, you'll find a menu with your name on it. Use that menu to access Settings, and within Settings find the General panel. On that panel, there is a block of text labeled System Prompt. On other browser-based chat services, this feature might be called (Custom) Instructions.

Like the system prompt I wrote for Basic, your System Prompt is automatically stamped onto the front of each new conversation you start on BayLeaf Chat.

You might use this to list your precise job title, the course you are teaching this quarter, the things you want to learn about, your preference for humor versus serious tone, etc. You might also indicate your *idioma preferida*. (Most agents will somewhat mirror the language you use in your messages, but most have a bias towards English. The fact that I've written the system prompts and tool descriptions and other platform context in English reinforces this bias.)

Most users can leave their System Prompt blank. Only add things here if you find yourself annoyed by how often you need to correct the agent's default behavior. If you are feeling tempted to heavily customize BayLeaf Chat, it might be time for you to graduate to using a desktop app where you have much more control over your agents' environment.

BayLeaf Chat doesn't operate an automatic memory management system (although Open WebUI supports memory features). So, if you want information to carry over between conversations, it is your job to explicitly copy it between them, convince your agent to write that information to your sandbox, or paste it into your System Prompt. BayLeaf Chat is set up this way so you can get hands-on experience with a bit of context engineering without relying on magical-feeling learning mechanisms (which are probably just doing the equivalent of editing your System Prompt behind your back).

That's it! You are fully onboarded to BayLeaf Chat. There's a lot more you can learn if you want to make custom agents and offer them to your students or teammates, but I'll save that for a future guide.

## Desktop Apps

This section of the guide helps people who might otherwise be reaching for the ChatGPT or Claude desktop apps (formerly Codex and Claude Cowork). Desktop apps make it easier for conversational agents to work with the files on your computer and control other apps on your behalf. Usually, a conversation in a desktop app can only touch data in the specific project folder you've selected to anchor it, and the app will use graphical permission prompts to get your consent when reaching beyond that project folder.

With BayLeaf Chat, you often had to give up some privacy to get more capability. With a desktop app, at least in how we use these apps with a zero-data-retention (ZDR) inference provider such as BayLeaf, you get a big step up in privacy and capability at the same time. On privacy, there's no way the BayLeaf operator (me) can get at your stored conversation data because it is stored only on your computer. On capability, it is like having a stronger version of Web Context (you might allow your agent to control your browser) and Code Sandbox (you might allow it to control *your* computer and use your other installed software on your behalf). It's all excitingly dangerous, if you opt into it, but you are ultimately in control of what happens on your computer.

### Installing OpenChamber

[OpenChamber](https://openchamber.dev/) is a free and open-source desktop app that describes itself as an *agentic development environment*. This phrase doesn't mean much to anyone who isn't specifically coming from a command-line coding agent harness (like the [OpenCode](https://opencode.ai/) harness that OpenChamber wraps). For most BayLeaf users, it's just the desktop user interface for agents that have their smarts provided by the BayLeaf API and their context and environment provided by your personal computer.

The [download page for OpenChamber](https://openchamber.dev/download/) offers installers for Windows, macOS, and Linux, split by processor architecture. This guide can't cover every combination, so I'll assume you can figure out how to install the desktop app and launch it for the first time. You need OpenChamber 2.8.2 or later. (OpenChamber's VS Code extension and phone app can't load extensions, so this guide doesn't apply to them.)

When you launch OpenChamber, you'll be greeted with a user interface that looks a lot like the one from BayLeaf Chat. You've got a big chat window in the middle with a sidebar of your past conversations on the left.

**On a Mac,** a few seconds after OpenChamber's first launch, macOS may ask whether to install Apple's "command line developer tools" for the `git` command. OpenChamber asks for Git so it can work with project folders that are Git repositories. BayLeaf doesn't need it, so **Cancel** (or **Not Now**, if that's what it offers) is fine. Choose **Install** only if you want Git anyway (it's a large download); see [Project Folders as Git Repositories](#project-folders-as-git-repositories).

![macOS asking: The "git" command requires the command line developer tools. Would you like to install the tools now? with Cancel and Install buttons.](docs-assets/openchamber-extension/00-developer-tools-prompt.jpg)

**Important:** Even though it might be tempting to start a new conversation right away, hold off on that. The oh-so-convenient initial state of OpenChamber sets you up with free access to a data-harvesting inference service, OpenCode Zen, whose free models keep your prompts to train or improve those models. (At the time of writing, their default model is ominously named *Big Pickle*.) We'll have you hooked up with an excellent privacy setup in two steps: add the BayLeaf extension, then sign in.

![OpenChamber's initial message box with the Big Pickle model crossed out to indicate that it should not be used.](docs-assets/openchamber-default-model.png)

### Adding the BayLeaf Extension

OpenChamber extensions add features to the app. The [BayLeaf extension](https://github.com/bayleaf-ucsc/openchamber-bayleaf) adds BayLeaf as a provider you can sign in to without a terminal, hides OpenCode Zen, and adds a BayLeaf panel and usage display. I wrote it, and its source is public. Its README lists exactly what it runs on your computer and every request it sends.

There are two ways to add it. Both end at the same approval dialog. If you'd like to watch first, the [Add BayLeaf to OpenChamber](https://api.bayleaf.dev/openchamber) page has a 34-second captioned video of these steps on a Mac.

**The button (easiest).** On the computer where OpenChamber is installed, open <https://api.bayleaf.dev/openchamber> in your browser and click **Add BayLeaf to OpenChamber**. (That page exists because GitHub, which displays this guide, removes links that open apps.)

1. Your browser asks whether the website may open OpenChamber. Click **Allow** or **Open**, depending on your browser.

   ![Safari asking "Do you want to allow this website to open OpenChamber?" with Always Allow, Cancel and Allow buttons, in front of the Add BayLeaf to OpenChamber page.](docs-assets/openchamber-extension/00-open-openchamber-prompt.jpg)

2. OpenChamber opens **Settings → Extensions** with an **Add extension** dialog, BayLeaf's address already filled in. If your browser stays in front, switch to OpenChamber yourself.
3. Leave everything else as it is. The fingerprint button beside the address picks a Git identity, which doesn't matter here. Leave **Projects** empty, so the extension shows up in every project. Click **Add**.

   ![OpenChamber's Add extension dialog with the BayLeaf release ZIP address filled in, ending in releases/latest/download/openchamber-bayleaf.zip, the Git identity button beside it, Projects left empty ("Shows in every project"), and the Add button.](docs-assets/openchamber-extension/01-add-extension.jpg)

**Or paste the address.** If the button does nothing (your browser won't open apps, or you use OpenChamber's web version), do it by hand:

1. Open OpenChamber's **Settings** (the gear in the bottom-left corner) and choose **Extensions**.
2. Click **Add extension**.
3. Paste this address into the box:

   ```text
   https://github.com/bayleaf-ucsc/openchamber-bayleaf/releases/latest/download/openchamber-bayleaf.zip
   ```

4. Leave everything else as it is and click **Add**.

Use exactly that address: it's the extension's latest release, packaged as a ZIP file, and it needs nothing else on your computer. The extension's GitHub page address looks like it should work too, but installing from it needs Git, which most Windows computers and fresh Macs don't have. Without Git, OpenChamber just says "Could not clone that repository." (Git does buy you one thing; see [Updating the Extension](#updating-the-extension).)

OpenChamber then asks you to approve what the extension may do. Read it before you click **Allow and enable**. Each line corresponds to one feature:

- **Send messages in your sessions** is for the **Run doctor** button in the BayLeaf panel. It sends one message to the agent in the chat you have open, which costs a little of your allowance like any message.
- **Run a local service** is for the usage display. OpenChamber hands this small program the BayLeaf key it stores for the extension, and nothing else, so it can ask BayLeaf how much of today's allowance you've used.
- **Add a plugin to OpenCode** is the main part: the BayLeaf sign-in, the BayLeaf models, hiding Zen, BayLeaf's agent skills, and the setup checker.

The plugin and the service run with your full user account's access, as the dialog says. That's true of any OpenChamber extension, which is why the dialog asks you to trust the author. You are trusting me here, and the code is public so that you don't have to do so blindly.

![The "Allow BayLeaf?" dialog for BayLeaf v0.2.4, listing three permissions (send messages in your sessions, run a local service that receives the bayleaf-remote credentials, add a plugin to OpenCode) with Remove and Allow and enable buttons.](docs-assets/openchamber-extension/02-allow-bayleaf.jpg)

Once you allow it, OpenChamber shows BayLeaf as **Enabled** under Extensions, with the version it installed. OpenCode Zen disappears right away, so until you sign in, the message box has no model to offer (it says *Select model*). That's expected. You don't need to restart.

![The Extensions page with an Add extension card and a BayLeaf card marked Enabled, "ZIP · v0.2.4".](docs-assets/openchamber-extension/02b-extension-enabled.jpg)

### Signing In to BayLeaf

1. In **Settings**, choose **Providers**, then **Connect provider**. (Outside Settings, the model menu in the message box has an **Add new provider** entry that leads to the same place.)
2. BayLeaf isn't one of the **Popular** cards. Type `BayLeaf` in **Search providers** and choose it. If the search says *No providers found* right after you allowed the extension, close Settings and open it again; the list doesn't always notice the new provider at first.

   ![Connect provider with "BayLeaf" typed into the search box and a single BayLeaf result with the BayLeaf logo.](docs-assets/openchamber-extension/03-connect-provider-search.jpg)

3. Under **Sign in with UCSC**, click **Connect**.

   ![The BayLeaf provider page with one sign-in method, "Sign in with UCSC: Sign in through your browser," marked Not connected, and a Connect button.](docs-assets/openchamber-extension/04-sign-in-with-ucsc.jpg)

4. OpenChamber shows a request code and a link, and waits. Your browser usually opens the link by itself; if it doesn't, click **Open** (or **Copy** the link and paste it into your browser yourself).

   **Keep Settings open on this page until the sign-in finishes.** Closing Settings, or clicking outside it, cancels the sign-in, and approving that code in the browser afterwards does nothing (the browser still says Approved). If that happens, click **Connect** again and approve the new code.

   ![OpenChamber waiting for authorization, showing request code Z4ZB-C84D with a Copy code button, the approval link with Open and Copy buttons, and the note "Finish signing in in your browser. Keep this page open."](docs-assets/openchamber-extension/05-request-code.jpg)

5. In your browser, you'll sign in through CILogon and UCSC, just as for BayLeaf Chat, unless you're already signed in. Then you'll land on a page titled **Approve a sign-in request?**
6. **Check that the request code on this page matches the one OpenChamber shows.** This check is the whole point of the code: someone who sends you a link of their own could get your key if you approve their request. If the codes don't match, or you didn't start this, click **Deny**.
7. If they match, click **Approve**.

   ![BayLeaf's approval page showing the same request code, Z4ZB-C84D, and the signed-in UCSC email, a box of network details (redacted here), an explanation that approval sends your personal BayLeaf API key to the app, a warning not to approve a code someone sent you, and Approve and Deny buttons.](docs-assets/openchamber-extension/06-approval-page.jpg)

   The page also shows which network the request came from and which network you're on. In the usual case, both are the network you're sitting on.

8. The browser says OpenChamber has been authorized. You can close that tab.

   ![The "Approved" page: "OpenChamber has been authorized. You can safely close this tab," with a link to the API dashboard for revoking the key if you didn't start the sign-in.](docs-assets/openchamber-extension/07-approved.jpg)

Back in OpenChamber, the sign-in finishes on its own within a few seconds. Approval hands OpenChamber your BayLeaf API key, the same key shown on your [API dashboard](https://api.bayleaf.dev/dashboard). If you didn't have one yet, BayLeaf creates it. OpenCode stores the key with its other provider logins. If you wait more than ten minutes, the request expires, so just start over.

Close Settings. The message box now shows a BayLeaf model, BayLeaf's current recommendation for new chats, with the BayLeaf leaf beside its name. You don't need to restart. The model list holds the models BayLeaf curates for desktop agents, all verifiably open-weight models served through zero-data-retention providers. If you set a `model` in your own OpenCode configuration, yours wins.

![OpenChamber's message box with a BayLeaf model, marked with the BayLeaf logo, selected.](docs-assets/openchamber-extension/08-composer-bayleaf-model.jpg)

To see what you're connected to, go back to **Settings → Providers → BayLeaf**. The page shows the provider's identifier (`bayleaf-remote`), your sign-in marked **In use**, and the available models. When I change BayLeaf's curated list, the extension picks up the change within about ten minutes, or at once when you sign in again or restart OpenChamber.

![The BayLeaf provider page after sign-in: the provider ID bayleaf-remote, "Sign in with UCSC" marked In use with a signed-in BayLeaf account and its menu button, and the list of available BayLeaf models.](docs-assets/openchamber-extension/09-bayleaf-connected.jpg)

**Optional last step:** OpenChamber has a second, separate kind of inference provider that the BayLeaf sign-in does not touch. Its *classification providers* are small decision models it asks quick questions about your work, powering features like Auto model selection and a permission safety net. To do that, OpenChamber says they can receive your latest message, excerpts of the recent conversation, and the details of actions the agent asks permission for. None of the built-in choices go through BayLeaf. To keep everything on BayLeaf's privacy setup, open Settings, go to **Providers → Classification providers**, and make sure **Off** is selected. Off is the default for a fresh install, but it's worth checking, especially if you ever accepted a free promotion. With it off, OpenChamber simply hides the features that need it.

That's the whole setup. You'll likely never need to repeat it.

### The BayLeaf Panel, the Doctor, and Your Usage

The extension puts a leaf icon on OpenChamber's right-hand rail. It opens the **BayLeaf panel**, which has links to your API dashboard, BayLeaf's service status, this guide, and where to get help.

The panel's **Run doctor** button asks the agent in the chat you have open to check your BayLeaf setup. (Open or start a chat first; the button doesn't start one for you.) You can also just ask the agent "Is my BayLeaf setup OK?" The agent calls the BayLeaf doctor tool, and the chat shows a card with one line per check: whether the extension is up to date, whether you're signed in and BayLeaf accepts your key, how many BayLeaf models are available, which model new chats start on, whether Zen is hidden, whether BayLeaf's skills are installed once, whether you're on the campus network, and how much of today's allowance you've used. Each line that isn't OK says what to do about it.

The doctor changes no settings and uses none of your allowance on its own, though the chat message itself does, like any other message. Its card is a tool result, so it goes to the chat's model too. It includes your UCSC email and your usage, never your key.

![A chat in which the BayLeaf doctor's card lists nine checks, all OK (extension version, sign-in, account, models, default model, OpenCode Zen hidden, skills, network, usage), beside the BayLeaf panel with its Run doctor button and links to the API dashboard, service status, this guide, and help.](docs-assets/openchamber-extension/10-panel-and-doctor.jpg)

Your BayLeaf allowance also shows up in OpenChamber's own usage display. Look under **Settings → Usage → BayLeaf**, or in the **Usage** line of the Work Status panel next to a chat. It shows the day's Standard allowance in dollars and the Sealed allowance in requests, with when each resets. OpenChamber refreshes these figures every few minutes while it shows them.

![OpenChamber's BayLeaf usage page: Standard $0.0073 of $5.00 and Sealed 0 of 500 requests, each with its reset time, and a checked "Show in work status panel" option.](docs-assets/openchamber-extension/11-usage.jpg)

One effect on BayLeaf's side: anything done with your key (chatting, the doctor, the usage display, the model-list refresh) marks your BayLeaf account as active that day. BayLeaf keeps one last-active date per account, not a log of requests. So while OpenChamber runs signed in, your account counts as active even if you don't chat.

### Signing Out and Revoking Your Key

To disconnect OpenChamber from BayLeaf, open **Settings → Providers → BayLeaf**, open the menu (`…`) next to your signed-in account, and remove it.

That removes the key from OpenChamber's active sign-ins. (It isn't a secure erase: a copy can linger in OpenCode's database files on your computer for a while.) **It does not revoke the key**, because the same key may be working in your other apps. If you also signed in from a terminal (see [Terminal Coding Agents](#terminal-coding-agents)), that sign-in is separate: remove it with `opencode auth logout https://api.bayleaf.dev`. To revoke it everywhere, for example because you think it leaked, use the Revoke button on your [API dashboard](https://api.bayleaf.dev/dashboard). Then sign in again wherever you still want BayLeaf.

To turn the extension off or remove it, use **Settings → Extensions → BayLeaf**. Either one brings Zen back. **Sign out first** if you want OpenChamber to forget your key: removing the extension doesn't delete the saved key, and once the extension is gone, BayLeaf no longer appears under Providers, so there's nowhere to remove the key from. (Installing the extension again picks the saved key back up without a new sign-in.)

### Updating the Extension

OpenChamber doesn't offer updates for an extension installed from a ZIP file. The doctor tells you when a newer version is out (its first line). To update:

1. In **Settings → Extensions**, click **Add extension**, paste the same ZIP address as before, and click **Add**. (The button on the [Add BayLeaf to OpenChamber](https://api.bayleaf.dev/openchamber) page fills in the same address.)
2. OpenChamber says BayLeaf is already installed. Click **Reinstall**.
3. Click **Allow and enable** again.

Your sign-in is kept, and BayLeaf is back in Settings → Providers within seconds.

**Optional: install from Git for automatic update offers.** If your computer has Git, you can add the extension from its GitHub address instead, `https://github.com/bayleaf-ucsc/openchamber-bayleaf`. OpenChamber then checks for new versions itself and offers them in Settings → Extensions. On a Mac, Git comes with the Apple developer tools from the first-launch prompt above; on Windows, install [Git for Windows](https://git-scm.com/download/win) with its default options. Restart OpenChamber after installing Git. Switching an existing install between the ZIP and Git works like an update: add it from the other address, then **Reinstall** and **Allow and enable**.

### Terminal Coding Agents

If you also use OpenCode's own terminal interface (TUI), or another tool built on the `opencode` command, the extension doesn't reach it: the extension lives inside OpenChamber. Sign in there with the [OpenCode CLI](https://opencode.ai/docs/#cli) instead:

```sh
opencode auth login https://api.bayleaf.dev
```

It prints an approval link with a request code. The browser part is the same as above: match the code and approve.

The extension effectively does the same thing. Both give you the same `bayleaf-remote` provider, the same curated models, and the same API key. The differences are in the plumbing. The extension stores its own sign-in, separate from the terminal's, and refreshes the model list itself about every ten minutes. OpenChamber's usage display works only with the extension's sign-in. If you have both, OpenChamber's Connect provider lists BayLeaf twice (the extension's entry and `api.bayleaf.dev`). That's harmless, and the extension's key is the one used.

### Managing OpenChamber Projects

Unlike on BayLeaf Chat, where all of your conversations are dumped into a single chronological list in the sidebar by default, OpenChamber groups your chats by project. Projects aren't just for grouping related chats; they shape the agent's default access bounds while it works on your computer. Ultimately, projects are just folders somewhere on your computer, and having a conversation in a folder means the agent can read and write files in that folder.

When you add a project in OpenChamber, you are essentially bookmarking a specific folder on your computer as the home for a collection of conversations. If you remove the project from OpenChamber, your files remain safe on your computer (and even the conversation data is not lost from OpenChamber's local storage). Think of adding and removing projects as lightweight operations that mostly change which folders are convenient to access.

Usually, when an agent tries to access files outside of the project folder, OpenChamber will give you a graphical prompt in which you can allow access just once, allow it every time, or deny it for the specific files or folders. If you find yourself needing to approve many such requests, it is a sign that your current project doesn't actually contain the relevant context you hope it does or that you should be attaching your conversations to another project folder where the relevant files are readily available.

> BayLeaf Chat does have a *folders* feature that is similar to OpenChamber's *projects* feature, but it doesn't do anything to manage agent permissions. It merely groups conversations together in the sidebar and, optionally, lets you specify a system prompt addendum that all new conversations in that folder will inherit. If you find yourself reaching for this feature in BayLeaf Chat, it might be a sign that you would be better served with a desktop app instead.

### Managing Files in a Project

One way to work with the files in an OpenChamber project is to ask the agent to manipulate the files for you. However, you are probably experienced in manipulating those files yourself: this is your personal computer, after all. In the top right of the OpenChamber window, you'll see a drop-down menu with options to open the current project in several relevant apps, such as Finder/Explorer, VS Code, or an external terminal.

Even though OpenChamber has a built-in terminal and a file browser, you'll probably find your computer's pre-existing file management tools more familiar.

### Using the Integrated Browser

One of OpenCode's more powerful built-in features is an integrated web browser. You might think that, if I just recommended using your familiar file browser over the built-in one, maybe you should use your familiar web browser too. One important feature of OpenChamber's integrated browser is that you and the agent can control it together: it can click buttons, fill in forms, and navigate between pages, then pause to let you do something manually, such as provide login details. The integrated browser is also isolated from your everyday browser, helping you scope the agent's access to the web without immediately giving it access to everything your everyday browser has access to (like your saved passwords, cookies, and other personal data).

You will almost never open the integrated browser yourself. Instead, your agent may decide, partway through a task, that it wants your help using some web service that it can't access programmatically. If you can help the agent get past the roadblock (e.g. a login screen), it can continue with bulk data analysis or whatever task without further involvement from you. If you subsequently close the integrated browser window, you'll immediately retract the agent's access to that browser session.

### `AGENTS.md` files

When you start a conversation in a project folder, OpenChamber lets the agent know the folder's path (e.g. `/Users/adam/Desktop/bayleaf`), the current date, and some information about OpenCode/OpenChamber itself. It doesn't know what you are trying to do with that project until it starts looking around by reading files.

You can save your agent some exploration steps and set it up to be more useful in its replies by creating an `AGENTS.md` file in your project folder. The contents of this file get injected into each new conversation in that project automatically in a role similar to a system prompt. [This feature](https://agents.md/) is supported by most coding agent harnesses and agentic development environments, so any work you put into making a good `AGENTS.md` file for a project folder will carry over to other apps you might explore in the future. The only trick is getting the capitalization right: `AGENTS.md` (and placing it at the root of your project folder).

You don't need to create and maintain this file by yourself. If you (or your agent) repeatedly make some mistake in a project, it is usually enough to say, "Let's make a note in the `AGENTS.md` file so we don't make this mistake again." Depending on whether the mistake seems to be project-specific or general-purpose, the agent might ask whether you want the note to be saved in a global `AGENTS.md` file (somewhere in your home directory) or a project-specific one (in the current project folder). The global and project-specific `AGENTS.md` files stack: both influence fresh conversations (and generally don't go into effect until your *next* conversation in that project).

You don't need to be very strategic about what goes into an `AGENTS.md` file, or even have any such files at all. Let repeated annoyances or important learnings guide you. If your `AGENTS.md` file is ever feeling too long and messy, just tell your agent to "interview me to figure out how we should go about cleaning up the messy agents file" or the like.

If you dare, you might add a note to your global `AGENTS.md` file that tells the agent you'd like it to keep the agents file updated automatically based on your experiences together, particularly when it might avoid fumbling with tools or looking up authoritative sources of context.

Here's a paraphrased version of a line from my own global `AGENTS.md` file: "If the user doesn't seem to be following the work we are doing together, challenge them with a spicy multiple-choice question to check their reading comprehension."

### `SKILL.md` files

A healthy `AGENTS.md` file usually has about one page of critical context for your whole computer and/or a specific project. There's an emerging convention called [agent skills](https://agentskills.io/) where you simply organize additional text files into folders with a peculiar name: `SKILL.md`. A skill is just another block of text that works like a system prompt (or `AGENTS.md` file) but it is dynamically loaded only when it is likely to be relevant.

The key things that separate a skill from an `AGENTS.md` file (beyond the filename and the fact that skills live in a subfolder of your project folder, such as `.agents/skills/example/SKILL.md`) are the `name` and `description` fields in its front matter. The name is a short, unique identifier for the skill, and the description works like a trigger condition.

When you start a new conversation, the agent gets to learn about the name and short description of all available skills (both global and project-specific). If the agent thinks a skill might be relevant to the current conversation, it uses a tool to read the larger contents of the skill's `SKILL.md` file.

In my own BayLeaf project folder (remember, I'm the BayLeaf operator and developer), I have a skill with the following front matter:

```yaml
---
name: bayleaf-ops-router
description: Operations playbooks for the BayLeaf platform (Chat at chat.bayleaf.dev, API at api.bayleaf.dev). Use when the user mentions Dependabot or dependency bumps for the API, upgrading Open WebUI, changing the LLM behind Basic or Help, editing system prompts or tools in prod, accessibility evidence or VPAT recordings, privacy notice changes, bumping spin-off modules like Lathe, adding a new way to use BayLeaf, or running the prod-to-repo backup/reconcile procedure.
---
```

The rest of the file describes my operations playbook system, lists the filenames and purposes of the specific playbooks available, and specifies a process to be followed whenever new playbooks are created or old ones are updated.

Because only a fraction of my conversations in the BayLeaf folder pertain to operations, my agent usually doesn't bother to read the router skill, let alone read any of the specific other files it mentions.

Again, you don't need to be super thoughtful about what goes into a skill or how skills are organized. Keep accumulating reusable knowledge in your `AGENTS.md` files. When they get too messy, ask your agent, "Do you think we could clean up this project by moving some of the stuff from the `AGENTS.md` files into distinct skills?"

#### Set Up Your Agent to Help You Learn

General-purpose agents tend to optimize for completing work, not for helping you understand it. The 37-minute [*You can learn with AI* podcast episode](https://www.changetechnically.fyi/2396236/episodes/18692591-you-can-learn-with-ai), hosted by neuroscientist Ashley Juavinett and psychologist Cat Hicks, explains how metacognition, deliberate pauses, and classroom co-design can turn AI assistance into active learning.

The episode's companion [Learning Opportunities agent skill](https://github.com/DrCatHicks/learning-opportunities/tree/main/learning-opportunities/skills/learning-opportunities) puts those principles into practice through optional prediction, explanation, code-tracing, and teach-back exercises. Ask your agent to inspect that skill package and offer to install it in your user-level skills directory. It should explain where the files will go and ask before changing your persistent instructions. This is an optional extension, not a requirement for using BayLeaf.

### Project Folders as Git Repositories

Suppose you have a project folder set up nicely. Maybe it is one you are using for writing a research paper. Maybe your `AGENTS.md` file has a link to the publication venue's call for papers, and you have various agent skills for keeping your bibliographic database up to date, rerunning some analysis scripts, or fact-checking citations in your messy draft. Would you like to share this rich environment with a coauthor?

Even if you aren't a software engineer, you can get some benefits from using software engineers' tools. Ask your agent about publishing the project folder as a Git repository. It'll help you decide if that approach is relevant and how best to share the project with your colleague.

Take a brief look at the Git repository for the BayLeaf project itself: <https://github.com/bayleaf-ucsc/bayleaf>. It's got an `AGENTS.md` file with the spicy statement "BayLeaf is a convivial, sufficiency-capped degrowth artifact funded by a gift economy and animated, in places, by an innovation-accelerationist pulse it hasn't fully reconciled." It also has some agent skills, like the operations playbook one mentioned above, and another that maintains a political analysis of the landscape of Generative AI in higher education. Any new agent that you attach to the BayLeaf repository instantly understands BayLeaf as a political project, a constellation of live services, and a body of software code.

## Advanced Usage of the BayLeaf API

I created the BayLeaf API primarily to serve users of desktop agent harnesses like OpenCode and OpenChamber. However, there's more you can do with it. Following the emerging [`llms.txt`](https://llmstxt.org/) convention, we offer an agent-facing overview of the BayLeaf API at <https://api.bayleaf.dev/llms.txt>. It's plain English that you can read as well, but it probably has too much detail for most users. Stick with the current getting started guide for the highlights.

### Getting an API Key

Most features of the BayLeaf API require you to get an API key. Just log into the [API dashboard](https://api.bayleaf.dev/dashboard) and click the Create API Key button. The resulting key is hidden from view by default so you don't accidentally leak it to others while using screen sharing. If you do accidentally leak your API key, just press the big red Revoke button to invalidate it and generate a new one.

### BayLeaf API as an OpenAI-compatible Inference Provider

For manual inference-only setup in OpenChamber, go to **Settings → Providers → Connect provider → Custom provider**. Select **OpenAI Chat Completions** and set **Base URL** to `https://api.bayleaf.dev/v1`. You'll also need your API key and a valid model ID from **Available Models** on the API dashboard. This setup does not import the curated BayLeaf configuration or start browser approval. The standard BayLeaf API serves confirmed open-weight models.

For the models provided by our OpenRouter backend, we give you a daily spending limit ($5/day for most users, currently). Different models cost different amounts to process a given amount of text, so shop around, balancing cost and capability. As of September 2026, [DeepSWE](https://deepswe.datacurve.ai/) gives a reasonable cost-versus-capability landscape analysis. This benchmark is targeted at "long-horizon engineering tasks" rather than "everyday use." You might just skim to see what's cheap while hitting a score above 50%.

### Sealed Inference

If you are curious about next-generation privacy features (things you can't get from OpenAI or Anthropic), check out a blog post I have on the topic of "military-grade encryption" for LLM inference: <https://blog.bayleaf.dev/p/military-grade-encryption>. If you want to try it out, use `opencode auth login https://api.bayleaf.dev/sealed` or have your agent read our `llms.txt` and ask it to set it up for you.

### Alternate Harnesses and, uh, Surfaces, or Cockpits

I've mentioned that OpenChamber, the desktop app, wraps OpenCode, the command-line agent harness. Some candidate general terms for OpenChamber-like applications are "surface" and "cockpit": the software you look at and use with your mouse and keyboard while the harnessed agent works at the level of text and tool calls.

If you are a fan of command-line tools (unlikely), you might try using the [OpenCode](https://opencode.ai/) harness directly. OpenCode and OpenChamber share most settings, but the BayLeaf extension runs only inside OpenChamber, so sign in once from the terminal as described in [Terminal Coding Agents](#terminal-coding-agents).

You might further try the [Pi](https://pi.dev/) command-line harness. More likely, you might have your existing agents leverage Pi as the harness for [autoresearch](https://shopify.engineering/autoresearch)-style long-running tasks.

As of September 2026, the cloud of things that are sort of like agent harnesses is getting quite large and messy. Here's one attempt at an overview (from the OpenChamber team): <https://openchamber.dev/blog/ai-coding-agents/>. They are all, for the most part, interchangeable. Almost all of them (the ones that don't come from OpenAI, Anthropic, or Google) cleanly separate the software that runs on your computer from the organizations that train the LLMs that power the agent's reasoning.

Your `AGENTS.md` files and `SKILL.md` files are largely portable across harnesses, and most harnesses will be compatible with the BayLeaf API as an inference provider.

### Web Context and Code Sandbox, at the API Level

The BayLeaf API provides access to Tavily for search and Daytona for sandboxes. They also power the Web Context and Code Sandbox toolkits in BayLeaf Chat.

If you want the agent running on your computer to manipulate the sandbox used in BayLeaf Chat (so you can continue your project away from your laptop, perhaps from your phone's browser), you might direct your agent to upload files to the sandbox via the BayLeaf API.

### Canvas LMS and Google Workspace as Direct Integrations

BayLeaf Chat uses specific toolkits to connect to services used on campus, such
as Canvas LMS and Google Workspace. A local agent can instead use those
services' command-line clients directly. In that arrangement, the Google or
Canvas API traffic does not pass through BayLeaf: BayLeaf may supply model
inference and setup support, while the service credential stays on your
computer.

That distinction does not make every resulting workflow private by definition.
Your agent can still include selected email, document, or course context in a
model request. See [`DIRECT-INTEGRATIONS.md`](DIRECT-INTEGRATIONS.md) for the
credential flows, data boundaries, FERPA caveat, and rationale. The live
[`llms.txt`](https://api.bayleaf.dev/llms.txt) remains the agent-facing setup
surface with current commands.

If you develop another direct integration that would be useful across the
campus community, use the channels in [`SUPPORT.md`](SUPPORT.md) so its design
and onboarding can be documented for others.

## Cloud Agents

This section of the guide helps people who might otherwise be reaching for persistent cloud agent apps like Meta’s Muse or OpenAI’s Dots. These services give your agent a computer in the cloud so it can keep working while your laptop is put away in your backpack.

Compared to the desktop setup above, this is a step back in privacy: your conversations and working files now live on someone else’s computer. What you get in exchange is flexibility. You can check in from your phone, switch computers, or leave an agent working without keeping your own computer awake. We’re back to trading some privacy for capability.

You can get a similar experience by running OpenCode Web inside your BayLeaf sandbox. Visit [BayLeaf Sandboxes](https://sandbox.bayleaf.dev), sign in, and choose OpenCode Web’s Open button. Signing in starts waking an existing sandbox; opening an app is a separate action, and the first launch takes a few extra seconds while BayLeaf installs it. This is the same sandbox your agents access through the Code Sandbox toolkit in BayLeaf Chat, now with an interface you can use directly.

![OpenCode Web in a browser tab on a private BayLeaf link. Asked what it can find in the sandbox, the agent lists the projects in the workspace folder. The composer shows the BayLeaf provider with an open-weight DeepSeek model selected.](docs-assets/sandbox-opencode-web.png)

*OpenCode Web running in a BayLeaf sandbox. Asked what's in the sandbox, the agent surveys the projects in the workspace folder: files in the sandbox, not on your laptop.*

OpenCode Web is the browser interface built into OpenCode, the same harness OpenChamber wraps on your desktop. It is plainer than OpenChamber, and that’s deliberate. Your sandbox is meant to be a small, quick computer for trying things out, not a second desktop, and keeping its apps light means it wakes and launches faster. If you find yourself living in the sandbox, take that as a sign to install OpenChamber on your own computer (see above). Your project instructions and skills come with you, because both run OpenCode underneath. And if you need software in the sandbox that doesn’t have its own button on the Sandboxes page, ask the agent to install and launch it for you. It can hand you a private link to open it in your browser.

There are a few differences from Muse and Dots. There are no cute characters, and instead of one never-ending conversation, you get the project-rooted threads described earlier. The advice about `AGENTS.md` files and skills still applies: you and your agents can accumulate working instructions, save useful context, and pick things up in fresh conversations. This lets you assemble your own constellation of *claw-like* agents, borrowing the nickname from systems like OpenClaw that combine tools, persistent context, and ongoing responsibilities.

Private managed-app links last up to 24 hours. If a link expires or the sandbox pauses, return to BayLeaf Sandboxes to reopen it. Files, conversation history and processes survive a pause, but tasks cannot run and schedules cannot wake the sandbox while paused. An explicit stop ends programs. BayLeaf deletes eligible paused or stopped sandboxes after 30 days without Daytona-recorded activity. I can access the sandbox’s stored data; download important work before that deadline.

BayLeaf isn’t trying to clone every fashionable new product in the AI industry. I do want it to offer enough of the capabilities people actually use that leaving those commercial services feels realistic. If there’s something you like doing with one of them, [talk to me, Adam Smith](SUPPORT.md), about it. We might be able to support something similar by assembling interchangeable pieces of open-source software, and you might help us figure out what BayLeaf should offer next.
