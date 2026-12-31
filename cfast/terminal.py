"""Everything about how results look in the terminal."""

import os
import sys
from pathlib import Path

DISPLAY_LIMIT = 64 * 1024
_mode = "auto"


def set_color(mode):
    global _mode
    _mode = mode


def styled(text, code):
    if _mode == "never" or (_mode == "auto" and (not sys.stdout.isatty() or os.environ.get("NO_COLOR"))):
        return text
    return f"\033[{code}m{text}\033[0m"


def good(text):
    return styled(text, "1;32")


def bad(text):
    return styled(text, "1;31")


def heading(text):
    return styled(text, "1;36")


def say(text=""):
    """Print a progress line at once, also when the output goes to a pipe."""
    print(text, flush=True)


def warn(text):
    print(f"warning: {text}", file=sys.stderr, flush=True)


def short_path(path):
    home = f"{Path.home()}/"
    return str(path).replace(home, "~/", 1) if str(path).startswith(home) else str(path)


def human_size(size):
    for unit in ("B", "KiB", "MiB"):
        if size < 1024:
            return f"{size:.1f} {unit}"
        size /= 1024
    return f"{size:.1f} GiB"


def section(label, path):
    """Print a file under a heading, shortened if it is very long."""
    title = f"--{label}--"
    print(title if label in ("got", "expected") else styled(title, "36"))
    with Path(path).open("rb") as source:
        raw = source.read(DISPLAY_LIMIT + 1)
    text = raw[:DISPLAY_LIMIT].decode("utf-8", errors="replace").rstrip("\n")
    if not raw:
        text = "(no output)" if label == "got" else "(empty)"
    elif not raw.strip():
        text = "(whitespace only)"
    if label == "stderr":
        text = styled(text, "31")
    elif label == "debug (stderr)":
        text = styled(text, "33")
    print(text)
    if len(raw) > DISPLAY_LIMIT:
        print("[display truncated after 64 KiB]")
