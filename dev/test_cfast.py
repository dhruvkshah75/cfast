"""Tests for the command line tool. Run: python3 dev/test_cfast.py"""

import io
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRATCH = tempfile.TemporaryDirectory(prefix="cfast-test-")
os.environ["CFAST_HOME"] = str(Path(SCRATCH.name) / "home")
sys.path.insert(0, str(ROOT))
import bridge  # noqa: E402
import cf  # noqa: E402

HEAD = "#include <bits/stdc++.h>\nusing namespace std;\nint main(){int a,b;cin>>a>>b;"


def problem(pid="1A", tests=(("1 2\n", "3\n"),), **extra):
    return {"url": f"https://codeforces.com/contest/{pid[:-1]}/problem/{pid[-1]}", "name": "Sum",
            "timeLimit": 1000, "memoryLimit": 64,
            "tests": [{"input": i, "output": o} for i, o in tests], **extra}


class FakeBrowser:
    """Answers bridge requests the way the extension does."""

    def __init__(self, answer):
        self.answer, self.requests = answer, []
        bridge.SOCKETS.mkdir(parents=True, exist_ok=True)
        self.path = bridge.SOCKETS / "999999.sock"
        self.server = socket.socket(socket.AF_UNIX)

    def __enter__(self):
        self.server.bind(str(self.path))
        self.server.listen()
        threading.Thread(target=self.loop, daemon=True).start()
        return self

    def loop(self):
        while True:
            try:
                client, _ = self.server.accept()
            except OSError:
                return
            with client:
                request = json.loads(client.makefile().readline())
                self.requests.append(request)
                for reply in self.answer(request):
                    client.sendall(json.dumps(reply).encode() + b"\n")

    def __exit__(self, *_):
        self.server.shutdown(socket.SHUT_RDWR)
        self.server.close()
        self.path.unlink(missing_ok=True)


def found(data):
    return lambda request: [{"ok": True, "data": {"from": "from the open tab", "problem": data}}]


class Case(unittest.TestCase):
    def setUp(self):
        shutil.rmtree(cf.TESTS, ignore_errors=True)
        self.folder = Path(tempfile.mkdtemp(dir=SCRATCH.name))
        os.chdir(self.folder)

    def cfast(self, *args):
        """Run in a real process; returns (exit code, all output)."""
        done = subprocess.run([sys.executable, str(ROOT / "cf.py"), *args], capture_output=True, text=True)
        return done.returncode, done.stdout + done.stderr

    def write(self, body, name="1A.cpp", head=HEAD):
        Path(name).write_text(head + body + "}\n")


class Verdicts(Case):
    def check(self, body, code, text, *args, **extra):
        self.write(body)
        cf.save_payload(problem(**extra))
        status, output = self.cfast("1A", *args)
        self.assertIn(text, output)
        self.assertEqual(status, code, output)
        return output

    def test_ok(self):
        self.check("cout<<a+b<<endl;", 0, "test 1: OK")

    def test_whitespace_is_ignored(self):
        self.check('cout<<"\\n 3  \\n\\n";', 0, "PASSED: 1/1")

    def test_wrong_answer(self):
        output = self.check("cout<<a*b+7;", 1, "test 1: WA")
        self.assertIn("--input--\n1 2\n--got--\n9\n--expected--\n3", output)

    def test_missing_and_extra_tokens(self):
        self.check("", 1, "(no output)")
        self.check('cout<<"3 3";', 1, "WA")

    def test_eps(self):
        self.check('cout<<"3.0000001";', 1, "WA")
        self.check('cout<<"3.0000001";', 0, "OK", "--eps", "1e-6")

    def test_runtime_error(self):
        self.check('cerr<<"boom";return 7;', 1, "RE (exit 7)")
        self.check("abort();", 1, "RE (exit 134)")

    def test_cpu_limit(self):
        self.check("volatile long long x=0;while(1)x=x+1;", 1, "TLE")

    def test_stalled_program_is_killed(self):
        self.write("while(1)pause();", head="#include <unistd.h>\n#include <iostream>\nint main(){")
        cf.save_payload(problem())
        status, output = self.cfast("1A")
        self.assertIn("test 1: TLE (CPU unavailable", output)
        self.assertEqual(status, 1)

    def test_allocation_failure(self):
        output = self.check("vector<char> v(1LL<<30,1);cout<<v[a];", 1, "Allocation failed")
        self.assertIn("RE", output)

    def test_output_limit(self):
        self.check('while(1)cout<<"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\\n";', 1, "OLE")

    def test_memory_excludes_python(self):
        output = self.check("cout<<a+b;", 0, "OK")
        self.assertLess(float(output.split(" MiB peak RSS")[0].split()[-1]), 8)

    def test_debug_output_and_short_file_name(self):
        output = self.check('cerr<<__FILE__<<":"<<__LINE__;cout<<3;', 0, "--debug (stderr)--")
        self.assertIn("\n1A.cpp:3\n", output)

    def test_compile_error(self):
        self.check("nonsense", 1, "FAILED: compile error")

    def test_template_compiles(self):
        status, output = self.cfast("new", "1a")
        self.assertEqual(status, 0, output)
        cf.save_payload(problem(tests=(("0\n", ""),)))
        status, output = self.cfast()
        self.assertEqual(status, 0, output)


class Samples(Case):
    def test_browser_samples_run_and_are_not_saved(self):
        self.write("cout<<a+b;")
        with FakeBrowser(found(problem(tests=(("1 2", "3"), ("4 5", "9"))))) as browser:
            status, output = self.cfast("1a")
        self.assertEqual(status, 0, output)
        self.assertIn("samples: 2 from the open tab", output)
        self.assertIn("PASSED: 2/2", output)
        self.assertEqual(browser.requests[0]["pid"], "1A")
        self.assertFalse((cf.TESTS / "1A").exists())

    def test_custom_cases_run_with_browser_samples(self):
        self.write("cout<<a+b;")
        Path("i").write_text("5 5")
        Path("o").write_text("10")
        self.assertEqual(self.cfast("add", "1A", "--input", "i", "--output", "o")[0], 0)
        with FakeBrowser(found(problem())):
            status, output = self.cfast("1A")
        self.assertIn("test custom/1: OK", output)
        self.assertIn("PASSED: 2/2", output)
        status, output = self.cfast("1A")  # Without a browser, custom cases still run.
        self.assertIn("PASSED: 1/1", output)

    def test_saved_samples_are_used_before_opening_a_page(self):
        self.write("cout<<a+b;")
        cf.save_payload(problem())
        with FakeBrowser(lambda r: [{"ok": True, "data": None}]) as browser:
            self.assertEqual(self.cfast("1A")[0], 0)
        self.assertEqual([r["open"] for r in browser.requests], [False])

    def test_page_is_opened_when_nothing_else_has_samples(self):
        self.write("cout<<a+b;")
        data = {"from": "from Codeforces", "problem": problem()}
        with FakeBrowser(lambda r: [{"ok": True, "data": data if r["open"] else None}]):
            status, output = self.cfast("1A")
        self.assertEqual(status, 0, output)
        self.assertIn("opening 1A in your browser", output)

    def test_fetch_and_save(self):
        with FakeBrowser(found(problem())):
            status, output = self.cfast("fetch", "https://codeforces.com/problemset/problem/1/A")
            self.assertEqual(status, 0, output)
            self.assertFalse((cf.TESTS / "1A").exists())
            self.assertEqual(self.cfast("fetch", "1A", "--save")[0], 0)
        self.assertEqual((cf.TESTS / "1A/1.in").read_text(), "1 2\n")

    def test_wrong_problem_from_browser_is_refused(self):
        self.write("cout<<a+b;")
        with FakeBrowser(found(problem("2A"))):
            status, output = self.cfast("1A")
        self.assertEqual(status, 1)
        self.assertIn("returned 2A instead of 1A", output)

    def test_no_browser(self):
        self.write("cout<<a+b;")
        status, output = self.cfast("1A")
        self.assertEqual(status, 1)
        self.assertIn("cfast setup", output)

    def test_interactive_is_refused(self):
        self.write("cout<<a+b;")
        with FakeBrowser(found(problem(interactive=True))):
            self.assertIn("interactive", self.cfast("1A")[1])


class Submit(Case):
    ACCEPTED = {"verdict": "Accepted", "accepted": True, "time": "15 ms", "memory": "0 KB", "url": "https://x"}

    def answer(self, request):
        if request["op"] == "submit":
            return [{"progress": "submitted"}, {"ok": True, "data": self.ACCEPTED}]
        return found(problem())(request)

    def submit(self, body, *args):
        self.write(body)
        with FakeBrowser(self.answer) as browser:
            status, output = self.cfast("submit", "1A", *args)
        return status, output, [r for r in browser.requests if r["op"] == "submit"]

    def test_submits_the_tested_code(self):
        status, output, sent = self.submit("cout<<a+b;")
        self.assertEqual(status, 0, output)
        self.assertIn("Accepted (15 ms, 0 KB)", output)
        self.assertEqual(sent[0]["code"], Path("1A.cpp").read_text())
        self.assertEqual(sent[0]["language"], "G++20")

    def test_failing_samples_block_submission(self):
        status, output, sent = self.submit("cout<<0;")
        self.assertEqual((status, sent), (1, []))
        self.assertIn("not submitted", output)

    def test_force(self):
        status, _, sent = self.submit("cout<<0;", "--force", "--language", "G++23")
        self.assertEqual((status, sent[0]["language"]), (0, "G++23"))

    def test_browser_error_is_shown(self):
        self.write("cout<<a+b;")
        with FakeBrowser(lambda r: [{"ok": False, "error": "you are not logged in"}]):
            status, output = self.cfast("submit", "1A", "--force")
        self.assertEqual(status, 1)
        self.assertIn("you are not logged in", output)


class Ids(unittest.TestCase):
    def test_accepted_forms(self):
        for value, pid in {
            "1032d": "1032D", "1234B1": "1234B1", "GYM102001a": "gym102001A",
            "https://codeforces.com/contest/1032/problem/D": "1032D",
            "https://codeforces.com/gym/102001/problem/a": "gym102001A",
            "https://codeforces.com/problemset/problem/4/A?x=1": "4A",
        }.items():
            self.assertEqual(cf.problem_id(value), pid)

    def test_rejected(self):
        for value in ("", "D1032", "../1A", "1A/..", "https://evil.com/contest/1/problem/A", None):
            with self.assertRaises(cf.ToolError):
                cf.problem_id(value)


class Listener(Case):
    def test_companion_import_still_works(self):
        import http.client
        from http.server import ThreadingHTTPServer
        with ThreadingHTTPServer(("127.0.0.1", 0), cf.Handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            stdout, sys.stdout = sys.stdout, io.StringIO()
            try:
                connection = http.client.HTTPConnection("127.0.0.1", server.server_port)
                connection.request("POST", "/", json.dumps(problem()))
                reply = json.loads(connection.getresponse().read())
            finally:
                sys.stdout = stdout
                server.shutdown()
        self.assertEqual(reply, {"saved": True, "problem": "1A"})
        self.write("cout<<a+b;")
        self.assertEqual(self.cfast("1A")[0], 0)


if __name__ == "__main__":
    unittest.main()
