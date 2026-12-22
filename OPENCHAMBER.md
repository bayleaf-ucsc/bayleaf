# Connecting OpenChamber to BayLeaf

This page walks you through connecting the [OpenChamber](https://openchamber.dev/) desktop app to BayLeaf, step by step, with a screenshot for nearly every click. It's the detailed companion to the [Desktop Apps](GETTING-STARTED.md#desktop-apps) part of the [Getting Started Guide](GETTING-STARTED.md), which stays short so you can keep the big picture in view.

There are two things to do, and you'll only do them once:

1. **Add the BayLeaf extension**, which makes OpenChamber aware of BayLeaf as an inference provider.
2. **Connect to BayLeaf**, by signing in with your UCSC account.

The steps are a little tedious, but they are mostly just simple clicks. Plan on about five minutes.

If you'd like to watch first, the [Add BayLeaf to OpenChamber](https://api.bayleaf.dev/openchamber) page has a two-minute captioned video of both steps on a Mac.

**Before you start:** you need OpenChamber 2.8.2 or later, installed from the [download page](https://openchamber.dev/download/). OpenChamber's VS Code extension and phone app can't load extensions, so this page doesn't apply to them. Until you finish, please don't start chatting with OpenChamber's built-in free model (*Big Pickle*, at the time of writing). The [guide](GETTING-STARTED.md#installing-openchamber) explains why.

## Step 1: Add the BayLeaf Extension

OpenChamber extensions add features to the app. The [BayLeaf extension](https://github.com/bayleaf-ucsc/openchamber-bayleaf) adds BayLeaf as a provider you can sign in to without a terminal, hides OpenCode Zen (the service behind Big Pickle), and adds a BayLeaf panel and usage display. I (Adam Smith, the BayLeaf operator) wrote it, and its source is public. Its README lists exactly what it runs on your computer and every request it sends.

### The button (easiest)

On the computer where OpenChamber is installed, open <https://api.bayleaf.dev/openchamber> in your browser and click **Add BayLeaf to OpenChamber**. (That page exists because GitHub, which displays this page, removes links that open apps.)

1. Your browser asks whether the website may open OpenChamber. Click **Allow** or **Open**, depending on your browser.

   ![Safari asking "Do you want to allow this website to open OpenChamber?" with Always Allow, Cancel and Allow buttons, in front of the Add BayLeaf to OpenChamber page.](docs-assets/openchamber-extension/00-open-openchamber-prompt.jpg)

2. OpenChamber opens **Settings → Extensions** with an **Add extension** dialog, BayLeaf's address already filled in. If your browser stays in front, switch to OpenChamber yourself.
3. Leave everything else as it is (leaving **Projects** empty means BayLeaf shows up in every project) and click **Add**.

   ![OpenChamber's Add extension dialog with the BayLeaf release ZIP address filled in, ending in releases/latest/download/openchamber-bayleaf.zip, Projects left empty ("Shows in every project"), and the Add button.](docs-assets/openchamber-extension/01-add-extension.jpg)

### Or paste the address

If the button does nothing (your browser won't open apps, or you use OpenChamber's web version), do it by hand:

1. Open OpenChamber's **Settings** (the gear in the bottom-left corner) and choose **Extensions**.
2. Click **Add extension**.
3. Paste this address into the box. Use exactly this one: it's the extension's latest release, and it needs nothing else on your computer.

   ```text
   https://github.com/bayleaf-ucsc/openchamber-bayleaf/releases/latest/download/openchamber-bayleaf.zip
   ```

4. Leave everything else as it is and click **Add**.

### Approve what the extension may do

Either way, OpenChamber then asks you to approve what the extension may do. Read it before you click **Allow and enable**. Each line corresponds to one feature:

- **Send messages in your sessions** is for the **Run doctor** button in the BayLeaf panel. It sends one message to the agent in the chat you have open, which costs a little of your allowance like any message.
- **Run a local service** is for the usage display. OpenChamber hands this small program the BayLeaf key it stores for the extension, and nothing else, so it can ask BayLeaf how much of your allowance you've used.
- **Add a plugin to OpenCode** is the main part: the BayLeaf sign-in, the BayLeaf models, hiding Zen, BayLeaf's agent skills, and the setup checker.

The plugin and the service run with your full user account's access, as the dialog says. That's true of any OpenChamber extension's plugin or service (the panel itself is kept in a sandbox), which is why the dialog asks you to trust the author. You are trusting me here, and the code is public so that you don't have to do so blindly.

![The "Allow BayLeaf?" dialog for BayLeaf v0.2.4, listing three permissions (send messages in your sessions, run a local service that receives the bayleaf-remote credentials, add a plugin to OpenCode) with Remove and Allow and enable buttons.](docs-assets/openchamber-extension/02-allow-bayleaf.jpg)

Once you allow it, OpenChamber shows BayLeaf as **Enabled** under Extensions, with the version it installed. OpenCode Zen disappears right away, so until you sign in, the message box has no model to offer (it says *Select model*). That's expected. You don't need to restart.

![The Extensions page with an Add extension card and a BayLeaf card marked Enabled, "ZIP · v0.2.4".](docs-assets/openchamber-extension/02b-extension-enabled.jpg)

## Step 2: Connect to BayLeaf

1. In **Settings**, choose **Providers**, then **Connect provider**. (Outside Settings, the model menu in the message box has an **Add new provider** entry that leads to the same place.)
2. BayLeaf isn't one of the **Popular** cards. Type `BayLeaf` in **Search providers** and choose it.

   ![Connect provider with "BayLeaf" typed into the search box and a single BayLeaf result with the BayLeaf logo.](docs-assets/openchamber-extension/03-connect-provider-search.jpg)

3. Under **Sign in with UCSC**, click **Connect**.

   ![The BayLeaf provider page with one sign-in method, "Sign in with UCSC: Sign in through your browser," marked Not connected, and a Connect button.](docs-assets/openchamber-extension/04-sign-in-with-ucsc.jpg)

4. OpenChamber shows a request code and a link, and waits. Your browser usually opens the link by itself; if it doesn't, click **Open** (or **Copy** the link and paste it into your browser yourself).

   **Keep Settings open on this page until the sign-in finishes.** Closing Settings, or clicking outside it, cancels the sign-in. If you approve that old code in the browser afterwards, the browser still says Approved, but OpenChamber doesn't save the sign-in. So if Settings closes, deny or ignore the old request, click **Connect** again, and approve the new code.

   ![OpenChamber waiting for authorization, showing request code Z4ZB-C84D with a Copy code button, the approval link with Open and Copy buttons, and the note "Finish signing in in your browser. Keep this page open."](docs-assets/openchamber-extension/05-request-code.jpg)

5. In your browser, you'll sign in through CILogon and UCSC, just as for BayLeaf Chat, unless you're already signed in. (CILogon may call BayLeaf by its old name, "BayLeaf AI Playground for UC Santa Cruz." That's still us.) Then you'll land on a page titled **Approve a sign-in request?**
6. **Check that the request code on this page matches the one OpenChamber shows.** This check is the whole point of the code: someone who sends you a link of their own could get your key if you approve their request. If the codes don't match, or you didn't start this, click **Deny**.
7. If they match, click **Approve**.

   ![BayLeaf's approval page showing the same request code, Z4ZB-C84D, and the signed-in UCSC email, a box of network details (redacted here), an explanation that approval sends your personal BayLeaf API key to the app, a warning not to approve a code someone sent you, and Approve and Deny buttons.](docs-assets/openchamber-extension/06-approval-page.jpg)

   The page also shows which network the request came from and which network you're on. In the usual case, both are the network you're sitting on.

8. The browser says OpenChamber has been authorized. You can close that tab. Back in OpenChamber, Settings may return to the **Connect provider** list; that's normal, and BayLeaf now shows as connected under **Providers**.

   ![The "Approved" page: "OpenChamber has been authorized. You can safely close this tab," with a link to the API dashboard for revoking the key if you didn't start the sign-in.](docs-assets/openchamber-extension/07-approved.jpg)

Back in OpenChamber, the sign-in finishes on its own within a few seconds. Approval hands OpenChamber your BayLeaf API key, the same key shown on your [API dashboard](https://api.bayleaf.dev/dashboard). If you didn't have one yet, BayLeaf creates it. OpenCode stores the key with its other provider logins.

Close Settings. The message box now shows a BayLeaf model, BayLeaf's current recommendation for new chats, with the BayLeaf leaf beside its name. You don't need to restart. The model list holds the models BayLeaf curates for desktop agents, all verifiably open-weight models served through zero-data-retention providers. If you set a `model` in your own OpenCode configuration, yours wins.

![OpenChamber's message box with a BayLeaf model, marked with the BayLeaf logo, selected.](docs-assets/openchamber-extension/08-composer-bayleaf-model.jpg)

To see what you're connected to, go back to **Settings → Providers → BayLeaf**. The page shows the provider's identifier (`bayleaf-remote`), your sign-in marked **In use**, and the available models. When I change BayLeaf's curated list, the extension picks up the change within about ten minutes, or at once when you sign in again or restart OpenChamber.

![The BayLeaf provider page after sign-in: the provider ID bayleaf-remote, "Sign in with UCSC" marked In use with a signed-in BayLeaf account and its menu button, and the list of available BayLeaf models.](docs-assets/openchamber-extension/09-bayleaf-connected.jpg)

That's the whole setup. You'll likely never need to repeat it. Welcome aboard!

## Optional: Check That Classification Providers Are Off

OpenChamber has a second, separate kind of inference provider that the BayLeaf sign-in does not touch. Its *classification providers* are small decision models it asks quick questions about your work, powering features like Auto model selection and a permission safety net. To do that, OpenChamber says they can receive your latest message, excerpts of the recent conversation, and the details of actions the agent asks permission for. None of the built-in choices go through BayLeaf.

To keep your conversations from going out through this separate path, open Settings, go to **Providers → Classification providers**, and make sure **Off** is selected. Off is the default for a fresh install, but it's worth checking, especially if you ever accepted a free promotion. With it off, OpenChamber simply hides the features that need it.

## The BayLeaf Panel, the Doctor, and Your Usage

The extension puts a leaf icon on OpenChamber's right-hand rail. It opens the **BayLeaf panel**. The top of the panel shows which UCSC account you're signed in as, whether you're on the campus network, how much of your allowance you've used, and whether BayLeaf's monitoring checks are passing. It checks when you open it and when you click **Refresh**. Below that are links to your API dashboard, BayLeaf's service status, getting started, and where to get help.

The panel learns your account from OpenChamber's usage reading, so right after OpenChamber starts it may ask you to open **Settings → Usage** once (or show BayLeaf in the Work Status panel, as described below). It keeps your key only in memory, never on disk, and the panel itself never sees the key.

The panel's **Run doctor** button asks the agent in the chat you have open to check your BayLeaf setup. (Open or start a chat first; the button doesn't start one for you.) You can also just ask the agent "Is my BayLeaf setup OK?" The agent calls the BayLeaf doctor tool, and the chat shows a card with one line per check: whether the extension is up to date, whether you're signed in and BayLeaf accepts your key, how many BayLeaf models are available, which model new chats start on, whether Zen is hidden, whether BayLeaf's skills are installed once, whether you're on the campus network, and how much of your allowance you've used. Each line that isn't OK says what to do about it.

The doctor also catches problems in your OpenCode setup: an update that needs a restart to take effect, a plugin entry pointing at a copy that was removed, an encryption package too old for Sealed, or a second Sealed provider you set up by hand. To check that Sealed actually works, ask the agent to "test BayLeaf Sealed": it sends one fixed test sentence to a Sealed model, which uses a tiny part of your allowance.

Otherwise the doctor changes no settings and uses none of your allowance on its own, though the chat message itself does, like any other message. Its card is a tool result, so it goes to the chat's model too. It includes your UCSC email and your usage, never your key.

![A chat in which the BayLeaf doctor's card lists nine checks, all OK (extension version, sign-in, account, models, default model, OpenCode Zen hidden, skills, network, usage), beside the BayLeaf panel with its Run doctor button and links to the API dashboard, service status, getting started, and help.](docs-assets/openchamber-extension/10-panel-and-doctor.jpg)

Your BayLeaf allowance also shows up in OpenChamber's own usage display. Look under **Settings → Usage → BayLeaf**. To also see it in the **Usage** line of the Work Status panel next to a chat, make sure **Show in work status panel** is checked on that page. OpenChamber refreshes these figures every few minutes while it shows them.

Your allowance is one pool for standard and Sealed models, counted in dollars, with a 5-hour session that starts at your first request and a week that resets Monday at midnight Pacific time; the [API dashboard](https://api.bayleaf.dev/dashboard) always shows both. The picture below is from extension version 0.4.6, which predates those two meters: it shows the old daily Standard and Sealed figures, which BayLeaf no longer uses as your limit. We'll replace it once a version of the extension that shows the session and weekly meters is out.

![OpenChamber's BayLeaf usage page in extension version 0.4.6, before the session and weekly meters: Standard $0.0073 of $5.00 and Sealed 0 of 500 requests, each with its reset time, and a checked "Show in work status panel" option.](docs-assets/openchamber-extension/11-usage.jpg)

One effect on BayLeaf's side: anything done with your key (chatting, the doctor, the usage display, the model-list refresh) marks your BayLeaf account as active that day. BayLeaf keeps one last-active date per account, not a log of requests. So while OpenChamber runs signed in, your account counts as active even if you don't chat.

## Updating the Extension

OpenChamber doesn't offer updates for an extension installed this way. The doctor tells you when a newer version is out (its first line). To update, reinstall it:

1. In **Settings → Extensions**, click **Add extension**, paste the same address as before, and click **Add**. (The button on the [Add BayLeaf to OpenChamber](https://api.bayleaf.dev/openchamber) page fills in the same address.)
2. OpenChamber says BayLeaf is already installed. Click **Reinstall**.
3. Click **Allow and enable** again.

Your sign-in is kept, and BayLeaf is back in Settings → Providers within seconds.

## Signing Out, Revoking Your Key, and Removing the Extension

To disconnect OpenChamber from BayLeaf, open **Settings → Providers → BayLeaf**, open the menu (`…`) next to your signed-in account, and remove it.

That removes the key from OpenChamber's active sign-ins. (It isn't a secure erase: a copy can linger in OpenCode's database files on your computer for a while.) **It does not revoke the key**, because the same key may be working in your other apps. If you also signed in from a terminal (see [Using OpenCode in a Terminal](#using-opencode-in-a-terminal)), that sign-in is separate: remove it with `opencode auth logout https://api.bayleaf.dev`. To revoke the key everywhere, for example because you think it leaked, use the Revoke button on your [API dashboard](https://api.bayleaf.dev/dashboard). Then sign in again wherever you still want BayLeaf.

To turn the extension off or remove it, use **Settings → Extensions → BayLeaf**. Either one brings Zen back. **Remove your BayLeaf connection first** if you want OpenChamber to forget your key: removing the extension doesn't delete the saved key, and once the extension is gone, BayLeaf no longer appears under Providers, so there's nowhere to remove the key from. (Installing the extension again picks the saved key back up without a new sign-in.)

## Using OpenCode in a Terminal

If you also use OpenCode's own terminal interface (TUI), or another tool built on the `opencode` command, the extension doesn't reach it: the extension lives inside OpenChamber. Sign in there with the [OpenCode CLI](https://opencode.ai/docs/#cli) instead:

```sh
opencode auth login https://api.bayleaf.dev
```

It prints an approval link with a request code. The browser part is the same as in Step 2: match the code and approve.

The extension effectively does the same thing. Both give you the same `bayleaf-remote` provider, the same curated models, and the same API key. The differences are in the plumbing. The extension stores its own sign-in, separate from the terminal's, and refreshes the model list itself about every ten minutes. OpenChamber's usage display works only with the extension's sign-in. If you have both, OpenChamber's Connect provider lists BayLeaf twice (the extension's entry and `api.bayleaf.dev`). That's harmless, and the extension's key is the one used.

The extension also gives you **BayLeaf Sealed**, the encrypted option, with the same sign-in, once you add its encryption plugin to your own OpenCode settings. Sealed needs OpenCode 2.4.5 or later; if the OpenChamber you have bundles an older one, the doctor says so and Sealed stays off until OpenChamber updates.

**Desktop update pending:** BayLeaf's API now supports [Tinfoil V3](api/README.md#sealed-v3-migration). The published `0.4.2` plugin uses the older verification service and will need replacing before January 16, 2027. `0.5.0` is a release candidate. Wait for the verified release and updated instructions here before changing your pin for V3. If verification fails, keep the conversation on Sealed and check the doctor. Standard BayLeaf has different privacy terms.

For the current legacy service, run this once in a terminal:

```sh
opencode plugin add opencode-tinfoil@0.4.2
```

If your terminal has no `opencode` command, install it first with `curl -fsSL https://opencode.ai/v2/install | bash` and open a new terminal window. OpenChamber usually notices the plugin within a minute; if the Sealed models don't appear, use **Settings → General → Restart server**. To remove Sealed later, run `opencode plugin remove opencode-tinfoil@0.4.2`.

**If you set Sealed up with `opencode-tinfoil@0.4.1`**, the version this guide named before 0.4.2: it doesn't work on OpenChamber's built-in OpenCode ([#193](https://github.com/bayleaf-ucsc/bayleaf/issues/193)): the Sealed models appear, but every message fails with *Invalid bayleaf-sealed-remote/chat-completions stream event*. Nothing is sent unencrypted. Replace the pin with `opencode plugin remove opencode-tinfoil@0.4.1`, then the `opencode plugin add` command above, and restart the server. The doctor tells you if this applies.

That setting matters because there can be two OpenCodes on your computer. OpenChamber runs its own built-in copy by default, while the `opencode` command in a terminal is a separate program that may be a different version (`opencode --version` only tells you about the terminal one). Both use the same settings file and sign-ins, so the `opencode plugin add` command above reaches OpenChamber either way.

The Sealed models then appear under a second provider, BayLeaf Sealed, whose icon is the leaf in a glass jar. OpenCode encrypts each Sealed request on your computer to a verified enclave, and BayLeaf only relays what it cannot read. If that encryption can't be set up, the request fails rather than going out unencrypted. The encryption code is the version you pinned, not something the extension ships or BayLeaf chooses, and it changes only when you run that command again. The doctor says whether Sealed is on and, if not, what to run. New chats start on the model you used last, so check the composer when you switch between Sealed and standard BayLeaf. The extension itself still runs on your computer with access to your chats, and BayLeaf's operator also maintains the encryption plugin; the [security assessment](politics/SECURITY.md) sets out what you are trusting. For more on what Sealed protects, see [Sealed Inference](GETTING-STARTED.md#sealed-inference) in the guide.

## If Something Goes Wrong

- **The Add BayLeaf to OpenChamber button does nothing.** Check that OpenChamber Desktop is installed and is version 2.8.2 or later; if it is, use [the paste route](#or-paste-the-address).
- **Searching for BayLeaf says *No providers found*** right after you allowed the extension. Close Settings and open it again; the list doesn't always notice the new provider at first.
- **You approved in the browser, but OpenChamber never connected.** Settings was probably closed while it waited. Click **Connect** again, keep Settings open, and approve only the new code.
- **You waited more than ten minutes.** The request expired. Just click **Connect** again.
- **Your Mac offers to install developer tools** when you first open OpenChamber. You can choose **Not Now** (or **Cancel**).
- **Anything else.** If the extension is enabled, open a chat, click **Run doctor** in the BayLeaf panel, and follow its advice. If you can't get that far, or you're still stuck, [ask for help](SUPPORT.md).
