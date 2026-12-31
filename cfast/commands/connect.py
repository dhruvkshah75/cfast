"""cfast setup, doctor and listen: connect cfast to the browser."""

import shutil
import subprocess
import sys
from pathlib import Path

from cfast import __version__, config
from cfast.browser import client, install
from cfast.errors import CfastError
from cfast.runner import find_gnu_time
from cfast.terminal import bad, good, say

ADD_EXTENSION = f"""
Now add the extension (once):
  1. Open chrome://extensions in your browser
  2. Turn on Developer mode
  3. Click 'Load unpacked' and choose: {config.EXTENSION}
Already added it? Click its reload button. Then run cfast setup again to check."""


def setup(args):
    names = install.register()
    if not names:
        raise CfastError(browser_help())
    say(f"Registered with: {', '.join(names)}")
    try:
        version = client.call("ping", 5)
    except CfastError:
        say(ADD_EXTENSION)
        return 0
    say(good("The cfast extension is connected."))
    if version != __version__:
        say("It is an older version: click its reload button in chrome://extensions.")
    return 0


def browser_help():
    if install.only_sandboxed():
        return ("only a Snap or Flatpak browser was found, and those cannot talk to cfast. "
                "Install Chrome, Brave or Edge from its website, or see docs/GUIDE.md.")
    return ("no Chrome, Chromium, Brave, Edge or Vivaldi profile found. "
            "Open the browser once, then run cfast setup again. See docs/GUIDE.md for Firefox.")


def doctor(args):
    """Check every part and say how to fix what is broken."""
    problems = 0
    for name, check in CHECKS:
        try:
            say(f"{good('ok')}    {name}: {check()}")
        except CfastError as error:
            problems += 1
            say(f"{bad('FIX')}   {name}: {error}")
    say(good("Everything works.") if not problems else bad(f"{problems} thing{'s' * (problems > 1)} to fix."))
    return 1 if problems else 0


def check_python():
    if sys.version_info < (3, 10):
        raise CfastError("cfast needs Python 3.10 or newer")
    return sys.version.split()[0]


def check_compiler():
    if shutil.which("g++") is None:
        raise CfastError("g++ is missing; on Ubuntu/Debian: sudo apt install g++")
    done = subprocess.run(["g++", "-std=c++20", "-fsyntax-only", "-x", "c++", "/dev/null"], capture_output=True)
    if done.returncode:
        raise CfastError("your g++ is too old for C++20; install version 10 or newer")
    return subprocess.run(["g++", "-dumpfullversion"], capture_output=True, text=True).stdout.strip()


def check_measuring():
    return find_gnu_time()


def check_command():
    found = shutil.which("cfast")
    if found is None:
        raise CfastError('not on your PATH; add this to ~/.bashrc: export PATH="$HOME/.local/bin:$PATH"')
    if Path(found).resolve() != config.ROOT / "bin/cfast":
        raise CfastError(f"{found} belongs to another copy; run {config.ROOT}/install.sh")
    return found


def check_browser():
    found = install.browsers()
    if not found:
        raise CfastError(browser_help())
    stale = [name for name, path in found.items() if not install.is_registered(path)]
    if stale:
        raise CfastError(f"{', '.join(stale)} cannot start cfast yet; run: cfast setup")
    return ", ".join(found)


def check_extension():
    version = client.call("ping", 5)
    if version != __version__:
        raise CfastError("older than cfast itself; click its reload button in chrome://extensions")
    return f"connected, version {version}"


CHECKS = [
    ("Python", check_python),
    ("C++ compiler", check_compiler),
    ("GNU time and prlimit", check_measuring),
    ("cfast command", check_command),
    ("browser", check_browser),
    ("extension", check_extension),
]


def listen(args):
    from cfast.listener import serve  # Rarely needed, and slow to import.
    if not 0 <= args.port <= 65535:
        raise CfastError("port must be between 0 and 65535")
    return serve(args.port)
