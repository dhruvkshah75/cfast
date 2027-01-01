"""Shared pieces for the tests. Import this before anything from cfast."""

import contextlib
import importlib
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
HOME = Path(SCRATCH.name) / "home"
HOME.mkdir()
os.environ["CFAST_HOME"] = str(HOME)
os.environ["PYTHONPATH"] = str(ROOT)  # So that `python -m cfast` works in any folder.
os.environ.pop("NO_COLOR", None)

# Precompiled headers take seconds to build, so test runs share them.
SHARED = Path(tempfile.gettempdir()) / f"cfast-test-cache-{os.getuid()}"
SHARED.mkdir(mode=0o700, exist_ok=True)
(HOME / "cache").symlink_to(SHARED)

from cfast import config, store  # noqa: E402
from cfast.problems import Problem  # noqa: E402

# Plain discovery imports cfast/commands/test.py before CFAST_HOME is set above,
# and setUp would then delete the user's real ~/.cf/tests.
importlib.reload(config)
assert config.HOME == HOME

READ_TWO = "#include <bits/stdc++.h>\nusing namespace std;\nint main(){int a,b;cin>>a>>b;"


def payload(pid="1A", tests=(("1 2\n", "3\n"),), **extra):
    """A problem in the form the extension sends it."""
    contest, index = pid.rstrip("0123456789")[:-1], pid[len(pid.rstrip("0123456789")) - 1:]
    return {"url": f"https://codeforces.com/contest/{contest}/problem/{index}", "name": "Sum",
            "timeLimit": 1000, "memoryLimit": 64,
            "tests": [{"input": given, "output": expected} for given, expected in tests], **extra}


def save(*args, **extra):
    store.save(Problem.from_payload(payload(*args, **extra)))


def loaded(data, source="from the open tab"):
    """An answer to every request for samples."""
    return lambda request: [{"ok": True, "data": {"from": source, "problem": data}}]


class FakeBrowser:
    """Answers requests the way the bridge and the extension do."""

    def __init__(self, answer):
        self.answer, self.requests = answer, []
        config.SOCKETS.mkdir(parents=True, exist_ok=True)
        self.path = config.SOCKETS / "999999.sock"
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
        with contextlib.suppress(OSError):  # macOS refuses this for a socket that only listens.
            self.server.shutdown(socket.SHUT_RDWR)
        self.server.close()
        self.path.unlink(missing_ok=True)


class CfastCase(unittest.TestCase):
    """Runs the real command in an empty folder, with an empty test store."""

    def setUp(self):
        shutil.rmtree(config.TESTS, ignore_errors=True)
        self.folder = Path(tempfile.mkdtemp(dir=SCRATCH.name))

    def start(self, *args, **options):
        return subprocess.Popen([sys.executable, "-m", "cfast", *map(str, args)], cwd=self.folder,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, **options)

    def cfast(self, *args):
        """Returns (exit code, everything it printed)."""
        process = self.start(*args)
        output, _ = process.communicate(timeout=60)
        return process.returncode, output

    def check(self, code, *args, has=(), lacks=()):
        """Run cfast, then check its exit code and its output."""
        status, output = self.cfast(*args)
        for text in [has] if isinstance(has, str) else has:
            self.assertIn(text, output)
        for text in [lacks] if isinstance(lacks, str) else lacks:
            self.assertNotIn(text, output)
        self.assertEqual(status, code, output)
        return output

    def write(self, body, name="1A.cpp", head=READ_TWO):
        path = self.folder / name
        path.write_text(head + body + "}\n" if name.endswith(".cpp") else body)
        return path
