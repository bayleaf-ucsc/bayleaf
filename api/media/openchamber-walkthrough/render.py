#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "opencv-python-headless", "pillow", "soundfile"]
# ///
"""Compose the narrated walkthrough from a cursor-free take, host stills and voiced beats.

Inputs:
  TAKE/take.mov, TAKE/events.json    from record.py (guest screen, click log)
  TAKE/host/*.jpg                    browser pages captured on the host (scenes)
  narration.json                     beats: line, action word, camera, pause; scenes; masks
  AUDIO/manifest.json + <beat>.wav   from tts.py (word times per beat)
Outputs: OUT.mp4 (H.264 + AAC; captions NOT burned in unless --burn) and OUT.vtt

Timing model: narration drives the clock. In each beat the voice starts, the
synthetic cursor glides to the target, and the action lands on the beat's
spoken word ("click Allow"). The take is retimed underneath: frozen while the
cursor glides, real time for hovers and the UI's reaction, fast-forwarded
through the controller's dead time, or cut straight in (cut_in) where the
controller did something off camera. Scene beats show a host-captured browser
page in a plain browser frame, redacted, crossfaded in and out.

Usage: render.py --take TAKE --narration narration.json --audio AUDIO --out OUT.mp4 [--burn]
"""

from __future__ import annotations

import argparse
import json
import math
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC_FPS = 30
DWELL = 0.5         # cursor rests on the target this long before acting (>= 0.4)
REACT = 1.1         # real-time UI reaction shown after an action
PAUSE = 0.5         # breath after a beat, unless the beat sets "pause"
CLICK_LAG = 0.08    # the UI visibly reacts this long after the click
LEAD = 0.15         # voice starts this long into a beat (unless the beat sets lead_in)
XFADE = 0.35        # crossfade between the take and a scene
FONT = "/System/Library/Fonts/SFNS.ttf"
RIPPLE_RGB = (42, 82, 152)  # #2a5298, the focus-ring blue on api.bayleaf.dev
OCR = Path(__file__).resolve().parent / "ocr"

# Scene geometry, in screen points: a 1440x900 CSS page shown at 0.744x in a browser frame.
PAGE_X, PAGE_Y, PAGE_W = 104, 40, 1072
PAGE_K = PAGE_W / 1440
PAGE_H = round(900 * PAGE_K)
BAR_Y = 10


def smooth(u: float) -> float:
    u = min(1.0, max(0.0, u))
    return u * u * u * (u * (6 * u - 15) + 10)  # smootherstep


def ocr(path: Path) -> list[dict]:
    if not OCR.exists():
        subprocess.run(["swiftc", "-O", str(OCR.with_suffix(".swift")), "-o", str(OCR)], check=True)
    return json.loads(subprocess.run([str(OCR), str(path)], capture_output=True, text=True, check=True).stdout)


# ---------------------------------------------------------------- event snapping

def change_series(mov: Path, w: int = 320, h: int = 180) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(mov), "-vf",
                          f"fps={SRC_FPS},scale={w}:{h},format=gray", "-f", "rawvideo", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.int16)


def snap(frames: np.ndarray, ev: dict, screen_w: int, local: bool, after: float = 1.5) -> float:
    """Time the event's effect first shows on screen; falls back to when the tool call returned."""
    k = frames.shape[2] / screen_w
    x, y = int(ev["at"][0] * k), int(ev["at"][1] * k)
    sub = frames[:, max(0, y - 12):y + 12, max(0, x - 40):x + 40] if local else frames
    d = np.abs(np.diff(sub, axis=0)).mean(axis=(1, 2))
    lo = max(0, int((ev.get("t0", ev["t"]) - 0.3) * SRC_FPS))
    hi = min(len(d), int((ev.get("t1", ev["t"]) + (0.8 if local else after)) * SRC_FPS))
    hits = np.nonzero(d[lo:hi] > (1.0 if local else 0.5))[0]
    return (lo + hits[0] + 1) / SRC_FPS if len(hits) else ev.get("t1", ev["t"])


# ---------------------------------------------------------------- scenes (host stills)

def pixelate_blur(im: Image.Image, box: tuple) -> None:
    x0, y0, x1, y1 = [int(v) for v in box]
    reg = im.crop((x0, y0, x1, y1))
    small = reg.resize((max(1, (x1 - x0) // 18), max(1, (y1 - y0) // 18)), Image.BILINEAR)
    reg = small.resize(reg.size, Image.NEAREST).filter(ImageFilter.GaussianBlur(10))
    im.paste(reg, (x0, y0))


def recording_indicator_masks(frame: np.ndarray, sc: int) -> list[dict]:
    """Find, in one take frame, the recorder's stop item (the leftmost bright status-bar
    icon) and macOS's purple recording dot, and return masks that cover them with nearby
    plain menu-bar pixels. Their positions shift with the clock's width (Thu vs Fri)."""
    bar = frame[6 * sc:22 * sc].astype(int)
    masks = []
    bright = (bar.min(axis=2) > 225).any(axis=0)
    cols = np.nonzero(bright[900 * sc:1200 * sc])[0] + 900 * sc
    if len(cols):
        x0 = cols[0]
        x1 = x0
        for c in cols:
            if c - x1 > 4 * sc:
                break
            x1 = c
        a, b = x0 // sc - 4, x1 // sc + 5
        masks.append({"box": [a, 2, b, 27], "from": [a - (b - a) - 40, 2]})
    r, g, bl = bar[..., 0], bar[..., 1], bar[..., 2]
    purple = (bl > 200) & (bl - r > 70) & (bl - g > 90)
    ys, xs = np.nonzero(purple[:, 1000 * sc:1200 * sc])
    if len(xs):
        cx = (xs.mean() + 1000 * sc) / sc
        masks.append({"box": [int(cx) - 7, 4, int(cx) + 8, 25], "from": [int(cx) - 200, 4]})
    return masks


def build_scene(spec: dict, take: Path, background: Path, nar_dir: Path) -> tuple[np.ndarray, list[dict]]:
    """A 2560x1440 frame: blurred desktop, plain browser frame, the redacted page. Returns it and
    the page's OCR lines mapped to screen points (for targets)."""
    cap_path = take / spec["capture"]
    page = Image.open(cap_path).convert("RGB")
    s = page.width / 1440  # capture pixels per CSS pixel (2 on a Retina panel)
    lines = ocr(cap_path)
    font_px = int(15 * s)
    # Redaction fails closed: a rule that finds nothing to cover stops the render.
    for r in spec.get("redact", []):
        if "between" in r:
            a, b = r["between"]
            if not any(a in l["text"] for l in lines):
                raise SystemExit(f"redaction anchor {a!r} not found in {cap_path.name}; refusing to render")
            for l in lines:
                t = l["text"]
                if a in t:
                    i0 = t.index(a) + len(a)
                    i1 = t.index(b) if b in t else len(t)
                    x0 = l["x"] + l["w"] * i0 / len(t)
                    x1 = l["x"] + l["w"] * i1 / len(t)
                    # Proportional text: pad by about a character on each side.
                    pixelate_blur(page, (x0 - 8 * s, l["y"] - 4 * s, x1 - 2 * s, l["y"] + l["h"] + 4 * s))
        if "lines" in r:
            hit = [l for l in lines if any(re.search(p, l["text"]) for p in r["lines"])]
            if len(hit) < len(r["lines"]):
                raise SystemExit(f"redaction lines {r['lines']} only partly found in {cap_path.name}; refusing to render")
            if hit:
                x0 = min(l["x"] for l in hit) - 6 * s
                y0 = min(l["y"] for l in hit) - 6 * s
                x1 = max(l["x"] + l["w"] for l in hit) + 6 * s
                y1 = max(l["y"] + l["h"] for l in hit) + 6 * s
                pixelate_blur(page, (x0, y0, x1, y1))
                if r.get("caption"):
                    d = ImageDraw.Draw(page, "RGBA")
                    f = ImageFont.truetype(FONT, font_px)
                    tw = f.getlength(r["caption"])
                    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
                    d.rounded_rectangle([cx - tw / 2 - 14 * s, cy - 14 * s, cx + tw / 2 + 14 * s, cy + 14 * s],
                                        radius=8 * s, fill=(255, 255, 255, 235), outline=(160, 160, 160, 255))
                    d.text((cx - tw / 2, cy - font_px * 0.6), r["caption"], font=f, fill=(60, 60, 60, 255))
    S = 2  # scene pixels per point
    bg = Image.open(background).convert("RGB").resize((1280 * S, 720 * S), Image.LANCZOS)
    bg = bg.filter(ImageFilter.GaussianBlur(24)).point(lambda v: int(v * 0.55))
    out = bg.convert("RGBA")
    win = (PAGE_X * S, BAR_Y * S, (PAGE_X + PAGE_W) * S, (PAGE_Y + PAGE_H) * S)
    sh = Image.new("RGBA", out.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([win[0], win[1] + 16, win[2], win[3] + 24], radius=22, fill=(0, 0, 0, 120))
    out = Image.alpha_composite(out, sh.filter(ImageFilter.GaussianBlur(28)))
    frame = Image.new("RGBA", out.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(frame)
    d.rounded_rectangle(win, radius=20, fill=(236, 236, 238, 255))
    for k, c in enumerate([(255, 95, 87), (254, 188, 46), (40, 200, 64)]):
        cx, cy = win[0] + 30 + k * 36, win[1] + 30
        d.ellipse([cx - 11, cy - 11, cx + 11, cy + 11], fill=c + (255,))
    pill = (win[0] + 380, win[1] + 12, win[2] - 380, win[1] + 48)
    d.rounded_rectangle(pill, radius=18, fill=(255, 255, 255, 255))
    f = ImageFont.truetype(FONT, 26)
    tw = f.getlength(spec["address"])
    d.text(((pill[0] + pill[2] - tw) / 2, pill[1] + 4), spec["address"], font=f, fill=(50, 50, 50, 255))
    out = Image.alpha_composite(out, frame)
    pg = page.resize((PAGE_W * S, PAGE_H * S), Image.LANCZOS)
    mask = Image.new("L", pg.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, -40, pg.width, pg.height], radius=20, fill=255)
    out.paste(pg, (PAGE_X * S, PAGE_Y * S), mask)
    mapped = [dict(l, x=PAGE_X + l["x"] / s * PAGE_K, y=PAGE_Y + l["y"] / s * PAGE_K,
                   w=l["w"] / s * PAGE_K, h=l["h"] / s * PAGE_K) for l in lines]
    return np.asarray(out.convert("RGB")).copy(), mapped


def find(lines: list[dict], target: dict) -> tuple:
    want = target["text"]
    hits = [l for l in lines if (l["text"].strip() == want if target.get("exact") else want in l["text"])]
    if not hits:
        raise SystemExit(f"scene target not found: {target}")
    h = hits[target.get("nth", 0)]
    return h["x"] + h["w"] / 2, h["y"] + h["h"] / 2


# ---------------------------------------------------------------- timeline

@dataclass
class Seg:      # output [ta, tb) shows source src at [sa, sb], linearly (stills ignore sa/sb)
    ta: float
    tb: float
    src: str
    sa: float = 0.0
    sb: float = 0.0


@dataclass
class Glide:
    ta: float
    tb: float
    p0: tuple
    p1: tuple


@dataclass
class Cam:      # camera eases from the previous state to (z, f) over [ta, tb]
    ta: float
    tb: float
    z: float
    f: tuple


def build(nar, man, events, frames, screen_w, scene_lines):
    by_id: dict[str, dict] = {}
    for e in events:
        if "id" in e:
            by_id.setdefault(e["id"], {})[e["kind"]] = e
    end_src = next(e["t"] for e in events if e["kind"] == "capture_stop") - 0.2
    segs, glides, cams, clicks, voice, cues = [], [], [], [], [], []
    first_move = next(e for e in events if e["kind"] == "move")
    s_take = snap(frames, first_move, screen_w, local=True) - 2.0
    t_take = 0.0                     # output time at which the take sits at s_take
    take_ptr = tuple(next(e["at"] for e in events if e["kind"] == "mark"))
    ptr = take_ptr
    src = "take"
    cams.append(Cam(0, 0, 1.0, (640, 360)))
    t = 0.0

    def word_time(b, mb, v0, default):
        kw = b.get("act_on")
        if not kw or not mb:
            return default
        ws = [x for x in mb["words"] if x["w"].strip(".,'").lower() == kw.lower()]
        if not ws:
            raise SystemExit(f"act_on word {kw!r} not spoken in beat {b['id']}")
        return v0 + ws[-1]["s"] + 0.12

    for i, b in enumerate(nar["beats"]):
        mb = man["beats"].get(b["id"]) if b.get("say") else None
        lead = b.get("lead_in", LEAD)
        v0 = t + lead
        if mb:
            voice.append((v0, b["id"]))
            for s in mb["sentences"]:
                cues.append([v0 + s["s"], v0 + s["e"], s["text"]])
            v_end = v0 + mb["sentences"][-1]["e"]
        else:
            v_end = v0
        pause = b.get("pause", PAUSE)
        new_src = b.get("scene", "take")
        switching = new_src != src
        if switching:
            if new_src != "take":
                take_ptr = ptr
                start = (640, 640)
            else:
                start = take_ptr
            glides.append(Glide(t, t, ptr, start))
            ptr = start
        # Camera: instant on a source switch (the crossfade carries it), else an ease.
        if "zoom" in b:
            focus = b["focus"]
            if focus == "target":
                focus = find(scene_lines[new_src], b["target"])
            if switching or i == 0:
                cams.append(Cam(t if switching else 1.0, (t if switching else 2.0), b["zoom"], tuple(focus)))
            else:
                cams.append(Cam(t + 0.1, t + 1.1, b["zoom"], tuple(focus)))

        if new_src != "take":
            # ---- a host-captured scene
            if src == "take" and t_take < t:
                segs.append(Seg(t_take, t, "take", s_take, s_take))
                t_take = t
            end = v_end + pause
            if "target" in b:
                tgt = find(scene_lines[new_src], b["target"])
                g = min(1.0, max(0.55, 0.45 + math.dist(ptr, tgt) / 900))
                c = word_time(b, mb, v0, v0 + 0.5 + g + DWELL)
                c = max(c, t + g + DWELL + 0.3)
                glides.append(Glide(c - DWELL - g, c - DWELL, ptr, tgt))
                ptr = tgt
                if b.get("then_scene"):
                    clicks.append(c)
                    if b.get("then_camera"):
                        tc = b["then_camera"]
                        cams.append(Cam(c + 0.2, c + 1.1, tc["zoom"], find(scene_lines[b["then_scene"]], tc["target"])))
                    segs.append(Seg(t, c + 0.1, new_src))
                    new_src = b["then_scene"]
                    segs.append(Seg(c + 0.1, max(end, c + REACT), new_src))
                    end = max(end, c + REACT)
                else:
                    segs.append(Seg(t, end, new_src))
            else:
                segs.append(Seg(t, end, new_src))
            src = new_src
            t = end
            continue

        # ---- the take
        src = "take"
        if (b.get("cut_in") or switching) and t_take < t and not switching:
            segs.append(Seg(t_take, t, "take", s_take, s_take))  # hold through the previous pause
            t_take = t
        ev = by_id.get(b.get("event"), {}) if b.get("event") else {}
        act = next((k for k in ("click", "type", "scroll") if k in ev), None)
        if "move" in ev:
            mv = snap(frames, ev["move"], screen_w, local=True)
            tgt = tuple(ev["move"]["at"])
            g = min(1.0, max(0.55, 0.45 + math.dist(ptr, tgt) / 900))
            early = t + lead + 0.3 + g + DWELL
            c = word_time(b, mb, v0, early if not act else v_end - 0.3)
            c = max(c, t + g + DWELL + 0.3)
            ga, gb = c - DWELL - g, c - DWELL
            if b.get("cut_in") or switching:
                segs.append(Seg(t, ga, "take", mv - 0.05, mv - 0.05))
            else:
                segs.append(Seg(t_take, ga, "take", s_take, max(s_take, mv - 0.05)))
            segs.append(Seg(ga, gb, "take", mv - 0.05, mv - 0.05))
            segs.append(Seg(gb, gb + 0.25, "take", mv - 0.05, mv + 0.20))
            segs.append(Seg(gb + 0.25, c - 0.15, "take", mv + 0.20, mv + 0.20))
            glides.append(Glide(ga, gb, ptr, tgt))
            ptr = tgt
            if act:
                ack = snap(frames, ev[act], screen_w, local=False) - CLICK_LAG
                r = b.get("react", REACT)
                if act in ("type", "scroll"):
                    r = max(r, ev[act]["t1"] - ack + 0.6)
                if act in ("click", "type"):
                    clicks.append(c)
            else:   # hover: let tooltips and hover cards appear in real time
                ack = mv + 0.35   # continues exactly where the dwell hold left off
                r = b.get("react", 1.0)
            segs.append(Seg(c - 0.15, c + r, "take", ack - 0.15, ack + r))
            t_take, s_take = c + r, ack + r
            t = max(c + r, v_end + pause)
        elif "mark" in ev:
            m = snap(frames, ev["mark"], screen_w, local=False) if "t0" in ev["mark"] else ev["mark"]["t"]
            end = v_end + pause
            if b.get("cut_in") or switching:
                a = m - 0.9
                segs.append(Seg(t, v0 + 0.3, "take", a, a))
                segs.append(Seg(v0 + 0.3, min(end, v0 + 2.7), "take", a, a + min(end, v0 + 2.7) - v0 - 0.3))
                s_take = a + min(end, v0 + 2.7) - v0 - 0.3
            else:
                target = max(s_take, m)
                segs.append(Seg(t_take, t + 0.6, "take", s_take, target))
                live = min(1.5, max(0.0, end - t - 0.6))
                segs.append(Seg(t + 0.6, t + 0.6 + live, "take", target, target + live))
                s_take = target + live
                v_end = max(v_end, t + 0.6 + live - pause)
                end = max(end, t + 0.6 + live)
            segs.append(Seg(segs[-1].tb, end, "take", s_take, s_take))
            t_take = end
            t = end
        else:
            # A held beat (intro, outro): the take stays where it is.
            end = v_end + b.get("tail", pause)
            if b.get("cursor_to"):
                glides.append(Glide(t + 0.2, t + 1.1, ptr, tuple(b["cursor_to"])))
                ptr = tuple(b["cursor_to"])
            segs.append(Seg(t_take if not switching else t, end, "take", s_take, min(end_src, s_take)))
            t_take = end
            t = end
    for k in range(len(cues) - 1):
        cues[k][1] = min(cues[k + 1][0] - 0.05, cues[k][1] + 0.6)
    cues[-1][1] = min(t, cues[-1][1] + 0.8)
    # Segments must not run the take backwards; clamp tiny overlaps from snapping.
    last = -1.0
    for s in segs:
        if s.src == "take":
            s.sa = max(s.sa, last) if s.sa < last - 0.5 else s.sa
            if s.sb < s.sa:
                s.sb = s.sa
            last = s.sb
    return segs, glides, cams, clicks, voice, cues, t


def seg_at(segs: list[Seg], t: float) -> Seg:
    for s in segs:
        if s.ta <= t < s.tb:
            return s
    before = [s for s in segs if s.ta <= t]
    return max(before, key=lambda s: s.tb) if before else segs[0]


def src_time(s: Seg, t: float) -> float:
    return s.sa + (s.sb - s.sa) * min(1.0, max(0.0, (t - s.ta) / max(1e-6, s.tb - s.ta)))


def camera(cams: list[Cam], t: float) -> tuple[float, tuple]:
    z, f = cams[0].z, cams[0].f
    for c in cams[1:]:
        if t < c.ta:
            break
        u = smooth((t - c.ta) / max(1e-6, c.tb - c.ta)) if c.tb > c.ta else 1.0
        z = math.exp(math.log(z) + (math.log(c.z) - math.log(z)) * u)
        f = (f[0] + (c.f[0] - f[0]) * u, f[1] + (c.f[1] - f[1]) * u)
    return z, f


def cursor_at(glides: list[Glide], t: float, start: tuple) -> tuple:
    p = start
    for g in glides:
        if t < g.ta:
            break
        u = smooth((t - g.ta) / max(1e-6, g.tb - g.ta)) if g.tb > g.ta else 1.0
        mx, my = (g.p0[0] + g.p1[0]) / 2, (g.p0[1] + g.p1[1]) / 2
        dx, dy = g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]
        cx, cy = mx - dy * 0.08, my + dx * 0.08
        p = ((1 - u) ** 2 * g.p0[0] + 2 * (1 - u) * u * cx + u * u * g.p1[0],
             (1 - u) ** 2 * g.p0[1] + 2 * (1 - u) * u * cy + u * u * g.p1[1])
    return p


# ---------------------------------------------------------------- drawing

def cursor_sprite(h: int = 256):
    """A macOS-style arrow: black body, white rim, soft shadow. Tip at (pad, pad)."""
    pts = [(0, 0), (0, 0.84), (0.2, 0.665), (0.335, 0.955), (0.45, 0.905), (0.315, 0.625), (0.575, 0.625)]
    pad, s = int(h * 0.12), h * 0.8
    W = int(s * 0.6) + 2 * pad
    P = [(pad + x * s, pad + y * s) for x, y in pts]
    rim = Image.new("RGBA", (W, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(rim)
    d.polygon(P, fill=(255, 255, 255, 255))
    d.line(P + [P[0]], fill=(255, 255, 255, 255), width=int(s * 0.07), joint="curve")
    body = Image.new("RGBA", (W, h), (0, 0, 0, 0))
    ImageDraw.Draw(body).polygon(P, fill=(18, 18, 18, 255))
    shadow = Image.new("RGBA", (W, h), (0, 0, 0, 0))
    a = rim.split()[3].point(lambda v: int(v * 0.35))
    shadow.paste((0, 0, 0, 255), (int(s * 0.02), int(s * 0.04)), a)
    shadow = shadow.filter(ImageFilter.GaussianBlur(s * 0.03))
    out = Image.alpha_composite(shadow, rim)
    return Image.alpha_composite(out, body), (pad, pad)


def blend(frame: np.ndarray, rgba: np.ndarray, x: int, y: int) -> None:
    H, W = frame.shape[:2]
    h, w = rgba.shape[:2]
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x0 >= x1 or y0 >= y1:
        return
    patch = rgba[y0 - y:y1 - y, x0 - x:x1 - x].astype(np.float32)
    a = patch[..., 3:4] / 255.0
    roi = frame[y0:y1, x0:x1].astype(np.float32)
    frame[y0:y1, x0:x1] = (roi * (1 - a) + patch[..., :3] * a).astype(np.uint8)


def ripple(r: float, alpha: float) -> np.ndarray:
    n = int(2 * r + 12)
    im = Image.new("RGBA", (n * 4, n * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c, R = n * 2, r * 4
    d.ellipse([c - R, c - R, c + R, c + R], fill=RIPPLE_RGB + (int(95 * alpha),),
              outline=RIPPLE_RGB + (int(240 * alpha),), width=20)
    return np.asarray(im.resize((n, n), Image.LANCZOS))


def subtitle(text: str, W: int) -> np.ndarray:
    font = ImageFont.truetype(FONT, 40)
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if font.getlength(trial) > W * 0.72 and cur:
            lines.append(cur)
            cur = w
        else:
            cur = trial
    lines.append(cur)
    lh, padx, pady = 52, 30, 16
    tw = int(max(font.getlength(l) for l in lines))
    im = Image.new("RGBA", (tw + 2 * padx, lh * len(lines) + 2 * pady), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=14, fill=(16, 22, 32, 205))
    for k, l in enumerate(lines):
        d.text(((im.width - font.getlength(l)) / 2, pady + k * lh + 4), l, font=font, fill=(255, 255, 255, 255))
    return np.asarray(im)


def vtt_time(s: float) -> str:
    ms = round(s * 1000)  # integer milliseconds, so 59.9996 never prints as 00:00:60.000
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}"


# ---------------------------------------------------------------- main

def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--take", type=Path, required=True)
    ap.add_argument("--narration", type=Path, required=True)
    ap.add_argument("--audio", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--burn", action="store_true", help="also burn captions into the pixels (off by default)")
    ap.add_argument("--crf", type=int, default=24)
    a = ap.parse_args()
    nar = json.loads(a.narration.read_text())
    man = json.loads((a.audio / "manifest.json").read_text())
    ev = json.loads((a.take / "events.json").read_text())
    scr = ev["screen"]
    SW, SH, SC = scr["width"], scr["height"], scr["scale"]
    OW, OH, FPS = nar["output"]["width"], nar["output"]["height"], nar["output"]["fps"]
    mov = a.take / "take.mov"

    # Scenes: the background is the take's own screenshot from just before the first scene.
    scene_imgs, scene_lines = {}, {"take": []}
    shots = sorted((a.take / "shots").glob("*.png"))
    bg = next((p for p in shots if "keep_open" in p.name), shots[-1])
    for name, spec in nar.get("scenes", {}).items():
        scene_imgs[name], scene_lines[name] = build_scene(spec, a.take, bg, a.narration.parent)

    small = change_series(mov)
    segs, glides, cams, clicks, voice, cues, total = build(nar, man, ev["events"], small, SW, scene_lines)
    start_pt = tuple(next(e["at"] for e in ev["events"] if e["kind"] == "mark"))
    print(f"timeline {total:.2f}s, {len(clicks)} clicks, {len(cues)} cues")

    sr = 24000
    track = np.zeros(int((total + 0.5) * sr), np.float32)
    for v0, bid in voice:
        x, sr = sf.read(a.audio / man["beats"][bid]["file"], dtype="float32")
        i = int(v0 * sr)
        track[i:i + len(x)] += x[:len(track) - i]
    wav = a.out.with_suffix(".narration.wav")
    sf.write(wav, track, sr)

    vtt = ["WEBVTT", ""]
    for k, (s, e, text) in enumerate(cues, 1):
        vtt += [str(k), f"{vtt_time(s)} --> {vtt_time(e)}", text, ""]

    sprite, tip = cursor_sprite()
    sprite_cache: dict[int, tuple] = {}
    subs = [(s, e, subtitle(text, OW)) for s, e, text in cues] if a.burn else []

    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(mov), "-vf", f"fps={SRC_FPS}",
                            "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    FW, FH = SW * SC, SH * SC
    fsize = FW * FH * 3
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                            "-s", f"{OW}x{OH}", "-r", str(FPS), "-i", "-", "-i", str(wav),
                            "-c:v", "libx264", "-preset", "slow", "-crf", str(a.crf), "-pix_fmt", "yuv420p",
                            "-tune", "stillimage", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                            "-c:a", "aac", "-b:a", "128k", "-ar", "48000",
                            "-movflags", "+faststart", "-shortest", str(a.out)], stdin=subprocess.PIPE)
    masks = list(nar.get("mask", []))
    if nar.get("auto_mask_recording_indicators"):
        # Measure on a frame a few seconds in: the indicators appear after capture starts.
        raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", "3", "-i", str(mov), "-frames:v", "1",
                              "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
        masks += recording_indicator_masks(np.frombuffer(raw, np.uint8).reshape(SH * SC, SW * SC, 3), SC)
    print("masks:", [[int(v) for v in m["box"]] for m in masks])
    cur, cur_i = None, -1
    last_src, last_view, fade = None, None, None
    for n in range(int(round(total * FPS))):
        t = n / FPS
        sg = seg_at(segs, t)
        if sg.src == "take":
            want = max(0, int(round(src_time(sg, t) * SRC_FPS)))
            while cur_i < want:
                buf = dec.stdout.read(fsize)
                if len(buf) < fsize:
                    break
                cur = np.frombuffer(buf, np.uint8).reshape(FH, FW, 3).copy()
                cur_i += 1
                for m in masks:
                    x0, y0, x1, y1 = [v * SC for v in m["box"]]
                    fx, fy = m["from"][0] * SC, m["from"][1] * SC
                    cur[y0:y1, x0:x1] = cur[fy:fy + (y1 - y0), fx:fx + (x1 - x0)]
            base = cur
        else:
            base = scene_imgs[sg.src]
        if last_src is not None and sg.src != last_src:
            fade = (t, last_view)
        last_src = sg.src

        z, f = camera(cams, t)
        vw, vh = SW / z, SH / z
        ox = min(max(f[0] - vw / 2, 0), SW - vw)
        oy = min(max(f[1] - vh / 2, 0), SH - vh)
        k = OW / (vw * SC)
        if k < 1:
            small_src = cv2.resize(base, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
            M = np.float32([[1, 0, -ox * SC * k], [0, 1, -oy * SC * k]])
            frame = cv2.warpAffine(small_src, M, (OW, OH), flags=cv2.INTER_LINEAR)
        else:
            M = np.float32([[k, 0, -ox * SC * k], [0, k, -oy * SC * k]])
            frame = cv2.warpAffine(base, M, (OW, OH), flags=cv2.INTER_CUBIC)
        view = frame.copy()
        if fade and t - fade[0] < XFADE and fade[1] is not None:
            u = smooth((t - fade[0]) / XFADE)
            frame = cv2.addWeighted(fade[1], 1 - u, frame, u, 0)
        last_view = view
        to_out = lambda p: ((p[0] - ox) * OW / vw, (p[1] - oy) * OH / vh)

        for c in clicks:
            u = (t - c) / 0.55
            if 0 <= u <= 1:
                r = (16 + 52 * smooth(u)) * (0.8 + 0.2 * z)
                im = ripple(r, 1 - u)
                px, py = to_out(cursor_at(glides, c, start_pt))
                blend(frame, im, int(px - im.shape[1] / 2), int(py - im.shape[0] / 2))

        p = to_out(cursor_at(glides, t, start_pt))
        size = 34 * (1 + (z - 1) * 0.6)
        for c in clicks:
            if 0 <= t - c < 0.16:
                size *= 0.86
        key = int(size * 2)
        if key not in sprite_cache:
            hh = int(sprite.height * key / 2 / (sprite.height * 0.8))
            im = sprite.resize((int(sprite.width * hh / sprite.height), hh), Image.LANCZOS)
            sprite_cache[key] = (np.asarray(im), tip[0] * hh / sprite.height, tip[1] * hh / sprite.height)
        im, tx, ty = sprite_cache[key]
        blend(frame, im, int(p[0] - tx), int(p[1] - ty))

        for s, e, im in subs:
            if s - 0.12 <= t <= e + 0.12:
                alpha = min(1.0, (t - s + 0.12) / 0.15, (e + 0.12 - t) / 0.15)
                im2 = im.copy()
                im2[..., 3] = (im2[..., 3] * alpha).astype(np.uint8)
                blend(frame, im2, (OW - im.shape[1]) // 2, OH - im.shape[0] - 48)
        enc.stdin.write(frame.tobytes())
    enc.stdin.close()
    if enc.wait() != 0:
        raise SystemExit("encoder failed; no VTT written")
    dec.kill()
    wav.unlink()
    a.out.with_suffix(".vtt").write_text("\n".join(vtt))  # only once the video exists
    print(f"wrote {a.out} ({a.out.stat().st_size / 1e6:.1f} MB, {total:.1f} s) and {a.out.with_suffix('.vtt')}")


if __name__ == "__main__":
    main()
