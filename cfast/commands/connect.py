"""cfast setup, doctor and listen: connect cfast to the browser."""

import shutil
import subprocess
import sys
import time

from cfast import __version__
from cfast.browser import client, install
from cfast.compiler import find_compiler
from cfast.errors import CfastError, NotConnected
from cfast.runner import find_time
from cfast.terminal import bad, good, say

ADD_EXTENSION = f"""
Now add the extension (once):
  {install.STORE_PAGE}"""
WAIT = 120  # seconds for the user to add it; the extension itself retries every 30


def setup(args):
    names = install.register()
    if not names:
        raise CfastError(browser_help())
    say(f"Registered with: {', '.join(names)}")
    try:
        version = client.call("ping", 5)
    except NotConnected:
        say(ADD_EXTENSION)
        if not sys.stdout.isatty():  # A script cannot click the button.
            return 0
        say("\nWaiting for it to connect. Press Ctrl+C to stop; you can run cfast setup again later.")
        version = wait_for_extension()
    say(good("The cfast extension is connected."))
    if advice := mismatch(version):
        say(advice)
    return 0


def wait_for_extension():
    deadline = time.monotonic() + WAIT
    while True:
        try:
            return client.call("ping", 5)
        except NotConnected:
            if time.monotonic() > deadline:
                raise
            time.sleep(1)


def mismatch(version):
    """What to update, if this extension and this cfast do not fit together.

    The store reviews every update, so the two often differ for a while. They
    fit as long as the first number is the same.
    """
    theirs, ours = (int(number.split(".")[0]) for number in (version, __version__))
    if theirs < ours:
        return "the extension is too old; press Update in chrome://extensions, with Developer mode on"
    if theirs > ours:
        return "cfast is older than its extension; run: uv tool upgrade cfast (or: pipx upgrade cfast)"
    return None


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
    compiler = find_compiler()
    done = subprocess.run([compiler, "-std=c++20", "-fsyntax-only", "-x", "c++", "/dev/null"], capture_output=True)
    if done.returncode:
        raise CfastError("your g++ is too old for C++20; install version 10 or newer")
    return subprocess.run([compiler, "-dumpfullversion"], capture_output=True, text=True).stdout.strip()


def check_measuring():
    return find_time()


def check_command():
    found = shutil.which("cfast")
    if found is None:
        raise CfastError("not on your PATH; run: uv tool update-shell (or: pipx ensurepath), then open a new terminal")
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
    if advice := mismatch(version):
        raise CfastError(advice)
    return f"connected, version {version}"


CHECKS = [
    ("Python", check_python),
    ("C++ compiler", check_compiler),
    ("time" if sys.platform == "darwin" else "GNU time and prlimit", check_measuring),
    ("cfast command", check_command),
    ("browser", check_browser),
    ("extension", check_extension),
]


def listen(args):
    from cfast.listener import serve  # Rarely needed, and slow to import.
    if not 0 <= args.port <= 65535:
        raise CfastError("port must be between 0 and 65535")
    return serve(args.port)
