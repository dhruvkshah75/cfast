#!/usr/bin/env python3
"""Private link between the cfast command and the cfast browser extension.

The browser starts this file as a native messaging host. It opens a Unix socket
that only your user can use, and passes messages between the socket (cfast) and
stdin/stdout (the extension). It opens no network port.
"""

import json
import os
import re
import shlex
import socket
import struct
import sys
import threading
from pathlib import Path

NAME = "com.cfast.bridge"
EXTENSION_ID = "jbbnnbcblmpcjjhmndiiaokacmpopped"  # Fixed by "key" in extension/manifest.json.
ROOT = Path(__file__).resolve().parent
HOME = Path(os.environ.get("CFAST_HOME", str(Path.home() / ".cf"))).expanduser()
SOCKETS = HOME / "run"
BROWSERS = {
    "Chrome": "google-chrome",
    "Chrome Beta": "google-chrome-beta",
    "Chromium": "chromium",
    "Brave": "BraveSoftware/Brave-Browser",
    "Edge": "microsoft-edge",
    "Vivaldi": "vivaldi",
}


class BridgeError(Exception):
    """The browser answered, but could not do what was asked."""


class NotConnected(BridgeError):
    """No browser with the cfast extension is running."""


def call(op, timeout, progress=print, **fields):
    """Ask each connected browser in turn, until one gives an answer."""
    connected = False
    for path in sorted(SOCKETS.glob("*.sock"), reverse=True):
        with socket.socket(socket.AF_UNIX) as client:
            client.settimeout(timeout)
            try:
                client.connect(str(path))
            except (ConnectionRefusedError, FileNotFoundError):
                path.unlink(missing_ok=True)  # Left behind by a browser that crashed.
                continue
            connected = True
            try:
                client.sendall(json.dumps({"op": op, **fields}).encode() + b"\n")
                with client.makefile("rb") as replies:
                    for line in replies:
                        reply = json.loads(line)
                        if "progress" in reply:
                            progress(reply["progress"])
                        elif not reply["ok"]:
                            raise BridgeError(reply["error"])
                        else:
                            break
                    else:
                        raise BridgeError("the browser closed before it finished")
            except TimeoutError:
                raise BridgeError("the browser took too long to answer") from None
            except ConnectionError:
                raise BridgeError("the browser closed before it finished") from None
        if reply["data"] is not None:
            return reply["data"]
    if not connected:
        raise NotConnected("the cfast extension is not connected. Open your browser, or run: cfast setup")
    return None


def register():
    """Tell installed browsers how to start this file. Returns their names."""
    HOME.mkdir(parents=True, exist_ok=True)
    launcher = HOME / "bridge-host"
    launcher.write_text(
        f"#!/bin/sh\nCFAST_HOME={shlex.quote(str(HOME))} "
        f"exec {shlex.quote(sys.executable)} {shlex.quote(str(ROOT / 'bridge.py'))}\n",
        encoding="utf-8")
    launcher.chmod(0o700)
    manifest = json.dumps({
        "name": NAME, "description": "cfast terminal bridge", "path": str(launcher),
        "type": "stdio", "allowed_origins": [f"chrome-extension://{EXTENSION_ID}/"],
    }, indent=2) + "\n"
    config = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    found = []
    for name, folder in BROWSERS.items():
        if (config / folder).is_dir():
            hosts = config / folder / "NativeMessagingHosts"
            hosts.mkdir(exist_ok=True)
            (hosts / f"{NAME}.json").write_text(manifest, encoding="utf-8")
            found.append(name)
    return found


def serve():
    """Run as the native messaging host until the browser closes stdin."""
    SOCKETS.mkdir(parents=True, exist_ok=True)
    SOCKETS.chmod(0o700)
    path = SOCKETS / f"{os.getpid()}.sock"
    path.unlink(missing_ok=True)
    server = socket.socket(socket.AF_UNIX)
    server.bind(str(path))
    path.chmod(0o600)
    server.listen()
    clients = {}
    lock = threading.Lock()

    def send(message):
        body = json.dumps(message).encode()
        with lock:
            sys.stdout.buffer.write(struct.pack("=I", len(body)) + body)
            sys.stdout.buffer.flush()

    def client_thread(number, client):
        with client, client.makefile("rb") as requests:
            line = requests.readline()
            if not line.strip():
                return
            with lock:
                clients[number] = client
            send(dict(json.loads(line), id=number))
            requests.read()  # Wait until cfast hangs up, also after Ctrl+C.
            with lock:
                clients.pop(number, None)
            send({"id": number, "op": "cancel"})

    def accept():
        number = 0
        while True:
            client, _ = server.accept()
            number += 1
            threading.Thread(target=client_thread, args=(number, client), daemon=True).start()

    threading.Thread(target=accept, daemon=True).start()
    try:
        while len(header := sys.stdin.buffer.read(4)) == 4:
            message = json.loads(sys.stdin.buffer.read(struct.unpack("=I", header)[0]))
            with lock:
                client = clients.get(message.pop("id", None))
            if client:
                try:
                    client.sendall(json.dumps(message).encode() + b"\n")
                except OSError:
                    pass  # cfast was interrupted; nobody is waiting for this reply.
    finally:
        path.unlink(missing_ok=True)


if __name__ == "__main__":
    serve()
    os._exit(0)  # Do not wait for threads that are blocked on a socket.
