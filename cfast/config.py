"""Paths and fixed settings used across cfast."""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEMPLATES = ROOT / "templates"
EXTENSION = ROOT / "extension"

# Everything cfast stores for the user. CFAST_HOME is mainly for the tests.
HOME = Path(os.environ.get("CFAST_HOME", str(Path.home() / ".cf"))).expanduser()
TESTS = HOME / "tests"    # saved samples and custom cases
CACHE = HOME / "cache"    # precompiled headers
SOCKETS = HOME / "run"    # links to running browsers

COMPILE = ["g++", "-std=c++20", "-O2", "-Wall", "-DLOCAL"]
LANGUAGE = "G++20"        # compiler to pick on the Codeforces submit page
SECONDS = 5.0             # limits for problems that do not state their own
MEMORY = 256.0            # MiB
MIN_MEMORY = 16.0         # MiB
MAX_OUTPUT = 8 * 1024 * 1024
MAX_SOURCE = 64 * 1024    # what Codeforces accepts
