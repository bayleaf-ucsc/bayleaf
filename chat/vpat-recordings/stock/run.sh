#!/bin/sh
# Start a disposable stock Open WebUI with a scripted model and run repro.mjs.
#   ./run.sh v0.14.1      ./run.sh dev
# Nothing here touches BayLeaf: fresh container, no volume, no real credentials.
# The instance has an administrator, so it is kept off the network: published
# on loopback only, with a password made up for this run and never written down.
set -eu
TAG="${1:?image tag, for example v0.14.1 or dev}"
PORT="${PORT:-3101}"
MOCK_PORT="${MOCK_PORT:-8799}"
cd "$(dirname "$0")"

STOCK_ADMIN_PASSWORD="$(openssl rand -hex 24)"
export STOCK_ADMIN_PASSWORD
NAME="owui-stock-$(printf '%s' "$TAG" | tr -c 'a-zA-Z0-9' '-')-$$-$(openssl rand -hex 3)"

MOCK=""
CONTAINER=""
cleanup() {
  [ -n "$MOCK" ] && kill "$MOCK" 2>/dev/null || true
  # Only the container this invocation started, by its id.
  [ -n "$CONTAINER" ] && docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

python3 mock_llm.py "$MOCK_PORT" 2>/dev/null &
MOCK=$!

# A fixed name could collide with, and a blanket "docker rm -f" could remove,
# someone else's container. A fresh name fails loudly instead if it exists.
CONTAINER="$(docker run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" \
  -e OPENAI_API_BASE_URL="http://host.docker.internal:$MOCK_PORT/v1" -e OPENAI_API_KEY=synthetic \
  -e ENABLE_OLLAMA_API=false -e DEFAULT_MODELS=synthetic \
  "ghcr.io/open-webui/open-webui:$TAG")"

i=0
until curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; do
  i=$((i + 1)); [ "$i" -gt 120 ] && { echo "instance did not start" >&2; exit 1; }
  sleep 2
done
docker inspect --format '{{.Image}} {{index .Config.Labels "org.opencontainers.image.revision"}}' "$CONTAINER"
docker port "$CONTAINER"
STATUS=0
ORIGIN="http://127.0.0.1:$PORT" LABEL="$TAG" A11Y_MODE=0 node repro.mjs || STATUS=1
ORIGIN="http://127.0.0.1:$PORT" LABEL="$TAG" A11Y_MODE=1 node repro.mjs || STATUS=1
exit "$STATUS"
