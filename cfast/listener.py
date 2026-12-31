"""Receive samples from Competitive Companion, for browsers without the cfast extension."""

import json
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from cfast import store
from cfast.errors import CfastError
from cfast.problems import Problem
from cfast.terminal import say

MAX_BODY = 8 * 1024 * 1024


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def do_POST(self):
        response = {"saved": False}
        try:
            problem = Problem.from_payload(json.loads(self.read_body()))
            store.save(problem)
            response = {"saved": True, "problem": problem.pid}
            say(f"saved {len(problem.samples)} tests for {problem.pid} ({problem.name})")
        except (CfastError, ValueError, OSError) as error:
            response["error"] = str(error)
            say(f"skipped: {error}")
        self.reply(response)

    def read_body(self):
        self.connection.settimeout(3)
        lengths = self.headers.get_all("Content-Length", [])
        if len(lengths) != 1 or not re.fullmatch(r"[0-9]+", lengths[0]):
            raise CfastError("missing or invalid Content-Length")
        length = int(lengths[0])
        if not 0 < length <= MAX_BODY or self.headers.get("Transfer-Encoding"):
            raise CfastError("unsupported framing or payload exceeds 8 MiB")
        body = self.rfile.read(length)
        if len(body) != length:
            raise CfastError("incomplete request body")
        return body

    def reply(self, response):
        raw = (json.dumps(response) + "\n").encode()
        try:
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError):
            pass
        self.close_connection = True

    def log_message(self, *_):
        pass


def serve(port):
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        say(f"listening on http://127.0.0.1:{server.server_port} ...")
        server.serve_forever()
    return 0
