"""Run one program on one input, with limits, and measure what it used."""

import functools
import math
import os
import shutil
import signal
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path

from cfast import config
from cfast.errors import CfastError


@dataclass(frozen=True)
class Execution:
    """What happened when a program ran. exitcode is None if it was stopped."""
    exitcode: int | None
    wall: float
    cpu: float | None
    memory: float | None  # MiB
    stdout: Path
    stderr: Path

    @property
    def errors(self):
        return self.stderr.read_text(encoding="utf-8", errors="replace")

    @property
    def stats(self):
        text = f"{self.cpu:.3f}s CPU" if self.cpu is not None else "CPU unavailable"
        text += f", {self.wall:.3f}s wall"
        return text + (f", {self.memory:.2f} MiB peak RSS" if self.memory is not None else "")

    def failure(self, limits):
        """TLE, MLE, OLE or RE if the program did not finish properly, else None."""
        if self.exitcode is None or self.cpu > limits.seconds:
            return "TLE"
        if self.memory > limits.memory:
            return "MLE"
        if self.exitcode == 0:
            return None
        if self.exitcode == 128 + signal.SIGXCPU:
            return "TLE"
        full = max(self.stdout.stat().st_size, self.stderr.stat().st_size) >= config.MAX_OUTPUT
        return "OLE" if full or self.exitcode == 128 + signal.SIGXFSZ else "RE"

    @property
    def allocation_failed(self):
        return "std::bad_alloc" in self.errors or "cannot allocate memory" in self.errors.lower()


@functools.cache
def find_gnu_time():
    """Check the measuring tools once per run. Returns the path of GNU time."""
    if shutil.which("prlimit") is None:
        raise CfastError("prlimit is missing; on Ubuntu/Debian: sudo apt install util-linux")
    path = shutil.which("time")
    if path:
        check = subprocess.run([path, "--version"], capture_output=True, text=True)
        if check.returncode == 0 and "GNU" in check.stdout + check.stderr:
            return path
    raise CfastError("GNU time is missing; on Ubuntu/Debian: sudo apt install time")


def execute(command, given, folder, limits):
    """Run command with the file `given` as input; keep its output in folder."""
    # Output goes straight to files, so a runaway program cannot fill a pipe.
    # prlimit applies to the program; GNU time measures it from outside, so
    # Python's own memory is never counted.
    stdout, stderr, usage = folder / "actual.txt", folder / "stderr.txt", folder / "usage.txt"
    cpu = max(1, math.ceil(limits.seconds))
    wrapped = [
        find_gnu_time(), "-f", "%U %S %M", "-o", str(usage),
        "prlimit", f"--as={int(limits.memory * 1024 * 1024)}", f"--cpu={cpu}:{cpu + 1}",
        "--core=0", f"--fsize={config.MAX_OUTPUT}", "--", *command,
    ]
    started = time.monotonic()
    with open(given, "rb") as stdin, stdout.open("wb") as out, stderr.open("wb") as err:
        process = subprocess.Popen(wrapped, cwd=folder, stdin=stdin, stdout=out, stderr=err, start_new_session=True)
        try:
            exitcode = process.wait(limits.wall)
        except subprocess.TimeoutExpired:
            exitcode = None
        finally:  # Also after Ctrl+C: never leave the program running.
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGKILL)
                process.wait()
    wall = time.monotonic() - started
    seconds = memory = None
    if exitcode is not None:
        try:
            user, system, rss = usage.read_text().splitlines()[-1].split()
            seconds, memory = float(user) + float(system), float(rss) / 1024
        except (OSError, ValueError, IndexError):
            raise CfastError("GNU time did not record resource measurements") from None
    result = Execution(exitcode, wall, seconds, memory, stdout, stderr)
    if exitcode and "prlimit:" in result.errors:
        raise CfastError(f"could not start the program with its limits: {result.errors.strip()}")
    return result
