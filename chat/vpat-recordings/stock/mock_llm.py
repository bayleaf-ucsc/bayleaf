#!/usr/bin/env python3
"""A scripted OpenAI-compatible endpoint for reproducing interface defects on a
stock Open WebUI. No model, no network, no credentials: answers are fixed text
streamed word by word, so a reproduction depends only on Open WebUI itself.

    python3 mock_llm.py 8799

Behavior is chosen by the last user message:
  contains "LONG"  -> about 300 words, slowly (time to reach Stop)
  contains "TOOL"  -> two calls to the synthetic tool when offered, then a short answer
  otherwise        -> heading, list, table, code block, four sentences
"""
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

STRUCTURED = (
    "## Synthetic check\n\n- First bulleted item\n- Second bulleted item\n\n"
    "| Column A | Column B |\n| --- | --- |\n| Row 1, cell 1 | Row 1, cell 2 |\n| Row 2, cell 1 | Row 2, cell 2 |\n\n"
    "```python\nprint(\"hello, tide pools\")\n```\n\n"
    "Tide pools are rocky depressions along the coast. They fill with seawater at high tide. "
    "They become isolated as the water recedes. The organisms living there tolerate dramatic swings."
)
LONG = " ".join(["Tide pools reward stillness and patience."] * 50)
AFTER_TOOL = "The synthetic tool returned its fixed value. This answer follows one tool call."


def pieces(text):
    """Split into word-sized chunks, keeping whitespace, like a tokenizer would."""
    out, word = [], ""
    for ch in text:
        word += ch
        if ch in " \n":
            out.append(word)
            word = ""
    if word:
        out.append(word)
    return out


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def _json(self, payload):
        body = json.dumps(payload).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._json({"object": "list", "data": [{"id": "synthetic", "object": "model", "owned_by": "mock"}]})

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        messages = request.get("messages", [])
        users = [m for m in messages if m.get("role") == "user"]
        last = users[-1]["content"] if users else ""
        if isinstance(last, list):
            last = " ".join(part.get("text", "") for part in last)
        tools = request.get("tools") or []
        had_tool = any(m.get("role") == "tool" for m in messages)
        sys.stderr.write(json.dumps({"stream": bool(request.get("stream")), "tools": len(tools), "had_tool": had_tool}) + "\n")

        if not request.get("stream"):
            # Background tasks (titles, tags, follow-ups) arrive unstreamed.
            self._json({"id": "mock", "object": "chat.completion", "model": "synthetic", "choices": [
                {"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": '{"title": "Synthetic chat", "tags": [], "follow_ups": []}'}}]})
            return

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Transfer-Encoding", "chunked")
        self.end_headers()

        def send(delta, finish=None):
            data = json.dumps({"id": "mock", "object": "chat.completion.chunk", "model": "synthetic",
                               "choices": [{"index": 0, "delta": delta, "finish_reason": finish}]})
            chunk = f"data: {data}\n\n".encode()
            self.wfile.write(f"{len(chunk):x}\r\n".encode() + chunk + b"\r\n")
            self.wfile.flush()

        try:
            if "TOOL" in last and tools and not had_tool:
                names = [tool["function"]["name"] for tool in tools]
                name = next((n for n in names if "synthetic" in n), names[-1])
                # Two calls: Open WebUI groups consecutive calls under one summary row.
                send({"role": "assistant", "tool_calls": [
                    {"index": i, "id": f"call_synthetic_{i}", "type": "function", "function": {"name": name, "arguments": "{}"}}
                    for i in range(2)]})
                send({}, "tool_calls")
            else:
                text, delay = (LONG, 0.06) if "LONG" in last else (AFTER_TOOL, 0.02) if had_tool else (STRUCTURED, 0.02)
                send({"role": "assistant", "content": ""})
                for piece in pieces(text):
                    send({"content": piece})
                    time.sleep(delay)
                send({}, "stop")
            done = b"data: [DONE]\n\n"
            self.wfile.write(f"{len(done):x}\r\n".encode() + done + b"\r\n0\r\n\r\n")
            self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass  # the client pressed Stop


if __name__ == "__main__":
    # Loopback only. Docker Desktop reaches it through host.docker.internal.
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8799), Handler).serve_forever()
