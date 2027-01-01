"""Tell installed browsers how to start the cfast bridge."""

import json
import os
import shlex
import sys
from pathlib import Path

from cfast import config

NAME = "com.cfast.bridge"
EXTENSION_ID = "jbbnnbcblmpcjjhmndiiaokacmpopped"  # Fixed by "key" in extension/manifest.json.
LINUX = {
    "Chrome": "google-chrome",
    "Chrome Beta": "google-chrome-beta",
    "Chromium": "chromium",
    "Brave": "BraveSoftware/Brave-Browser",
    "Edge": "microsoft-edge",
    "Vivaldi": "vivaldi",
}
MACOS = {
    "Chrome": "Google/Chrome",
    "Chrome Beta": "Google/Chrome Beta",
    "Chromium": "Chromium",
    "Brave": "BraveSoftware/Brave-Browser",
    "Edge": "Microsoft Edge",
    "Vivaldi": "Vivaldi",
}


def extension_version():
    return json.loads((config.EXTENSION / "manifest.json").read_text(encoding="utf-8"))["version"]


def _launcher():
    return config.HOME / "bridge-host"


def _launcher_text():
    return (f"#!/bin/sh\nCFAST_HOME={shlex.quote(str(config.HOME))} "
            f"exec {shlex.quote(sys.executable)} -m cfast.browser.host\n")


def _manifest_text():
    return json.dumps({
        "name": NAME, "description": "cfast terminal bridge", "path": str(_launcher()),
        "type": "stdio", "allowed_origins": [f"chrome-extension://{EXTENSION_ID}/"],
    }, indent=2) + "\n"


def browsers():
    """Installed browsers, as {name: manifest path}."""
    if sys.platform == "darwin":
        base, folders = Path.home() / "Library/Application Support", MACOS
    else:
        base, folders = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config"), LINUX
    return {name: base / folder / "NativeMessagingHosts" / f"{NAME}.json"
            for name, folder in folders.items() if (base / folder).is_dir()}


def register():
    """Write the files browsers need. Returns the names of the browsers."""
    config.HOME.mkdir(parents=True, exist_ok=True)
    _launcher().write_text(_launcher_text(), encoding="utf-8")
    _launcher().chmod(0o700)
    found = browsers()
    for path in found.values():
        path.parent.mkdir(exist_ok=True)
        path.write_text(_manifest_text(), encoding="utf-8")
    return list(found)


def is_registered(path):
    """Whether a browser's manifest leads to this copy of cfast."""
    try:
        return path.read_text(encoding="utf-8") == _manifest_text() and \
            _launcher().read_text(encoding="utf-8") == _launcher_text()
    except OSError:
        return False


def only_sandboxed():
    """Snap or Flatpak browsers, which cannot start programs like the bridge."""
    home = Path.home()
    return not browsers() and any((home / place).exists() for place in (
        "snap/chromium", "snap/brave", ".var/app/com.google.Chrome", ".var/app/org.chromium.Chromium",
        ".var/app/com.brave.Browser", ".var/app/com.microsoft.Edge"))
