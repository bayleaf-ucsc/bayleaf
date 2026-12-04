#!/bin/sh
# Publish a rendered walkthrough to https://api.bayleaf.dev/openchamber.
#   publish.sh TAKE_DIR [--no-deploy]
# 1. checks out/build.json: the render came from this take and today's
#    narration.json, and the files are unchanged since build.sh made them
# 2. cuts the poster at manifest.json's poster_at_s and OCR-scans the poster and
#    one frame per second for an email address or IPv4 address (stops if found)
# 3. names the three files by content: openchamber/connect-bayleaf-<12 hex of
#    sha256(mp4 + vtt + jpg)>, uploads them to R2 bucket bayleaf-docs-media and
#    reads each back to compare
# 4. writes manifest.json (hashes, voice seeds, transcript, previous key), the
#    VTT copy and OPENCHAMBER_VIDEO in api/src/constants.ts
# 5. runs tsc and test:docs, then deploys the API (unless --no-deploy)
# Uploads come before the deploy, so the live page never names a missing object.
# It never deletes anything: see the playbook for retiring the previous key.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
API=$(cd "$HERE/../.." && pwd)
WORK=${WALKTHROUGH_WORK:-$HOME/.local/state/bayleaf-ops/openchamber-walkthrough}
WORK=$(cd "$WORK" && pwd)
[ $# -ge 1 ] && [ $# -le 2 ] || { echo "usage: publish.sh TAKE_DIR [--no-deploy]" >&2; exit 2; }
DEPLOY=yes
if [ $# -eq 2 ]; then
  [ "$2" = "--no-deploy" ] || { echo "unknown option: $2" >&2; exit 2; }
  DEPLOY=no
fi
TAKE=$(cd "$1" && pwd)
OUT=$WORK/out/openchamber-connect-bayleaf
MP4=$OUT.mp4 VTT=$OUT.vtt JPG=$OUT.jpg
BUCKET=bayleaf-docs-media
OCR=$HERE/ocr
[ -x "$OCR" ] || swiftc -O "$HERE/ocr.swift" -o "$OCR"

python3 - "$HERE" "$TAKE" "$WORK" <<'PY'
import hashlib, json, sys
from pathlib import Path
here, take, work = map(Path, sys.argv[1:])
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
b = json.loads((work / "out" / "build.json").read_text())
out = work / "out" / "openchamber-connect-bayleaf.mp4"
now = {"take": str(take), "narration.json": sha(here / "narration.json"), "steps.json": sha(here / "steps.json"),
       "audio manifest": sha(work / "audio" / "manifest.json"), "mp4": sha(out), "vtt": sha(out.with_suffix(".vtt"))}
bad = [k for k in now if b.get(k) != now[k]]
if bad:
    sys.exit(f"render does not match out/build.json ({', '.join(bad)}); run build.sh for this take first")
PY

AT=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["poster_at_s"])' "$HERE/manifest.json")
ffmpeg -v error -y -ss "$AT" -i "$MP4" -frames:v 1 -vf scale=1280:720 -q:v 4 -update 1 "$JPG"

SCAN=$(mktemp -d)
ffmpeg -v error -i "$MP4" -vf fps=1 "$SCAN/%04d.png"
cp "$JPG" "$SCAN/poster.jpg"
for f in "$SCAN"/*; do
  if "$OCR" "$f" | grep -qE '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z.]{2,}|([0-9]{1,3}\.){3}[0-9]{1,3}'; then
    echo "privacy scan: $(basename "$f") shows an email or IP address; not publishing" >&2; exit 1
  fi
done
rm -rf "$SCAN"

STEM=$(cat "$MP4" "$VTT" "$JPG" | shasum -a 256 | cut -c1-12)
KEY=openchamber/connect-bayleaf-$STEM
# The key the live page serves now (not constants.ts, which a --no-deploy run may
# already have changed): the one to retire once this render plays live.
OLD=$(curl -fsS https://api.bayleaf.dev/openchamber | sed -n 's|.*src="/media/\([^"]*\)\.mp4".*|\1|p' | head -n1)
[ -n "$OLD" ] || { echo "could not read the live video key from /openchamber" >&2; exit 1; }
echo "new key $KEY (live page serves $OLD)"

CHECK=$(mktemp -d)
for pair in "mp4 video/mp4" "vtt text/vtt" "jpg image/jpeg"; do
  set -- $pair
  (cd "$API" && npx wrangler r2 object put "$BUCKET/$KEY.$1" --file "$OUT.$1" --content-type "$2" --remote)
  (cd "$API" && npx wrangler r2 object get "$BUCKET/$KEY.$1" --file "$CHECK/x.$1" --remote)
  cmp "$OUT.$1" "$CHECK/x.$1" || { echo "R2 copy of $KEY.$1 differs" >&2; exit 1; }
done
rm -rf "$CHECK"

python3 - "$HERE" "$TAKE" "$WORK" "$KEY" "$OLD" "$MP4" "$VTT" "$JPG" "$API/src/constants.ts" <<'PY'
import hashlib, json, re, subprocess, sys
from pathlib import Path
here, take, work, key, old, mp4, vtt, jpg, constants = sys.argv[1:]
here, take, work = Path(here), Path(take), Path(work)
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
m = json.loads((here / "manifest.json").read_text())
nar = json.loads((here / "narration.json").read_text())
audio = json.loads((work / "audio" / "manifest.json").read_text())
dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4],
                           capture_output=True, text=True, check=True).stdout)
# Hashes only: the take and the host stills stay out of git (the stills show an unredacted email and IP).
m["sources"] = {"take.mov": sha(take / "take.mov"), "events.json": sha(take / "events.json"),
                **{f"host/{p.name}": sha(p) for p in sorted((take / "host").glob("*.jpg"))}}
m["voice"] = [{"beats": s["beats"], "seed": s["seed"], "similarity": s["similarity"]} for s in audio["sections"]]
# A re-run after deploying the same render keeps the earlier "previous" key: never the live one.
previous = old if old != key else m.get("published", {}).get("previous_r2_key")
m["published"] = {"r2_key": key, "previous_r2_key": previous, "duration_s": round(dur, 2),
                  **{ext: {"sha256": sha(p), "bytes": Path(p).stat().st_size} for ext, p in (("mp4", mp4), ("vtt", vtt), ("jpg", jpg))}}
beats = {b["id"]: b for b in nar["beats"]}
m["transcript"] = [" ".join(beats[i]["say"] for i in sec if beats[i].get("say")) for sec in nar["sections"]]
(here / "manifest.json").write_text(json.dumps(m, indent=1) + "\n")
(here / "openchamber-connect-bayleaf.vtt").write_bytes(Path(vtt).read_bytes())
c = Path(constants)
text, n = re.subn(r"export const OPENCHAMBER_VIDEO = '[^']+';", f"export const OPENCHAMBER_VIDEO = '{key}';", c.read_text())
if n != 1:
    sys.exit("could not find OPENCHAMBER_VIDEO in constants.ts")
c.write_text(text)
PY
(cd "$API" && npx tsc --noEmit && npm run test:docs)
[ "$DEPLOY" = no ] || (cd "$API" && npx wrangler deploy)
echo "Published $KEY. Retire the previous key only after it plays live (see the playbook)."
