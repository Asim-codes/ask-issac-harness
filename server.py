"""Local server for the ontology harness.

Serves this folder and proxies POST /api/chat to OpenRouter, reading the key
from .env on every request so the key never reaches the browser.

    python3 server.py            # http://localhost:8765
    python3 server.py --port 9000
"""

import argparse
import json
import os
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

import data_store

ROOT = os.path.dirname(os.path.abspath(__file__))
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"


def data_status():
    # The clean base is already in the repo. Questions and the Data view read it
    # through data/mapping.json; there is no separate upload.
    base = os.path.join(ROOT, "A_clean_base")
    if not os.path.isdir(base):
        return {"has_pack": False, "path": "A_clean_base", "label": ""}
    return {"has_pack": True, "path": "A_clean_base", "label": "A_clean_base"}


def chat_model(model):
    # ":batch" variants are rejected by chat/completions; the base id is the same model.
    return model[: -len(":batch")] if model.endswith(":batch") else model


def load_env():
    env = {}
    path = os.path.join(ROOT, ".env")
    if os.path.exists(path):
        with open(path) as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                env[k.strip()] = v.strip().strip('"').strip("'")
    return {
        "key": env.get("OPENROUTER_API_KEY") or os.environ.get("OPENROUTER_API_KEY", ""),
        "model": chat_model(env.get("OPENROUTER_MODEL") or os.environ.get("OPENROUTER_MODEL", "")),
    }


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, status, payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _query(self):
        return parse_qs(urlsplit(self.path).query)

    def _read_json(self):
        try:
            return json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        except json.JSONDecodeError:
            return None

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self.send_response(302)
            self.send_header("Location", "/harness.html")
            self.end_headers()
            return
        route = urlsplit(self.path).path
        if route == "/api/config":
            env = load_env()
            self.send_json(200, {"has_key": bool(env["key"]), "default_model": env["model"]})
            return
        if route == "/api/data/status":
            self.send_json(200, data_status())
            return
        if route in ("/api/data/node", "/api/data/context", "/api/questions"):
            self._serve_data(route)
            return
        if os.path.basename(unquote(urlsplit(self.path).path)) == ".env":
            self.send_error(404)
            return
        super().do_GET()

    def _serve_data(self, route):
        try:
            query = self._query()
            limit = (query.get("limit") or [None])[0]
            if route == "/api/data/node":
                type_id = (query.get("id") or [""])[0]
                if not type_id:
                    self.send_json(400, {"error": "Missing id."})
                    return
                self.send_json(200, data_store.node(type_id, limit))
                return
            if route == "/api/data/context":
                self.send_json(200, data_store.context(limit))
                return
            self.send_json(200, data_store.questions())
        except (OSError, KeyError, json.JSONDecodeError) as e:
            self.send_json(500, {"error": str(e)})

    def do_POST(self):
        route = urlsplit(self.path).path
        if route == "/api/data/slice":
            body = self._read_json()
            if body is None:
                self.send_json(400, {"error": "Request body is not JSON."})
                return
            try:
                self.send_json(200, data_store.slice_rows(
                    types=body.get("types") or [],
                    files=body.get("files") or [],
                    sheets=body.get("sheets") or [],
                    mode="ontology" if body.get("mode") == "ontology" else "data",
                    limit=body.get("limit") or 6,
                    prefer=body.get("prefer") or [],
                ))
            except (OSError, KeyError, json.JSONDecodeError) as e:
                self.send_json(500, {"error": str(e)})
            return
        if route != "/api/chat":
            self.send_error(404)
            return
        env = load_env()
        if not env["key"]:
            self.send_json(400, {"error": {"message": "No OPENROUTER_API_KEY in .env next to server.py."}})
            return
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        except json.JSONDecodeError:
            self.send_json(400, {"error": {"message": "Request body is not JSON."}})
            return
        body["model"] = chat_model(body.get("model") or env["model"])
        if not body["model"]:
            self.send_json(400, {"error": {"message": "No model id: type one in the page or set OPENROUTER_MODEL in .env."}})
            return

        req = urllib.request.Request(
            OPENROUTER_URL,
            data=json.dumps(body).encode(),
            headers={
                "Authorization": f"Bearer {env['key']}",
                "Content-Type": "application/json",
                "HTTP-Referer": "http://localhost",
                "X-Title": "Ask ISSAC harness",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                self.send_json(resp.status, json.loads(resp.read()))
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                payload = json.loads(raw)
            except json.JSONDecodeError:
                payload = {"error": {"message": raw.decode(errors="replace")[:500]}}
            self.send_json(e.code, payload)
        except urllib.error.URLError as e:
            self.send_json(502, {"error": {"message": f"Could not reach OpenRouter: {e.reason}"}})


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    env = load_env()
    print(f"Serving {ROOT} on http://localhost:{args.port}/harness.html")
    print("OpenRouter key:", "found in .env" if env["key"] else "missing (add OPENROUTER_API_KEY to .env)")
    ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
