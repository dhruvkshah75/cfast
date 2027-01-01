"""The whole chain: cfast command, bridge, extension and a real Chromium."""

import os
import signal
import time
import unittest

from cfast import __version__

try:
    from tests.e2e.browser import Browser
except ModuleNotFoundError as error:
    if error.name != "playwright":
        raise
    raise unittest.SkipTest("needs Playwright: pip install playwright") from None

GOOD = """#include <bits/stdc++.h>
using namespace std;
// "quotes" & <tags> é
int main(){int t;cin>>t;while(t--){long long a,b;cin>>a>>b;cout<<a+b<<"\\n";}}
"""


class BrowserCase(unittest.TestCase):
    """One browser per class. Each test starts logged in, with nothing loaded."""

    @classmethod
    def setUpClass(cls):
        cls.browser = Browser(headless=True)
        cls.site = cls.browser.site
        cls.addClassCleanup(cls.browser.close)
        cls.addClassCleanup(cls.browser.quit)
        for _ in range(40):
            if cls.browser.cfast("doctor")[1].count(f"connected, version {__version__}"):
                break
            time.sleep(0.1)

    def setUp(self):
        site = self.site
        site.logged_in, site.human_check, site.browser_check, site.rejection = True, False, False, ""
        site.posts.clear()
        self.browser.wait(0.1)
        for tab in self.browser.context.pages[1:]:
            tab.close()
        self.browser.forget_samples()
        (self.browser.solutions / "9001A.cpp").write_text(GOOD)

    def check(self, code, *args, has=()):
        self.verify(code, *self.browser.cfast(*args), has)

    def verify(self, code, status, output, has):
        for text in [has] if isinstance(has, str) else has:
            self.assertIn(text, output)
        self.assertEqual(status, code, output)

    def finish(self, process, code, has):
        output, _ = process.communicate(timeout=60)
        self.verify(code, process.returncode, output, has)


class Samples(BrowserCase):
    def test_opens_the_page_reads_it_and_closes_it(self):
        self.check(0, "9001a", has=["samples: 2 from Codeforces", "1.5s CPU, 256 MiB", "PASSED: 2/2"])
        self.assertEqual(self.browser.tabs(), [])
        self.check(0, "9001A", has="samples: 2 already loaded")
        self.assertFalse((self.browser.home / ".cf/tests/9001A").exists())

    def test_reads_an_open_tab(self):
        self.browser.open("/problemset/problem/9001/A")
        self.check(0, "9001A", has=["samples: 2 from the open tab", "PASSED: 2/2"])
        self.assertEqual(len(self.browser.tabs()), 1)

    def test_button(self):
        tab = self.browser.open("/contest/9001/problem/A")
        self.assertEqual(self.browser.press_button(tab), "✓")
        tab.close()
        self.check(0, "9001A", has="samples: 2 already loaded")
        self.assertEqual(self.browser.press_button(self.browser.open("/contest/9001")), "?")

    def test_fetch_replaces_old_samples(self):
        self.browser.worker.evaluate("""() => chrome.storage.session.set({ "9001A": {
            url: "https://codeforces.com/contest/9001/problem/A", tests: [{ input: "old", output: "old" }] } })""")
        self.check(0, "fetch", "9001A", has=["2 from Codeforces", "A. Pair Sums"])
        self.check(0, "9001A", has=["2 already loaded", "PASSED: 2/2"])

    def test_interactive_problem(self):
        (self.browser.solutions / "9001I.cpp").write_text(GOOD)
        self.check(1, "9001I", has="interactive")

    def test_problem_that_does_not_exist(self):
        started = time.monotonic()
        self.check(1, "fetch", "9001Z", has="could not read 9001Z")
        self.assertLess(time.monotonic() - started, 12)
        self.assertEqual(self.browser.tabs(), [])

    def test_browser_check_is_left_to_the_human(self):
        self.site.browser_check = True
        process = self.browser.start("fetch", "9001A")
        tab = self.browser.find_tab("/contest/9001/problem/A")
        self.browser.wait(1.5)
        self.site.browser_check = False
        tab.reload()
        self.finish(process, 0, ["checking your browser", "ready: A. Pair Sums"])

    def test_contest(self):
        self.check(0, "contest", "9001", has=["9001A.cpp  Pair Sums", "9001B.cpp  More Sums", "ready: 2 of 2"])
        self.assertEqual(sorted(os.listdir(self.browser.solutions / "9001")), ["9001A.cpp", "9001B.cpp"])
        self.assertEqual(self.browser.tabs(), [])
        self.check(1, "contest", "7", has="could not read contest 7")


class Submit(BrowserCase):
    def test_sends_the_exact_code_once(self):
        self.check(0, "submit", "9001A", has=["PASSED: 2/2", "Running on test 3", "Accepted (15 ms, 0 KB)",
                                              "https://codeforces.com/contest/9001/submission/1002"])
        [form] = self.site.posts
        self.assertEqual(form["source"].replace("\r\n", "\n"), GOOD)
        self.assertEqual((form["submittedProblemIndex"], form["programTypeId"]), ("A", "89"))
        self.assertEqual(self.browser.tabs(), [])

    def test_language(self):
        self.check(0, "submit", "9001A", "--force", "--language", "g++23", has="Accepted")
        self.assertEqual(self.site.posts[0]["programTypeId"], "91")
        self.check(1, "submit", "9001A", "--force", "--language", "Rust", has="GNU G++17 7.3.2")
        self.assertEqual(len(self.site.posts), 1)

    def test_rejection_is_not_retried(self):
        self.site.rejection = "You have submitted exactly the same code before"
        self.check(1, "submit", "9001A", "--force", has=self.site.rejection)
        self.assertEqual(len(self.site.posts), 1)

    def test_human_check_is_left_to_the_human(self):
        self.site.human_check = True
        process = self.browser.start("submit", "9001A", "--force")
        self.browser.wait(6)
        self.assertEqual(self.site.posts, [])
        self.browser.find_tab("/submit").evaluate(
            "() => { document.querySelector('[name=cf-turnstile-response]').value = 'done'; }")
        self.finish(process, 0, ["human check", "Accepted"])
        self.assertEqual(len(self.site.posts), 1)

    def test_ctrl_c_before_sending_cancels(self):
        self.site.human_check = True
        process = self.browser.start("submit", "9001A", "--force")
        time.sleep(2)
        process.send_signal(signal.SIGINT)
        self.finish(process, 1, "stopped")
        time.sleep(1)
        self.assertEqual((self.browser.tabs(), self.site.posts), ([], []))

    def test_logged_out(self):
        self.site.logged_in = False
        self.check(1, "submit", "9001A", "--force", has="not logged in")


class Recovery(BrowserCase):
    def test_bridge_crash_then_browser_exit(self):
        [link] = (self.browser.home / ".cf/run").glob("*.sock")
        time.sleep(5.5)  # The extension retries at once only if the link had been working.
        os.kill(int(link.stem), signal.SIGKILL)
        for _ in range(50):
            status, output = self.browser.cfast("fetch", "9001A")
            if status == 0:
                break
            time.sleep(0.2)
        self.verify(0, status, output, "ready: A. Pair Sums")
        self.browser.context.close()
        self.check(1, "9001A", has="extension is not connected")


class WithoutTheCommand(unittest.TestCase):
    def test_button_opens_the_install_page(self):
        browser = Browser(headless=True, setup=False)
        self.addCleanup(browser.close)
        self.addCleanup(browser.quit)
        browser.press_button(browser.open("/contest/9001/problem/A"))
        browser.find_tab("/install.html")


if __name__ == "__main__":
    unittest.main()
