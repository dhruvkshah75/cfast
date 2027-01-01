import base64
import contextlib
import hashlib
import http.client
import io
import json
import os
import signal
import sys
import threading
import time
import unittest
from http.server import ThreadingHTTPServer
from unittest import mock

from tests.support import ROOT, CfastCase, FakeBrowser, loaded, payload, save

from cfast import __version__, compiler, config, listener, runner, store
from cfast.browser import install
from cfast.commands import connect
from cfast.errors import CfastError, NotConnected


class Samples(CfastCase):
    def setUp(self):
        super().setUp()
        self.write("cout<<a+b;")

    def test_browser_samples_are_not_saved(self):
        with FakeBrowser(loaded(payload(tests=(("1 2", "3"), ("4 5", "9"))))) as browser:
            self.check(0, "1a", has=["samples: 2 from the open tab", "PASSED: 2/2"])
        self.assertEqual(browser.requests[0]["pid"], "1A")
        self.assertFalse((config.TESTS / "1A").exists())

    def test_custom_cases_run_with_browser_samples(self):
        (self.folder / "i").write_text("5 5")
        (self.folder / "o").write_text("10")
        self.check(0, "add", "1A", "--input", "i", "--output", "o", has="custom test 1")
        self.check(0, "add", "1A", "--input", "i", "--output", "o", has="custom test 1")  # A duplicate.
        with FakeBrowser(loaded(payload())):
            self.check(0, "1A", has=["test custom/1: OK", "PASSED: 2/2"])
        self.check(0, "1A", has="PASSED: 1/1")  # Without a browser, custom cases still run.

    def test_saved_samples_come_before_opening_a_page(self):
        save()
        with FakeBrowser(lambda request: [{"ok": True, "data": None}]) as browser:
            self.check(0, "1A")
        self.assertEqual([request["open"] for request in browser.requests], [False])

    def test_page_is_opened_when_nothing_else_has_samples(self):
        data = {"from": "from Codeforces", "problem": payload()}
        with FakeBrowser(lambda request: [{"ok": True, "data": data if request["open"] else None}]):
            self.check(0, "1A", has="opening 1A in your browser")

    def test_browser_trouble_falls_back_to_saved_samples(self):
        save()
        with FakeBrowser(lambda request: [{"ok": False, "error": "tab crashed"}]):
            self.check(0, "1A", has="warning: tab crashed; using saved tests")

    def test_fetch(self):
        with FakeBrowser(loaded(payload())):
            self.check(0, "fetch", "https://codeforces.com/problemset/problem/1/A", has="ready: Sum")
            self.assertFalse((config.TESTS / "1A").exists())
            self.check(0, "fetch", "1A", "--save", has="saved 1 tests")
        self.assertEqual((config.TESTS / "1A/1.in").read_text(), "1 2\n")

    def test_the_wrong_problem_is_refused(self):
        with FakeBrowser(loaded(payload("2A"))):
            self.check(1, "1A", has="returned 2A instead of 1A")

    def test_no_browser(self):
        self.check(1, "1A", has="cfast setup")

    def test_interactive_is_refused(self):
        with FakeBrowser(loaded(payload(interactive=True))):
            self.check(1, "1A", has="interactive")

    def test_damaged_saved_data(self):
        save()
        (config.TESTS / "1A/meta.json").write_text("{")
        self.check(1, "1A", has="damaged")


class Submit(CfastCase):
    ACCEPTED = {"verdict": "Accepted", "accepted": True, "time": "15 ms", "memory": "0 KB", "url": "https://x"}

    def submit(self, body, code, has, *args):
        def answer(request):
            if request["op"] == "submit":
                return [{"progress": "submitted"}, {"ok": True, "data": self.ACCEPTED}]
            return loaded(payload())(request)
        self.write(body)
        with FakeBrowser(answer) as browser:
            self.check(code, "submit", "1A", *args, has=has)
        return [request for request in browser.requests if request["op"] == "submit"]

    def test_sends_exactly_the_tested_code(self):
        [sent] = self.submit("cout<<a+b;", 0, "Accepted (15 ms, 0 KB)")
        self.assertEqual(sent["code"], (self.folder / "1A.cpp").read_text())
        self.assertEqual(sent["language"], "G++20")

    def test_failing_samples_block_it(self):
        self.assertEqual(self.submit("cout<<0;", 1, "not submitted"), [])

    def test_compile_errors_block_it(self):
        self.assertEqual(self.submit("oops", 1, "not submitted"), [])

    def test_force(self):
        [sent] = self.submit("cout<<0;", 0, "Accepted", "--force", "--language", "G++23")
        self.assertEqual(sent["language"], "G++23")

    def test_unusable_files(self):
        for content, message in ((b" \n", "is empty"), (b"\xff", "UTF-8"), (b"/" * 70000, "64 KiB")):
            (self.folder / "1A.cpp").write_bytes(content)
            self.check(1, "submit", "1A", "--force", has=message)

    def test_browser_errors_are_shown(self):
        self.write("cout<<a+b;")
        with FakeBrowser(lambda request: [{"ok": False, "error": "you are not logged in"}]):
            self.check(1, "submit", "1A", "--force", has="you are not logged in")


class Watch(CfastCase):
    def expect(self, process, text, seconds=20):
        """Read lines until one contains text."""
        lines = []
        timer = threading.Timer(seconds, process.kill)
        timer.start()
        try:
            for line in process.stdout:
                lines.append(line)
                if text in line:
                    return "".join(lines)
        finally:
            timer.cancel()
        self.fail(f"never printed {text!r}:\n{''.join(lines)}")

    def stop(self, process):
        process.send_signal(signal.SIGINT)
        output, _ = process.communicate(timeout=10)
        self.assertIn("stopped watching", output)
        self.assertEqual(process.returncode, 0)

    def test_one_file(self):
        save()
        self.write("cout<<0;")
        process = self.start("watch", "1A", "-q")
        self.expect(process, "FAILED: 0/1")
        self.write("oops")
        self.expect(process, "compile error")
        self.write("cout<<a+b;")
        self.expect(process, "PASSED: 1/1")
        self.stop(process)

    def test_a_folder(self):
        save()
        save("2B")
        self.write("cout<<0;")
        process = self.start("watch")
        self.expect(process, "watching every .cpp")
        self.check(0, "new", "2B")  # A fresh template is not worth testing.
        time.sleep(0.8)
        self.write("cout<<a+b;", "2B.cpp")
        output = self.expect(process, "PASSED: 1/1")
        self.assertEqual(output.count("==="), 2)
        self.assertIn("2B.cpp at", output)
        self.write("cout<<a+b;", "main.cpp")
        self.expect(process, "invalid problem ID")
        self.stop(process)


class Stress(CfastCase):
    GEN = "import random, sys\nrandom.seed(int(sys.argv[1]))\nprint(random.randint(1, 9), random.randint(1, 9))"
    BRUTE = "a, b = map(int, input().split())\nprint(a + b)"

    def test_creates_missing_files_that_must_be_filled_in(self):
        self.write("cout<<a+b;")
        self.check(1, "stress", "1A", has=["created 1A_gen.cpp", "created 1A_brute.cpp", "Fill in"])
        self.check(1, "stress", "1A", has="does not compile")
        save()
        self.check(0, has="1A.cpp")  # Helpers are never picked as the latest solution.

    def test_finds_and_keeps_a_failing_case(self):
        self.write("cout<<(a==7?0:a+b);")
        self.write(self.GEN, "1A_gen.py")
        self.write(self.BRUTE, "1A_brute.py")
        output = self.check(1, "stress", "1A", has=["WA", "--input--\n7 ", "--got--\n0\n", "Saved as custom test 1"])
        self.assertIn("after", output)
        self.check(1, "1A", has="test custom/1: WA")
        self.write("cout<<a+b;")
        self.check(0, "stress", "1A", "--count", "20", has="PASSED: 20 random tests")
        self.check(0, "1A", has="PASSED: 1/1")

    def test_crash_shows_the_input(self):
        self.write("if(a>3)abort();cout<<a+b;")
        self.write(self.GEN, "1A_gen.py")
        self.write(self.BRUTE, "1A_brute.py")
        self.check(1, "stress", "1A", has=["RE (exit 134)", "--input--"])

    def test_broken_helpers_are_named(self):
        self.write("cout<<a+b;")
        self.write(self.BRUTE, "1A_brute.py")
        self.write("raise SystemExit(3)", "1A_gen.py")
        self.check(1, "stress", "1A", has="1A_gen.py failed with RE")
        self.write("", "1A_gen.py")
        self.check(1, "stress", "1A", has="printed nothing")


class Contest(CfastCase):
    def test_makes_a_folder_and_keeps_existing_files(self):
        def answer(request):
            if request["op"] == "contest":
                problems = [{"index": "A", "name": "Sum"}, {"index": "B1", "name": "Hard"}]
                return [{"ok": True, "data": {"problems": problems}}]
            if request["pid"] == "12B1":
                return [{"ok": False, "error": "could not read 12B1"}]
            return loaded(payload("12A"), "from Codeforces")(request)
        (self.folder / "12").mkdir()
        (self.folder / "12/12A.cpp").write_text("mine")
        with FakeBrowser(answer):
            self.check(0, "contest", "https://codeforces.com/contest/12", "--save",
                       has=["12A.cpp  Sum  (kept your file)", "12B1.cpp  Hard", "warning: 12B1", "1 of 2"])
        self.assertEqual((self.folder / "12/12A.cpp").read_text(), "mine")
        self.assertEqual((self.folder / "12/12B1.cpp").read_text(), (config.TEMPLATES / "solution.cpp").read_text())
        self.assertTrue(store.has_samples("12A"))

    def test_strange_names_from_the_page_are_refused(self):
        with FakeBrowser(lambda request: [{"ok": True, "data": {"problems": [{"index": "/../x", "name": ""}]}}]):
            self.check(1, "contest", "12", has="invalid problem ID")
        self.assertEqual(list(self.folder.iterdir()), [])


class Files(CfastCase):
    def test_new_uses_a_template_that_compiles(self):
        self.check(0, "new", "1a", has="1A.cpp")
        self.check(1, "new", "1A", has="refusing to overwrite")
        save(tests=(("0\n", ""),))
        self.check(0)

    def test_own_template(self):
        own = config.HOME / "template.cpp"
        own.write_text("// mine\n")
        self.addCleanup(own.unlink)
        self.check(0, "new", "1A")
        self.assertEqual((self.folder / "1A.cpp").read_text(), "// mine\n")

    def test_add_with_an_editor(self):
        editor = self.folder / "editor"
        editor.write_text('#!/bin/sh\necho "3 4" > "$1"\necho 7 > "$2"\n')
        editor.chmod(0o755)
        with mock.patch.dict(os.environ, EDITOR=str(editor)):
            self.check(0, "add", "1A", has="custom test 1")
        with mock.patch.dict(os.environ, EDITOR="true"):
            self.check(1, "add", "1A", has="empty")
        self.assertEqual((config.TESTS / "1A/custom/1.out").read_text(), "7\n")

    def test_clean(self):
        save()
        save("2B")
        store.add_custom("1A", b"1 1", b"2")
        self.check(0, "clean", has="0 test files")
        self.check(0, "clean", "1A", has=["would remove 1A: 2 test files", "Add --yes"])
        self.assertTrue(store.has_samples("1A"))
        self.check(0, "clean", "1A", "--yes", has="removed 1A")
        self.assertFalse(store.has_samples("1A"))
        self.assertTrue(store.has_custom("1A"))
        old = time.time() - 40 * 86400
        for path in (config.TESTS / "2B").iterdir():
            os.utime(path, (old, old))
        self.check(0, "clean", has="would remove 2B")
        self.check(0, "clean", "--all", "--samples-only", "--yes", has="custom cases are kept")
        self.assertTrue(store.has_custom("1A"))
        self.check(0, "clean", "--all", "--yes", has="Includes your custom cases")
        self.assertFalse((config.TESTS / "1A").exists())
        self.check(1, "clean", "1A", "--all", has="choose")

    def test_latest_file_is_picked(self):
        save()
        save("2B")
        self.write("cout<<a+b;", "2B.cpp")
        old = self.write("cout<<0;")
        os.utime(old, (1, 1))
        self.check(0, has="problem 2B")
        self.check(0, "run", "2B.cpp", "--problem", "1a", has="problem 1A")


class MacOS(CfastCase):
    """The parts that differ there, checked on any system."""

    def setUp(self):
        super().setUp()
        patch = mock.patch.object(sys, "platform", "darwin")
        patch.start()
        self.addCleanup(patch.stop)

    def test_newest_homebrew_compiler(self):
        for name in ("g++", "g++-9", "g++-15", "g++-mp-16"):
            (self.folder / name).touch()
        with mock.patch.dict(os.environ, PATH=str(self.folder)):
            self.assertEqual(compiler.find_compiler(), str(self.folder / "g++-15"))
        with mock.patch.dict(os.environ, PATH="/nowhere"), self.assertRaisesRegex(CfastError, "brew install gcc"):
            compiler.find_compiler()

    def test_browser_folders(self):
        folder = self.folder / "Library/Application Support/Microsoft Edge"
        folder.mkdir(parents=True)
        with mock.patch.dict(os.environ, HOME=str(self.folder)):
            self.assertEqual(install.browsers(), {"Edge": folder / f"NativeMessagingHosts/{install.NAME}.json"})

    def test_measurements(self):
        for point in ".,":
            usage = f"        0{point}52 real         0{point}50 user         0{point}01 sys\n" \
                    "             2097152  maximum resident set size\n                   0  swaps\n"
            seconds, memory = runner._read_macos(usage)
            self.assertAlmostEqual(seconds, 0.51)
            self.assertEqual(memory, 2)


class Connection(CfastCase):
    def test_setup_and_doctor(self):
        config_home = self.folder / ".config"
        (config_home / "google-chrome").mkdir(parents=True)
        (self.folder / "Library/Application Support/Google/Chrome").mkdir(parents=True)
        (self.folder / "bin").mkdir()
        (self.folder / "bin/cfast").touch(0o755)
        path = f"{self.folder / 'bin'}:{os.environ['PATH']}"
        with mock.patch.dict(os.environ, HOME=str(self.folder), XDG_CONFIG_HOME=str(config_home), PATH=path):
            self.check(1, "doctor", has="Chrome cannot start cfast yet; run: cfast setup")
            self.check(0, "setup", has=["Registered with: Chrome", install.STORE_PAGE])
            self.check(1, "doctor", has=["ok    browser: Chrome", "1 thing to fix"])
            with FakeBrowser(lambda request: [{"ok": True, "data": __version__}]):
                self.check(0, "setup", has="is connected")
                self.check(0, "doctor", has="Everything works.")
            with FakeBrowser(lambda request: [{"ok": True, "data": "0.9"}]):
                self.check(1, "doctor", has="the extension is too old")
            with FakeBrowser(lambda request: [{"ok": True, "data": "99.0"}]):
                self.check(1, "doctor", has="uv tool upgrade cfast")

    def test_setup_waits_for_the_extension(self):
        class Terminal(io.StringIO):
            def isatty(self):
                return True
        answers = [NotConnected(), NotConnected(), __version__]
        with mock.patch.object(install, "register", return_value=["Chrome"]), \
                mock.patch.object(connect.client, "call", side_effect=answers), \
                mock.patch.object(connect.time, "sleep"), contextlib.redirect_stdout(Terminal()) as output:
            self.assertEqual(connect.setup(None), 0)
        self.assertIn("is connected.", output.getvalue())

    def test_extension_fits_this_cfast(self):
        manifest = json.loads((ROOT / "extension/manifest.json").read_text())
        self.assertIsNone(connect.mismatch(manifest["version"]))
        self.assertIsNone(connect.mismatch(__version__.split(".")[0] + ".999"))
        digest = hashlib.sha256(base64.b64decode(manifest["key"])).hexdigest()[:32]
        self.assertEqual("".join(chr(ord("a") + int(digit, 16)) for digit in digest), install.EXTENSION_ID)

    def test_companion_import(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), listener.Handler)
        with server, mock.patch.object(listener, "say"):
            threading.Thread(target=server.serve_forever, daemon=True).start()

            def post(body):
                link = http.client.HTTPConnection("127.0.0.1", server.server_port)
                link.request("POST", "/", body)
                return json.loads(link.getresponse().read())
            self.assertEqual(post(json.dumps(payload())), {"saved": True, "problem": "1A"})
            self.assertFalse(post("{")["saved"])
            self.assertFalse(post("[]")["saved"])
            server.shutdown()
        self.write("cout<<a+b;")
        self.check(0, "1A", has="PASSED: 1/1")

    def test_help_into_a_closed_pipe(self):
        process = self.start("--help")
        process.stdout.close()
        process.wait(10)
        self.check(0, "--help", has="cfast stress")
        self.check(0, "--version", has=__version__)


if __name__ == "__main__":
    unittest.main()
