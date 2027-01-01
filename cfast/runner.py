"""Run one program on one input, with limits, and measure what it used."""

import functools
import math
import os
import re
import resource
import shutil
import signal
import subprocess
import sys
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
def find_time():
    """Check the measuring tools once per run. Returns the path of `time`."""
    if sys.platform == "darwin":
        return "/usr/bin/time"  # Part of macOS.
    if shutil.which("prlimit") is None:
        raise CfastError("prlimit is missing; on Ubuntu/Debian: sudo apt install util-linux")
    path = shutil.which("time")
    if path:
        check = subprocess.run([path, "--version"], capture_output=True, text=True)
        if check.returncode == 0 and "GNU" in check.stdout + check.stderr:
            return path
    raise CfastError("GNU time is missing; on Ubuntu/Debian: sudo apt install time")


def _limit_self(cpu):
    """Runs in the new process, just before the program starts."""
    resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu + 1))
    resource.setrlimit(resource.RLIMIT_FSIZE, (config.MAX_OUTPUT, config.MAX_OUTPUT))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))


def _read_gnu(usage):
    """CPU seconds and peak MiB from `time -f "%U %S %M"`."""
    user, system, kilobytes = usage.splitlines()[-1].split()
    return float(user) + float(system), float(kilobytes) / 1024


def _read_macos(usage):
    """CPU seconds and peak MiB from `time -l`, which follows the user's locale."""
    words = usage.replace(",", ".").split()
    size = re.search(r"(\d+)\s+maximum resident set size", usage)
    if not size:
        raise ValueError(usage)
    return float(words[words.index("user") - 1]) + float(words[words.index("sys") - 1]), int(size[1]) / 1024 ** 2


def execute(command, given, folder, limits):
    """Run command with the file `given` as input; keep its output in folder."""
    # Output goes straight to files, so a runaway program cannot fill a pipe.
    # `time` measures the program from outside, so Python's own memory is never
    # counted.
    stdout, stderr, usage = folder / "actual.txt", folder / "stderr.txt", folder / "usage.txt"
    cpu = max(1, math.ceil(limits.seconds))
    if sys.platform == "darwin":
        # shortcut: macOS has no address-space limit, so a program over its memory
        # limit is judged only after it ends. Watch its size if that proves too late.
        wrapped = [find_time(), "-l", "-o", str(usage), *command]
        prepare = functools.partial(_limit_self, cpu)
    else:
        wrapped = [
            find_time(), "-f", "%U %S %M", "-o", str(usage),
            "prlimit", f"--as={int(limits.memory * 1024 * 1024)}", f"--cpu={cpu}:{cpu + 1}",
            "--core=0", f"--fsize={config.MAX_OUTPUT}", "--", *command,
        ]
        prepare = None
    started = time.monotonic()
    with open(given, "rb") as stdin, stdout.open("wb") as out, stderr.open("wb") as err:
        process = subprocess.Popen(wrapped, cwd=folder, stdin=stdin, stdout=out, stderr=err, start_new_session=True,
                                   preexec_fn=prepare)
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
        if exitcode < 0:  # macOS `time` dies from the same signal as the program.
            exitcode = 128 - exitcode
        try:
            seconds, memory = (_read_macos if sys.platform == "darwin" else _read_gnu)(usage.read_text())
        except (OSError, ValueError, IndexError):
            raise CfastError("could not measure the program's time and memory") from None
    result = Execution(exitcode, wall, seconds, memory, stdout, stderr)
    if exitcode and "prlimit:" in result.errors:
        raise CfastError(f"could not start the program with its limits: {result.errors.strip()}")
    return result
