"""Send one request to the browser and wait for the answer."""

import json
import socket

from cfast import config
from cfast.errors import BrowserError, NotConnected
from cfast.terminal import say


def call(op, timeout, progress=say, **fields):
    """Ask each connected browser in turn, until one gives an answer."""
    connected = False
    for path in sorted(config.SOCKETS.glob("*.sock"), reverse=True):
        with socket.socket(socket.AF_UNIX) as link:
            link.settimeout(timeout)
            try:
                link.connect(str(path))
            except (ConnectionRefusedError, FileNotFoundError):
                path.unlink(missing_ok=True)  # Left behind by a browser that crashed.
                continue
            connected = True
            data = _exchange(link, {"op": op, **fields}, progress)
        if data is not None:
            return data
    if not connected:
        raise NotConnected("the cfast extension is not connected. Open your browser, or run: cfast setup")
    return None


def _exchange(link, request, progress):
    try:
        link.sendall(json.dumps(request).encode() + b"\n")
        with link.makefile("rb") as replies:
            for line in replies:
                reply = json.loads(line)
                if "progress" in reply:
                    progress(reply["progress"])
                elif reply["ok"]:
                    return reply["data"]
                else:
                    raise BrowserError(reply["error"])
    except TimeoutError:
        raise BrowserError("the browser took too long to answer") from None
    except ConnectionError:
        pass
    raise BrowserError("the browser closed before it finished")
