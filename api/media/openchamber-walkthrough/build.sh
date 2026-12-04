#!/bin/sh
# Rebuild the walkthrough from a recorded take: narration.json -> voice -> mp4 + vtt.
#   build.sh TAKE_DIR [--burn]
# Writes $WALKTHROUGH_WORK/out/openchamber-connect-bayleaf.{mp4,vtt}, the voice
# cache in $WALKTHROUGH_WORK/audio, and out/build.json, which binds the render to
# its take and narration so publish.sh cannot ship a mismatched pair. Nothing
# here lands in git except script.md. --burn also paints captions into the pixels.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=${WALKTHROUGH_WORK:-$HOME/.local/state/bayleaf-ops/openchamber-walkthrough}
mkdir -p "$WORK/out" "$WORK/audio"
WORK=$(cd "$WORK" && pwd)
[ $# -ge 1 ] && [ $# -le 2 ] || { echo "usage: build.sh TAKE_DIR [--burn]" >&2; exit 2; }
[ $# -eq 1 ] || [ "$2" = "--burn" ] || { echo "unknown option: $2" >&2; exit 2; }
TAKE=$(cd "$1" && pwd)
shift
OUT=$WORK/out/openchamber-connect-bayleaf.mp4
rm -f "$WORK/out/build.json"
uv run --script "$HERE/tts.py" --narration "$HERE/narration.json" --audio "$WORK/audio"
uv run --script "$HERE/render.py" --take "$TAKE" --narration "$HERE/narration.json" \
  --audio "$WORK/audio" --out "$OUT" "$@"
uv run --script "$HERE/script_md.py"
python3 - "$HERE" "$TAKE" "$WORK" "$OUT" <<'PY'
import hashlib, json, sys
from pathlib import Path
here, take, work, out = map(Path, sys.argv[1:])
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
(work / "out" / "build.json").write_text(json.dumps({
    "take": str(take), "narration.json": sha(here / "narration.json"), "steps.json": sha(here / "steps.json"),
    "audio manifest": sha(work / "audio" / "manifest.json"),
    "mp4": sha(out), "vtt": sha(out.with_suffix(".vtt"))}, indent=1))
PY
echo "built $OUT"
