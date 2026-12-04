# Run evidence: openchamber-walkthrough-video

Dated record of past runs of [`openchamber-walkthrough-video.md`](../playbooks/openchamber-walkthrough-video.md), newest first.
Consult for diagnosis; current procedure lives in the linked file.

- 2026-12-04: First full cut published (path B, issue #192): 2:00, 7.5 MB,
  37 cues, R2 stem `openchamber/connect-bayleaf-f52c8908a416` (API version
  `0d86010c-3697-4070-96f8-4a686a159142`), replacing the 34-second install-only
  spike (`openchamber/extension-install-831e844b5cbd`, deleted after the new
  video played live with captions in the browser panel). An interim stem
  `6722e0dc2393` was uploaded but never deployed (deleted): review widened the
  email blur, so the recipe's own rebuild was published instead. The rebuild
  from the committed recipe gave byte-identical voice audio and differed from
  the first render only in the approval-page scene (70.5 to 79 s).
  Filmed OpenChamber 2.8.2, extension 0.2.4, macOS 26.5.2 Lume guest, Safari;
  approval stills from the host browser panel. Five guests used (one rehearsal,
  three failed takes, one good); four held the approved key; all deleted. Failed
  takes: a "Waiting for authorization" check lost to Safari covering it; the
  Providers sidebar item does not leave the Connect provider subpage (back arrow
  does); a browser-panel capture returned no path. Voice: per-section seeds
  1011, 1019, 202, 1004, similarity 0.874, 0.901, 0.857, 0.921 to the spike;
  two takes rejected for misheard words before the ASR gate existed. The
  operator accepted the drift, the visible usage figure and the blurs as they
  are. Wording-only and captions-only paths untested.
