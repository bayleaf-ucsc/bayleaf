#!/bin/sh
# Start a disposable stock Open WebUI with a scripted model and run repro.mjs.
#   ./run.sh v0.14.1      ./run.sh dev
# Nothing here touches BayLeaf: fresh container, no volume, no real credentials.
set -eu
TAG="${1:?image tag, for example v0.14.1 or dev}"
PORT="${PORT:-3101}"
MOCK_PORT="${MOCK_PORT:-8799}"
NAME="owui-stock-$(printf '%s' "$TAG" | tr -c 'a-zA-Z0-9' '-')"
cd "$(dirname "$0")"

python3 mock_llm.py "$MOCK_PORT" 2>"/tmp/mock-llm-$TAG.log" &
MOCK=$!
cleanup() { kill "$MOCK" 2>/dev/null || true; docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -p "$PORT:8080" \
  -e OPENAI_API_BASE_URL="http://host.docker.internal:$MOCK_PORT/v1" -e OPENAI_API_KEY=synthetic \
  -e ENABLE_OLLAMA_API=false -e DEFAULT_MODELS=synthetic \
  "ghcr.io/open-webui/open-webui:$TAG" >/dev/null

i=0
until curl -fsS "http://localhost:$PORT/health" >/dev/null 2>&1; do
  i=$((i + 1)); [ "$i" -gt 120 ] && { echo "instance did not start" >&2; exit 1; }
  sleep 2
done
docker inspect --format '{{.Image}} {{index .Config.Labels "org.opencontainers.image.revision"}}' "$NAME"
ORIGIN="http://localhost:$PORT" LABEL="$TAG" A11Y_MODE=0 node repro.mjs
ORIGIN="http://localhost:$PORT" LABEL="$TAG" A11Y_MODE=1 node repro.mjs
