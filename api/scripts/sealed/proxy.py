#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["tinfoil[openai]==0.16.1", "httpx"]
# ///
"""Local, fail-closed OpenAI-compatible transport for BayLeaf Sealed.

The process is intentionally boring: any OpenAI-compatible client talks JSON
to localhost, while the SDK verifies the enclave and performs EHBP locally.
BayLeaf sees encrypted bodies, the caller's credential and request metadata.
"""

import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

import httpx
from tinfoil import OpenAIClient
from client import decisions, mount, router

BASE = mount(os.environ.get("BAYLEAF_SEALED_URL", "https://api.bayleaf.dev/sealed"))
KEY = os.environ.get("BAYLEAF_API_KEY")
HOST = os.environ.get("BAYLEAF_SEALED_BIND", "127.0.0.1")
PORT = int(os.environ.get("BAYLEAF_SEALED_PORT", "3310"))

if not KEY:
    raise SystemExit("BAYLEAF_API_KEY is required (use an sk-bayleaf- key or Campus Pass)")


def bayleaf_headers() -> dict[str, str]:
    return {"Authorization": f"Bearer {KEY}"}


def models() -> dict:
    response = httpx.get(f"{BASE}/models", headers=bayleaf_headers(), timeout=30)
    response.raise_for_status()
    payload = response.json()
    return {"object": "list", "data": payload.get("data", [])}


# Verify before opening the local listener. This is deliberately separate from
# the first completion so a misconfigured client cannot look healthy in the UI.
connection = router(BASE)
client = OpenAIClient(connection, api_key=KEY)


class Handler(BaseHTTPRequestHandler):
    server_version = "BayLeaf-Sealed-Proxy/1"

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if urlparse(self.path).path == "/v1/models":
            try:
                self.send_json(200, models())
            except Exception as exc:
                self.send_json(502, {"error": {"message": f"Sealed model discovery failed: {exc}"}})
            return
        self.send_json(404, {"error": {"message": "Not found"}})

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path not in ("/v1/chat/completions", "/v1/decisions"):
            self.send_json(404, {"error": {"message": "Only chat completions and decisions are supported"}})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            request = json.loads(self.rfile.read(length))
            if path == "/v1/decisions":
                # Tinfoil's native decision schema; no streaming.
                self.send_json(200, decisions(connection, KEY, request).json())
                return
            # JSON fields must never become transport headers or query params.
            if {"extra_headers", "extra_query", "extra_body", "timeout"}.intersection(request):
                raise ValueError("Unsupported client option")
            response = client.chat.completions.create(**request)
            if request.get("stream"):
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Connection", "close")
                self.end_headers()
                for event in response:
                    self.wfile.write(f"data: {event.model_dump_json()}\n\n".encode())
                    self.wfile.flush()
                self.wfile.write(b"data: [DONE]\n\n")
                self.wfile.flush()
                self.close_connection = True
                return
            self.send_json(200, response.model_dump())
        except Exception as exc:
            self.send_json(502, {"error": {"message": f"Sealed inference failed: {exc}"}})

    def log_message(self, fmt: str, *args: object) -> None:
        print(fmt % args, file=sys.stderr)


if __name__ == "__main__":
    print(f"BayLeaf Sealed verified proxy: http://{HOST}:{PORT}/v1", file=sys.stderr)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
