"""Started by the browser: passes messages between cfast and the extension.

cfast connects through a Unix socket that only this user can open. The browser
speaks through stdin and stdout, where each message is JSON after a 4-byte
length. No network port is opened.
"""

import json
import os
import socket
import struct
import sys
import threading

from cfast import config


class Host:
    def __init__(self, browser_in, browser_out):
        self.browser_in = browser_in
        self.browser_out = browser_out
        self.clients = {}
        self.lock = threading.Lock()

    def send(self, message):
        body = json.dumps(message).encode()
        with self.lock:
            self.browser_out.write(struct.pack("=I", len(body)) + body)
            self.browser_out.flush()

    def receive(self):
        """The next message from the extension, or None once the browser is gone."""
        header = self.browser_in.read(4)
        if len(header) < 4:
            return None
        return json.loads(self.browser_in.read(struct.unpack("=I", header)[0]))

    def serve_client(self, number, client):
        """Forward one request, then tell the extension when cfast hangs up."""
        with client, client.makefile("rb") as requests:
            try:
                request = json.loads(requests.readline())
            except ValueError:
                return
            with self.lock:
                self.clients[number] = client
            self.send({**request, "id": number})
            try:
                requests.read()  # Returns when cfast ends, also after Ctrl+C.
            except OSError:
                pass
            with self.lock:
                self.clients.pop(number, None)
            self.send({"id": number, "op": "cancel"})

    def accept(self, server):
        number = 0
        while True:
            client, _ = server.accept()
            number += 1
            threading.Thread(target=self.serve_client, args=(number, client), daemon=True).start()

    def run(self):
        config.SOCKETS.mkdir(parents=True, exist_ok=True)
        config.SOCKETS.chmod(0o700)
        path = config.SOCKETS / f"{os.getpid()}.sock"
        path.unlink(missing_ok=True)
        with socket.socket(socket.AF_UNIX) as server:
            server.bind(str(path))
            path.chmod(0o600)
            server.listen()
            threading.Thread(target=self.accept, args=(server,), daemon=True).start()
            try:
                while (message := self.receive()) is not None:
                    with self.lock:
                        client = self.clients.get(message.pop("id", None))
                    if client:
                        try:
                            client.sendall(json.dumps(message).encode() + b"\n")
                        except OSError:
                            pass  # cfast was stopped; nobody is waiting for this.
            finally:
                path.unlink(missing_ok=True)


def main():
    Host(sys.stdin.buffer, sys.stdout.buffer).run()
    os._exit(0)  # Do not wait for threads that are blocked on a socket.


if __name__ == "__main__":
    main()
