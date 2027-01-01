"""Chromium with the real extension and the real bridge, in a throwaway home.

Every host name leads to mock_codeforces.py on this machine, so nothing here
can reach the real site.
"""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

from tests.e2e.mock_codeforces import Site

ROOT = Path(__file__).resolve().parent.parent.parent
EXTENSION = ROOT / "extension"


class Browser:
    def __init__(self, display=None, args=(), trust=False, setup=True, **options):
        self.home = Path(tempfile.mkdtemp(prefix="cfast-e2e-"))
        self.solutions = self.home / "solutions"
        self.solutions.mkdir()
        profile = self.home / ("Library/Application Support/Chromium" if sys.platform == "darwin" else ".config/chromium")
        profile.mkdir(parents=True)
        self.env = {**os.environ, "HOME": str(self.home), "CFAST_HOME": str(self.home / ".cf"),
                    "PYTHONPATH": str(ROOT)}
        self.env.pop("XDG_CONFIG_HOME", None)
        if display:
            self.env["DISPLAY"] = display
        self.site = Site(self.home)
        if trust:
            self.trust_certificate()
        if setup:
            self.cfast("setup")
        self.playwright = sync_playwright().start()
        self.context = self.playwright.chromium.launch_persistent_context(
            profile, channel="chromium", env=self.env, args=[
                f"--disable-extensions-except={EXTENSION}", f"--load-extension={EXTENSION}",
                f"--host-resolver-rules=MAP * 127.0.0.1:{self.site.port}", "--no-proxy-server",
                *([] if trust else ["--ignore-certificate-errors"]), *args], **options)
        workers = self.context.service_workers
        self.worker = workers[0] if workers else self.context.wait_for_event("serviceworker", timeout=10_000)

    def trust_certificate(self):
        """Show the mock as a secure page, inside this throwaway home only."""
        store = self.home / ".pki/nssdb"
        store.mkdir(parents=True)
        subprocess.run(["certutil", "-N", "-d", f"sql:{store}", "--empty-password"], check=True)
        subprocess.run(["certutil", "-A", "-d", f"sql:{store}", "-t", "C,,", "-n", "mock",
                        "-i", str(self.site.certificate)], check=True)

    def start(self, *args):
        """Start cfast without waiting for it."""
        return subprocess.Popen([sys.executable, "-m", "cfast", *args], cwd=self.solutions, env=self.env,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    def cfast(self, *args):
        """Returns (exit code, everything it printed)."""
        process = self.start(*args)
        output, _ = process.communicate(timeout=60)
        return process.returncode, output

    def open(self, path):
        tab = self.context.new_page()
        tab.goto(f"https://codeforces.com{path}")
        return tab

    def tabs(self):
        """The Codeforces tabs that are open right now."""
        return self.worker.evaluate(
            "async () => (await chrome.tabs.query({ url: 'https://codeforces.com/*' })).map((tab) => tab.url)")

    def wait(self, seconds):
        """Like time.sleep, but Playwright keeps noticing new tabs."""
        self.context.pages[0].wait_for_timeout(seconds * 1000)

    def find_tab(self, ending):
        """The tab that cfast opened at this address."""
        for _ in range(100):
            for tab in self.context.pages:
                if tab.url.endswith(ending):
                    return tab
            self.wait(0.1)
        raise AssertionError(f"no tab at {ending}")

    def press_button(self, tab):
        """Press the extension's button. Returns the badge it shows."""
        return self.worker.evaluate("""async (url) => {
            const [tab] = await chrome.tabs.query({ url });
            chrome.action.onClicked.dispatch(tab);
            for (let i = 0; i < 50; i++) {
                const text = await chrome.action.getBadgeText({ tabId: tab.id });
                if (text) return text;
                await new Promise((resolve) => setTimeout(resolve, 50));
            }
        }""", tab.url)

    def forget_samples(self):
        self.worker.evaluate("() => chrome.storage.session.clear()")

    def quit(self):
        self.context.close()
        self.playwright.stop()

    def close(self):
        self.site.close()
        shutil.rmtree(self.home, ignore_errors=True)
