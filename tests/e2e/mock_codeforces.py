"""A small stand-in for Codeforces, served on this machine only.

It has the same element names that cfast/extension/page.js reads, and none of the
content. Tests change its behaviour through the attributes of Site.
"""

import re
import ssl
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

STYLE = """
body{font:17px/1.55 Georgia,serif;max-width:760px;margin:0 auto;padding:22px 30px;color:#1c1917;background:#fff}
nav{font:600 13px system-ui;color:#57534e;border-bottom:2px solid #e7e5e4;padding-bottom:12px;margin-bottom:20px}
.header{text-align:center;margin-bottom:18px}.title{font:600 24px system-ui}.header div:not(.title){font-size:15px}
.property-title{display:inline}.property-title:after{content:": "}.section-title{font:600 17px system-ui}
.input,.output{border:1px solid #a8a29e;margin-top:-1px}
.input .title,.output .title{font:600 14px system-ui;padding:4px 10px;border-bottom:1px solid #a8a29e}
pre{margin:0;padding:6px 10px;background:#f5f5f4;font:15px/1.4 monospace}
table{width:100%;border-collapse:collapse;font:15px system-ui}td,th{border:1px solid #d6d3d1;padding:8px}
.verdict-accepted{color:#15803d;font-weight:700}textarea{width:100%;height:280px;font:14px monospace}
"""


def page(title, body):
    return (f'<!doctype html><meta charset="utf-8"><title>{title}</title><style>{STYLE}</style>'
            f"<nav>Local practice page (stand-in for Codeforces)</nav>{body}")


def problem(index="A", name="Pair Sums", extra=""):
    return page(f"Problem {index}", f"""<div class="problem-statement"><div class="header">
<div class="title">{index}. {name}</div>
<div class="time-limit"><div class="property-title">time limit per test</div>1.5 seconds</div>
<div class="memory-limit"><div class="property-title">memory limit per test</div>256 megabytes</div>
<div class="input-file input-standard"><div class="property-title">input</div>standard input</div>
<div class="output-file output-standard"><div class="property-title">output</div>standard output</div></div>
<p>You are given <i>t</i> pairs of integers. For each pair <i>a</i> and <i>b</i>, print their sum.</p>{extra}
<div class="sample-tests"><div class="section-title">Examples</div><div class="sample-test">
<div class="input"><div class="title">Input</div><pre><div class="test-example-line test-example-line-even">2</div>\
<div class="test-example-line test-example-line-odd">2 3</div>\
<div class="test-example-line test-example-line-odd">10 -4</div></pre></div>
<div class="output"><div class="title">Output</div><pre>
5
6
</pre></div>
<div class="input"><div class="title">Input</div><pre>1<br/>2000000000 2000000000<br/></pre></div>
<div class="output"><div class="title">Output</div><pre>4000000000
</pre></div></div></div></div>""")


CONTEST = page("Contest", """<table class="problems"><tr><th>#</th><th>Name</th></tr>
<tr><td class="id"><a href="/contest/9001/problem/A"> A </a></td><td><a href="/contest/9001/problem/A">Pair Sums</a></td></tr>
<tr><td class="id"><a href="/contest/9001/problem/B"> B </a></td><td><a href="/contest/9001/problem/B">More Sums</a></td></tr>
</table><p>Elsewhere: <a href="/contest/8000/problem/C">another contest</a></p>""")


def submit_form(human, error=""):
    check = '<input type="hidden" name="cf-turnstile-response">' if human else ""
    return page("Submit", f"""<form class="submit-form" method="post"><p><select name="submittedProblemIndex">
<option value="">Choose</option><option value="A">A - Pair Sums</option></select>
<select name="programTypeId"><option value="54">GNU G++17 7.3.2</option>
<option value="89">GNU G++20 13.2 (64 bit, winlibs)</option>
<option value="91">GNU G++23 14.2 (64 bit, msys2)</option></select></p>
<textarea id="sourceCodeTextarea" name="source"></textarea><span class="error">{error}</span>{check}
<input class="submit" type="submit" value="Submit"></form>""")


# The newest row starts out running, then changes live like the real page.
SUBMISSIONS = page("My submissions", """<table class="status-frame-datatable">
<tr><th>#</th><th>Problem</th><th>Verdict</th><th>Time</th><th>Memory</th></tr>
<tr data-submission-id="1002"><td>1002</td><td><a href="/contest/9001/problem/A">A - Pair Sums</a></td>
<td class="status-verdict-cell" waiting="true">Running on test 3</td>
<td class="time-consumed-cell">15 ms</td><td class="memory-consumed-cell">0 KB</td></tr>
<tr data-submission-id="1001"><td>1001</td><td><a href="/contest/9001/problem/A">A - Pair Sums</a></td>
<td class="status-verdict-cell" waiting="false"><span class="verdict-rejected">Wrong answer on test 1</span></td>
<td class="time-consumed-cell">0 ms</td><td class="memory-consumed-cell">0 KB</td></tr></table>
<script>setTimeout(() => { const cell = document.querySelector(".status-verdict-cell");
cell.innerHTML = '<span class="verdict-accepted">Accepted</span>'; cell.setAttribute("waiting", "false"); }, 1200)</script>""")


class Site:
    def __init__(self, folder):
        self.logged_in = True
        self.human_check = False      # the submit form waits for a human
        self.browser_check = False    # every page is a "Just a moment..." page
        self.rejection = ""           # error shown instead of accepting code
        self.posts = []               # every submitted form
        self.certificate, key = folder / "cert.pem", folder / "key.pem"
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
                        "-subj", "/CN=codeforces.com", "-addext", "subjectAltName=DNS:codeforces.com",
                        "-keyout", str(key), "-out", str(self.certificate)], check=True, capture_output=True)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(self.certificate, key)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), self.handler())
        self.server.daemon_threads = True
        # Handshake in each connection's own thread: browsers open spare ones.
        self.server.socket = context.wrap_socket(self.server.socket, server_side=True, do_handshake_on_connect=False)
        self.port = self.server.server_port
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()
        self.server.server_close()

    def answer(self, method, path, form):
        """Returns HTML, or a path starting with / to redirect to."""
        if self.browser_check:
            return "<title>Just a moment...</title>"
        if path == "/enter":
            return page("Login", "Login")
        if path.endswith("/submit"):
            if not self.logged_in:
                return "/enter"
            if method == "GET":
                return submit_form(self.human_check)
            self.posts.append(form)
            return submit_form(False, self.rejection) if self.rejection else "/contest/9001/my"
        if path == "/contest/9001/my":
            return SUBMISSIONS
        if path == "/contest/9001":
            return CONTEST
        if match := re.fullmatch(r"/(?:contest/9001/problem|problemset/problem/9001)/([ABI])", path):
            return {"A": problem(), "B": problem("B", "More Sums"),
                    "I": problem("I", "Guess", '<div class="section-title">Interaction</div>')}[match[1]]
        return page("Codeforces", "Nothing here")

    def handler(site):  # noqa: N805
        class Handler(BaseHTTPRequestHandler):
            def handle_request(self):
                body = self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode()
                form = {key: values[0] for key, values in parse_qs(body, keep_blank_values=True).items()}
                answer = site.answer(self.command, urlsplit(self.path).path, form)
                redirect = answer.startswith("/")
                self.send_response(302 if redirect else 200)
                if redirect:
                    self.send_header("Location", answer)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                if not redirect:
                    self.wfile.write(answer.encode())

            do_GET = do_POST = handle_request

            def log_message(self, *_):
                pass

            def handle(self):
                try:
                    super().handle()
                except OSError:
                    pass  # The browser closed a connection it did not need.
        return Handler
