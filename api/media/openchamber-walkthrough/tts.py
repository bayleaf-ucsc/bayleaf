#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11,<3.12"
# dependencies = ["numpy", "soundfile", "resemblyzer", "setuptools<81"]
# ///
"""Voice narration.json section by section, keeping one recognisable voice.

Each section (a few beats, about 20-30 s) is voiced as ONE continuous take with
Qwen3-TTS voice design: a text description of the voice, no reference audio
fed to the model, no cloning. Separate generations of a designed voice drift,
so every section is rendered with several seeds and the take whose speaker
embedding (Resemblyzer) is closest to voice.reference, the approved spike
voice, is kept. The reference only chooses between takes; it never conditions
the model. Takes are word-aligned with Qwen3-ForcedAligner and cut into one
clip per beat in the pauses between beats.

Writes AUDIO_DIR/<beat>.wav, AUDIO_DIR/section-<n>.wav, AUDIO_DIR/manifest.json:
  {"beats": {id: {file, seconds, say, words: [{w, s, e}], sentences: [{text, s, e}]}},
   "sections": [{key, seed, similarity, beats}]}
Candidates are first checked with local ASR (Qwen3-ASR): a take that drops,
doubles or invents words (min_words_heard) is never kept.
Beat times are seconds from the start of that beat's clip. A section is reused
while its cache key (text, voice, seeds, models, reference) is unchanged.

Usage: tts.py --narration narration.json --audio AUDIO_DIR
"""

from __future__ import annotations

import argparse
import hashlib
import os
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

# Local audiocpp GGUF model directories live under AUDIOCPP_MODELS.
MODELS = Path(os.environ.get("AUDIOCPP_MODELS", "~/Code/bbb-artifact-tour/audio.cpp/models")).expanduser()
ALIGNER = "Qwen3-ForcedAligner-0.6B-GGUF"
ASR = "Qwen3-ASR-0.6B-GGUF"
_encoder = None


def embed(wav: Path) -> np.ndarray:
    global _encoder
    from resemblyzer import VoiceEncoder, preprocess_wav
    if _encoder is None:
        _encoder = VoiceEncoder("cpu", verbose=False)
    return _encoder.embed_utterance(preprocess_wav(wav))


def edge_trim(x: np.ndarray, sr: int, thresh_db: float = -45, pad: float = 0.08) -> np.ndarray:
    win = int(sr * 0.02)
    rms = np.sqrt(np.convolve(x.astype(np.float64) ** 2, np.ones(win) / win, mode="same"))
    loud = np.nonzero(20 * np.log10(rms + 1e-9) > thresh_db)[0]
    if len(loud) == 0:
        return x
    return x[max(0, loud[0] - int(pad * sr)): min(len(x), loud[-1] + int(pad * sr))]


def align(wav: Path, text: str) -> list[dict]:
    out = subprocess.run(["audiocpp", "--task", "align", "--family", "qwen3_forced_aligner",
                          "--model", str(MODELS / ALIGNER), "--backend", "metal", "--audio", str(wav),
                          "--text", text, "--language", "English"],
                         capture_output=True, text=True).stdout
    line = next(l for l in out.splitlines() if l.startswith("word_timestamps="))
    return json.loads(line.split("=", 1)[1])


def sentences(say: str) -> list[str]:
    return [s for s in re.split(r"(?<=[.!?])\s+", say.strip()) if s]




def norm_words(text: str) -> list[str]:
    t = text.lower().replace("open chamber", "openchamber").replace("bay leaf", "bayleaf")
    t = t.replace("u c s c", "ucsc").replace("sign-in", "sign in")
    return re.findall(r"[a-z0-9']+", t)


def intelligible(wav: Path, text: str) -> float:
    """Share of the script's words that local ASR hears, in order (1.0 = all)."""
    import difflib
    out = subprocess.run(["audiocpp", "--task", "asr", "--family", "qwen3_asr", "--model", str(MODELS / ASR),
                          "--backend", "metal", "--audio", str(wav)], capture_output=True, text=True).stdout
    heard = next((l.split("=", 1)[1] for l in out.splitlines() if l.startswith("text_output=")), "")
    a, b = norm_words(text), norm_words(heard)
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    matched = sum(m.size for m in sm.get_matching_blocks())
    return matched / max(len(a), len(b))


def voice_section(v: dict, text: str, seed: int, out: Path) -> None:
    subprocess.run(["audiocpp", "--task", "vdes", "--family", "qwen3_tts", "--model", str(MODELS / v["model"]),
                    "--backend", "metal", "--instruct", v["instruct"], "--text", text,
                    "--seed", str(seed), "--out", str(out)], check=True, capture_output=True)
    x, sr = sf.read(out)
    sf.write(out, edge_trim(x, sr), sr)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--narration", type=Path, required=True)
    ap.add_argument("--audio", type=Path, required=True)
    a = ap.parse_args()
    here = a.narration.resolve().parent
    nar = json.loads(a.narration.read_text())
    v = nar["voice"]
    ref_path = (here / v["reference"]).resolve()
    # Hash the reference's samples, not its file, so WAV and FLAC copies agree.
    ref_hash = hashlib.sha256(sf.read(ref_path, dtype="int16")[0].tobytes()).hexdigest()[:12]
    # Seeds are tried in this fixed order until one reaches target_similarity; the best is kept.
    seeds = list(v.get("seeds", [v["seed"]])) + [1000 + k for k in range(v.get("extra_seeds", 0))]
    target = v.get("target_similarity", 1.01)
    min_heard = v.get("min_words_heard", 0.97)
    beats = {b["id"]: b for b in nar["beats"]}
    a.audio.mkdir(parents=True, exist_ok=True)
    man_path = a.audio / "manifest.json"
    old = json.loads(man_path.read_text()) if man_path.exists() else {}
    old_sections = {s["key"]: s for s in old.get("sections", [])}
    man = {"voice": v, "beats": {}, "sections": []}
    ref = None

    for n, ids in enumerate(nar["sections"]):
        spoken = [beats[i] for i in ids if beats[i].get("say")]
        text = " ".join(b["say"] for b in spoken)
        # The key covers every beat's id and line, so moving words between beats re-voices.
        key = hashlib.sha256(json.dumps([[(b["id"], b["say"]) for b in spoken], v["instruct"], seeds, target,
                                         min_heard, v["model"], ALIGNER, ASR, ref_hash]).encode()).hexdigest()[:16]
        sec_wav = a.audio / f"section-{n}.wav"
        if key in old_sections and sec_wav.exists() and all((a.audio / f"{b['id']}.wav").exists() for b in spoken):
            sec = old_sections[key]
            print(f"section {n}: cached (seed {sec['seed']}, similarity {sec['similarity']:.3f})")
            man["sections"].append(sec)
            for i in sec["beats"]:
                man["beats"][i] = old["beats"][i]
            continue
        if ref is None:
            ref = embed(ref_path)
        best = None
        for seed in seeds:
            cand = a.audio / f"section-{n}.seed{seed}.wav"
            voice_section(v, text, seed, cand)
            heard = intelligible(cand, text)
            sim = float(np.dot(ref, embed(cand)))
            print(f"section {n}: seed {seed:4d} similarity {sim:.3f} words heard {heard:.3f}")
            if heard < min_heard:   # a dropped, doubled or invented word: never keep it
                cand.unlink()
                continue
            if best is None or sim > best[1]:
                if best:
                    best[2].unlink(missing_ok=True)
                best = (seed, sim, cand)
            else:
                cand.unlink()
            if sim >= target:
                break
        if best is None:
            raise SystemExit(f"section {n}: no seed passed the ASR check; reword the section")
        seed, sim, cand = best
        cand.replace(sec_wav)
        for f in a.audio.glob(f"section-{n}.seed*.wav"):
            f.unlink()

        x, sr = sf.read(sec_wav)
        words = align(sec_wav, text)
        spans, i = [], 0
        for b in spoken:
            m = len(b["say"].split())
            spans.append(words[i:i + m])
            if len(spans[-1]) != m:
                raise SystemExit(f"aligner returned too few words in section {n}")
            i += m
        cuts = [0] + [(spans[k - 1][-1]["end_sample"] + spans[k][0]["start_sample"]) // 2
                      for k in range(1, len(spans))] + [len(x)]
        for k, b in enumerate(spoken):
            a0, a1 = cuts[k], cuts[k + 1]
            lead = max(0, spans[k][0]["start_sample"] - a0 - int(0.06 * sr))
            # Trailing half-pause: keep at most 150 ms; the renderer owns pacing.
            tail_end = min(a1, spans[k][-1]["end_sample"] + int(0.15 * sr))
            clip = x[a0 + lead:tail_end]
            off = a0 + lead
            sf.write(a.audio / f"{b['id']}.wav", clip, sr)
            ws = [{"w": w["word"], "s": round((w["start_sample"] - off) / sr, 3),
                   "e": round((w["end_sample"] - off) / sr, 3)} for w in spans[k]]
            sents, j = [], 0
            for s in sentences(b["say"]):
                m = len(s.split())
                sents.append({"text": s, "s": ws[j]["s"], "e": ws[j + m - 1]["e"]})
                j += m
            man["beats"][b["id"]] = {"file": f"{b['id']}.wav", "seconds": round(len(clip) / sr, 3),
                                     "say": b["say"], "words": ws, "sentences": sents}
        man["sections"].append({"key": key, "seed": seed, "similarity": round(sim, 4),
                                "beats": [b["id"] for b in spoken]})
        print(f"section {n}: kept seed {seed} ({sim:.3f}), {len(x) / sr:.1f}s")
    man_path.write_text(json.dumps(man, indent=1))


if __name__ == "__main__":
    main()
