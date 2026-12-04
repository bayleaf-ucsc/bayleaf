#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""Write script.md, the readable narration script, from narration.json and steps.json."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
j = json.loads((HERE / "narration.json").read_text())
steps = {s["id"]: s for s in json.loads((HERE / "steps.json").read_text())["steps"]}
rows = []
for b in j["beats"]:
    if "scene" in b:
        what = f"browser scene `{b['scene']}`" + (f" -> click -> `{b['then_scene']}`" if b.get("then_scene") else "")
    elif b.get("event"):
        st = steps[b["event"]]
        tgt = st.get("target", {})
        t = tgt.get("label") or tgt.get("text") or ""
        what = f"{st['action']} {t[0] if isinstance(t, list) else t}".strip()
    else:
        what = "hold"
    say = b["say"]
    if b.get("act_on"):
        w = b["act_on"]
        i = say.rfind(w)
        if i >= 0:
            say = say[:i] + "**" + w + "**" + say[i + len(w):]
    rows.append(f"| {b['id']} | {what} | {b.get('pause', 0.5)} | {say} |")
(HERE / "script.md").write_text(f"""# Narration script: Connect OpenChamber to BayLeaf (issue #192)

Audience: anyone on campus who has installed OpenChamber 2.8.2+ on a Mac and
now wants it to use BayLeaf. Plain and warm. Source of truth is
`narration.json`; this file is generated from it by
`script_md.py`. **Bold** marks the word the on-screen action lands on.
"Pause" is the breath after the beat, in seconds.

| Beat | On screen | Pause | Spoken (and captioned) |
|---|---|---|---|
""" + "\n".join(rows) + """

Voice: Qwen3-TTS 1.7B VoiceDesign (local, audiocpp on Metal) from the same
written description as the spike; no reference audio is given to the model and
nothing is cloned. Four sections, each one continuous take; per section, the
seed whose speaker embedding is closest to the approved spike voice is kept
(seeds and similarities are in `audio/manifest.json`).

Writing notes for TTS: avoid "open OpenChamber"; no parentheses; no emdashes.
""")
print("wrote", HERE / "script.md")
