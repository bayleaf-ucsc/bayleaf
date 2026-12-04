# Narration script: Connect OpenChamber to BayLeaf (issue #192)

Audience: anyone on campus who has installed OpenChamber 2.8.2+ on a Mac and
now wants it to use BayLeaf. Plain and warm. Source of truth is
`narration.json`; this file is generated from it by
`script_md.py`. **Bold** marks the word the on-screen action lands on.
"Pause" is the breath after the beat, in seconds.

| Beat | On screen | Pause | Spoken (and captioned) |
|---|---|---|---|
| intro | hold | 0.7 | You've installed OpenChamber. Now let's connect it to BayLeaf, so it can use BayLeaf's AI models. |
| launch | click Add BayLeaf to OpenChamber | 0.5 | Start on BayLeaf's OpenChamber page, and click Add BayLeaf to **OpenChamber**. |
| allow | click Allow | 0.6 | Safari asks permission to start OpenChamber. Click **Allow**. |
| add | click Add | 0.6 | OpenChamber opens, with BayLeaf's address already filled in. Leave the rest as it is, and click **Add**. |
| enable | click Allow and enable | 0.6 | OpenChamber lists what the extension will be able to do. It needs this access to sign you in and to show your BayLeaf usage. Read it over, then click Allow and **enable**. |
| enabled | wait_text Enabled | 0.9 | BayLeaf is now enabled. |
| scroll | scroll the Settings sidebar | 0.3 | Next, sign in. In the Settings list, **scroll** down to Providers. |
| providers | click Providers | 0.3 | Choose **Providers**, |
| connect_provider | click Connect provider | 0.5 | then Connect **provider**. |
| search | type Search providers | 0.2 | **Search** for BayLeaf, |
| pick | click BayLeaf | 0.5 | and choose **it**. |
| connect | click Connect | 0.6 | Under Sign in with UCSC, click **Connect**. |
| hover_open | hover Open | 0.5 | OpenChamber shows a request code, and opens your browser for you. If your browser doesn't open, click **Open**. |
| keep_open | hover Keep this page open | 0.9 | Keep this Settings page open while you finish. The connection completes on its own. |
| browser_code | browser scene `claim_before` | 0.5 | In your browser, sign in with your UCSC account if it asks. Then check that the request code matches the one in OpenChamber. |
| approve | browser scene `claim_before` -> click -> `claim_after` | 0.5 | If it matches, click **Approve**. |
| approved_page | browser scene `claim_after` | 0.9 | BayLeaf confirms that OpenChamber is authorized. You can close this tab. |
| back_in | wait_text Waiting for authorization | 0.4 | Back in OpenChamber, the sign-in finishes on its own. |
| back | click back arrow | 0.3 | Click the back **arrow**. |
| connected | wait_text Connected | 0.9 | BayLeaf shows as connected, with four models. |
| close | click Settings close button | 0.5 | Now close **Settings**. |
| model | hover DeepSeek | 0.8 | Your new chats use a BayLeaf model. Hover over its **name**, and you'll see BayLeaf listed as the provider. |
| panel | click BayLeaf leaf in the right rail | 0.4 | The leaf on the right opens the BayLeaf **panel**. |
| doctor | hover Run doctor | 0.6 | If something ever seems off, click Run **doctor**, and it checks your setup for you. |
| outro | hold | 0.5 | That's it. OpenChamber is connected to BayLeaf. |

Voice: Qwen3-TTS 1.7B VoiceDesign (local, audiocpp on Metal) from the same
written description as the spike; no reference audio is given to the model and
nothing is cloned. Four sections, each one continuous take; per section, the
seed whose speaker embedding is closest to the approved spike voice is kept
(seeds and similarities are in `audio/manifest.json`).

Writing notes for TTS: avoid "open OpenChamber"; no parentheses; no emdashes.
