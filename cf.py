#!/usr/bin/env python3
"""cfast: fetch, test and submit Codeforces solutions from the terminal."""

import argparse
import contextlib
import fcntl
import hashlib
import json
import math
import os
import re
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile
import textwrap
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import bridge

ROOT = Path(__file__).resolve().parent
HOME = bridge.HOME
TESTS = HOME / "tests"
MAX_BODY = 8 * 1024 * 1024
OUTPUT_LIMIT = 8 * 1024 * 1024
DEFAULT_TIMEOUT = 5.0
DEFAULT_MEMORY = 256.0
DEFAULT_RETENTION_DAYS = 30
DEFAULT_LANGUAGE = "G++20"
MAX_SOURCE = 64 * 1024
COMPILE = ["g++", "-std=c++20", "-O2", "-Wall", "-DLOCAL"]
COLOR_MODE = "auto"


class ToolError(Exception):
    """An actionable error that should not show a Python traceback."""


def problem_id(value):
    """Normalize an ID or problem URL: 1032d -> 1032D."""
    pid = pid_from_url(value)
    if pid:
        return pid
    match = re.fullmatch(r"(gym)?([0-9]{1,12}[A-Z][0-9]{0,3})", value, re.IGNORECASE) if isinstance(value, str) else None
    if not match:
        raise ToolError(f"invalid problem ID: {value!r}; expected e.g. 1032D, 1234B1 or gym102001A")
    return ("gym" if match[1] else "") + match[2].upper()


def pid_from_url(url):
    if not isinstance(url, str):
        return None
    try:
        parsed = urlsplit(url)
        host = parsed.hostname or ""
    except ValueError:
        return None
    if parsed.scheme not in ("http", "https") or not (host == "codeforces.com" or host.endswith(".codeforces.com")):
        return None
    match = re.fullmatch(r"/(contest|gym)/([0-9]{1,12})/problem/([A-Za-z][0-9]{0,3})/?", parsed.path)
    if match:
        kind, contest, index = match.groups()
        return ("gym" if kind == "gym" else "") + contest + index.upper()
    match = re.fullmatch(r"/problemset/problem/([0-9]{1,12})/([A-Za-z][0-9]{0,3})/?", parsed.path)
    return match[1] + match[2].upper() if match else None


def positive(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise argparse.ArgumentTypeError("must be a positive finite number") from None
    if not math.isfinite(number) or number <= 0:
        raise argparse.ArgumentTypeError("must be a positive finite number")
    return number


@contextlib.contextmanager
def problem_lock(pid, exclusive=True):
    locks = TESTS / ".locks"
    locks.mkdir(parents=True, exist_ok=True)
    with (locks / f"{problem_id(pid)}.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH)
        yield


def parse_payload(data):
    """Validate a problem from the extension or Companion: (ID, samples, metadata)."""
    if not isinstance(data, dict):
        raise ToolError("payload must be a JSON object")
    pid = pid_from_url(data.get("url"))
    if pid is None:
        raise ToolError(f"could not parse problem id from {data.get('url')!r}")
    samples = data.get("tests")
    if not isinstance(samples, list) or not all(
        isinstance(test, dict) and isinstance(test.get("input"), str)
        and isinstance(test.get("output"), str) for test in samples
    ):
        raise ToolError("tests must be an array of input/output string pairs")
    metadata = {key: data[key] for key in (
        "name", "url", "group", "interactive", "timeLimit", "memoryLimit", "testType", "input", "output"
    ) if key in data}
    for key in ("timeLimit", "memoryLimit"):
        if key in metadata:
            try:
                if isinstance(metadata[key], bool):
                    raise ValueError
                metadata[key] = positive(metadata[key])
            except (ValueError, argparse.ArgumentTypeError):
                raise ToolError(f"invalid {key}: must be positive and finite") from None
    return pid, samples, metadata


def save_payload(data):
    pid, samples, metadata = parse_payload(data)
    with problem_lock(pid):
        destination = TESTS / pid
        with tempfile.TemporaryDirectory(prefix=".incoming-", dir=TESTS) as scratch:
            stage = Path(scratch) / pid
            stage.mkdir()
            for i, test in enumerate(samples, 1):
                (stage / f"{i}.in").write_text(test["input"], encoding="utf-8")
                (stage / f"{i}.out").write_text(test["output"], encoding="utf-8")
            (stage / "meta.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
            if (destination / "custom").is_dir():
                shutil.copytree(destination / "custom", stage / "custom")
            backup = Path(scratch) / "previous"
            if destination.exists():
                destination.rename(backup)
            try:
                stage.rename(destination)
            except OSError:
                if backup.exists():
                    backup.rename(destination)
                raise
    if data.get("interactive"):
        print("warning: interactive problems are unsupported; samples saved only", flush=True)
    print(f"saved {len(samples)} tests for {pid} ({data.get('name', 'unnamed')})", flush=True)
    return pid


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def do_POST(self):
        response = {"saved": False}
        try:
            self.connection.settimeout(3)
            lengths = self.headers.get_all("Content-Length", [])
            if len(lengths) != 1 or not re.fullmatch(r"[0-9]+", lengths[0]):
                raise ToolError("missing or invalid Content-Length")
            length = int(lengths[0])
            if not 0 < length <= MAX_BODY or self.headers.get("Transfer-Encoding"):
                raise ToolError("unsupported framing or payload exceeds 8 MiB")
            body = self.rfile.read(length)
            if len(body) != length:
                raise ToolError("incomplete request body")
            response = {"saved": True, "problem": save_payload(json.loads(body))}
        except (ToolError, ValueError, OSError) as error:
            response["error"] = str(error)
            print(f"skipped: {error}", flush=True)
        raw = (json.dumps(response) + "\n").encode()
        try:
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError):
            pass
        self.close_connection = True

    def log_message(self, *_):
        pass


def listen(port):
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        print(f"listening on http://127.0.0.1:{server.server_port} ...", flush=True)
        server.serve_forever()
    return 0


def new(pid):
    destination = Path.cwd() / f"{problem_id(pid)}.cpp"
    template = HOME / "template.cpp"
    if not template.is_file():
        template = ROOT / "template.cpp"
    try:
        with template.open("rb") as source, destination.open("xb") as output:
            shutil.copyfileobj(source, output)
    except FileExistsError:
        raise ToolError(f"already exists: {destination}; refusing to overwrite") from None
    print(f"created {destination}")
    return 0


def pick_source(value=None, explicit_pid=None):
    if value is None:
        sources = list(Path.cwd().glob("*.cpp"))
        if not sources:
            raise ToolError("no .cpp in this directory")
        source = max(sources, key=lambda p: (p.stat().st_mtime_ns, p.name))
    else:
        source = Path(value if value.endswith(".cpp") else f"{value}.cpp")
        if not source.is_file() and not value.endswith(".cpp"):
            source = Path(f"{problem_id(value)}.cpp")  # Accept 1032d and problem URLs.
    if not source.is_file():
        raise ToolError(f"source file not found: {source}")
    return source.resolve(), problem_id(explicit_pid or source.stem)


def add(args):
    pid = problem_id(args.id) if args.id else pick_source()[1]
    if bool(args.input) != bool(args.output):
        raise ToolError("provide both --input FILE and --output FILE")
    with tempfile.TemporaryDirectory(prefix="cfast-add-") as temp:
        pair = [Path(temp) / "input.txt", Path(temp) / "expected.txt"]
        if args.input:
            pair[0].write_bytes(args.input.read_bytes())
            pair[1].write_bytes(args.output.read_bytes())
        else:
            for path in pair:
                path.touch()
            editor = os.environ.get("EDITOR") or ("subl -w" if shutil.which("subl") else "vi")
            if subprocess.run(shlex.split(editor) + [str(path) for path in pair]).returncode:
                raise ToolError("editor failed; no test saved")
        if not pair[0].read_bytes().strip():
            raise ToolError("custom test input is empty; no test saved")
        with problem_lock(pid):
            folder = TESTS / pid / "custom"
            folder.mkdir(parents=True, exist_ok=True)
            indices = [int(p.stem) for p in folder.glob("*.in") if p.stem.isdigit()]
            index = max(indices, default=0) + 1
            for src, suffix in zip(pair, ("in", "out")):
                shutil.copyfile(src, folder / f"{index}.{suffix}")
    print(f"saved custom test {index} for {pid}")
    return 0


def downloaded_samples(folder):
    """Only Companion's numbered files are disposable; never follow symlinks."""
    return sorted(path for path in folder.iterdir()
                  if re.fullmatch(r"[0-9]+\.(?:in|out)", path.name)
                  and not path.is_symlink() and path.is_file())


def human_size(size):
    for unit in ("B", "KiB", "MiB", "GiB"):
        if size < 1024 or unit == "GiB":
            return f"{size:.1f} {unit}"
        size /= 1024


def clean(args):
    if args.id and (args.all or args.older_than is not None):
        raise ToolError("choose a problem ID, --all, or --older-than DAYS")
    if args.samples_only and not args.all:
        raise ToolError("--samples-only must be used with --all")
    reset = args.all and not args.samples_only
    days = args.older_than if args.older_than is not None else DEFAULT_RETENTION_DAYS
    cutoff = None if args.id or args.all else time.time() - days * 86400
    if args.id:
        folders = [TESTS / problem_id(args.id)]
    else:
        folders = sorted(TESTS.iterdir()) if TESTS.is_dir() else []
    problems = files = size = 0
    for folder in folders:
        try:
            pid = problem_id(folder.name)
        except ToolError:
            continue
        if folder.is_symlink():
            if args.id:
                raise ToolError(f"refusing to clean a symlink: {folder}")
            continue
        if not folder.is_dir():
            continue
        # Use the same lock as import/add/snapshot so a cleanup cannot race
        # a refresh or remove the files before a running test has copied them.
        with problem_lock(pid):
            if not folder.is_dir() or folder.is_symlink():
                continue
            if reset:
                cached = [path for path in folder.rglob("*")
                          if path.is_file() and not path.is_symlink()]
                sample_size = sum(path.stat().st_size for path in cached)
                count = sum(path.suffix in (".in", ".out") for path in cached)
                if args.yes:
                    shutil.rmtree(folder)
                problems += 1
                files += count
                size += sample_size
                print(f"{'cleared' if args.yes else 'would clear'} {pid}: "
                      f"{count} test files ({human_size(sample_size)} cached data)")
                continue
            samples = downloaded_samples(folder)
            if not samples:
                continue
            last_used = max(path.stat().st_mtime for path in samples)
            marker = folder / ".last-used"
            if marker.is_file() and not marker.is_symlink():
                last_used = max(last_used, marker.stat().st_mtime)
            if cutoff is not None and last_used >= cutoff:
                continue
            sample_size = sum(path.stat().st_size for path in samples)
            if args.yes:
                for path in samples:
                    path.unlink()
            problems += 1
            files += len(samples)
            size += sample_size
            print(f"{'removed' if args.yes else 'would remove'} {pid}: "
                  f"{len(samples)} sample files ({human_size(sample_size)})")
    if reset:
        print(f"{'Cleared' if args.yes else 'Preview'}: {files} test files in "
              f"{problems} problems ({human_size(size)} cached data). Includes custom cases and metadata.")
    else:
        print(f"{'Removed' if args.yes else 'Preview'}: {files} sample files in "
              f"{problems} problems ({human_size(size)} of sample data). Custom cases are kept.")
    if problems and not args.yes:
        print("Use --yes to apply this cleanup. cfast can fetch removed samples again.")
    return 0


def check_tools():
    """Return GNU time's path after checking every external command."""
    for name in ("g++", "prlimit"):
        if shutil.which(name) is None:
            raise ToolError(f"required command missing: {name}; see README prerequisites")
    gnu_time = shutil.which("time")
    if not gnu_time:
        raise ToolError("GNU time is missing; install the 'time' package")
    check = subprocess.run([gnu_time, "--version"], capture_output=True, text=True)
    if check.returncode or "GNU" not in check.stdout + check.stderr:
        raise ToolError("GNU time is required for memory measurement")
    return gnu_time


def fast_headers(source):
    """Precompile <bits/stdc++.h> once per compiler; it is most of the compile time."""
    if not re.search(rb"^\s*#\s*include\s*<bits/stdc\+\+\.h>", source.read_bytes(), re.MULTILINE):
        return []
    compiler = Path(shutil.which("g++")).resolve()
    key = hashlib.sha256(repr((str(compiler), compiler.stat().st_mtime_ns, COMPILE)).encode()).hexdigest()[:16]
    cache = HOME / "cache"
    folder = cache / key
    if not folder.is_dir():
        print("preparing faster compiles (first run only) ...", flush=True)
        try:
            cache.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(prefix=".build-", dir=cache) as temp:
                stage = Path(temp) / key
                (stage / "bits").mkdir(parents=True)
                header = Path(temp) / "all.h"
                header.write_text("#include <bits/stdc++.h>\n")
                built = subprocess.run(COMPILE + ["-x", "c++-header", str(header), "-o",
                                                  str(stage / "bits/stdc++.h.gch")], capture_output=True)
                if built.returncode:
                    return []
                for old in cache.iterdir():  # Built by a previous compiler version.
                    if re.fullmatch(r"[0-9a-f]{16}", old.name):
                        shutil.rmtree(old, ignore_errors=True)
                stage.rename(folder)
        except OSError:
            return []  # For example a full disk. Compiling normally still works.
    return ["-I", str(folder)]


def same_output(actual, expected, eps=None):
    """Compare whitespace-separated tokens, with optional numeric tolerance."""
    actual, expected = actual.split(), expected.split()
    if eps is None or len(actual) != len(expected):
        return actual == expected

    def same(x, y):
        try:
            return math.isclose(float(x), float(y), rel_tol=eps, abs_tol=eps)
        except ValueError:
            return x == y
    return all(map(same, actual, expected))


def load_cases(pid, snapshot, problem=None):
    """Copy cases into the temporary run folder. A problem from the browser
    replaces saved samples for this run; custom cases always run too."""
    with problem_lock(pid, exclusive=False):
        folder = TESTS / pid
        metadata_path = folder / "meta.json"
        if problem:
            metadata = parse_payload(problem)[2]
        else:
            metadata = json.loads(metadata_path.read_text(encoding="utf-8")) if metadata_path.exists() else {}
        if not isinstance(metadata, dict):
            raise ToolError(f"invalid metadata for {pid}")
        if metadata.get("interactive"):
            raise ToolError("interactive problems require an interactor; this run mode is unsupported")
        for key, expected in (("input", "stdin"), ("output", "stdout")):
            io = metadata.get(key, {"type": expected})
            if not isinstance(io, dict) or io.get("type") != expected:
                raise ToolError(f"file-based {key} is unsupported; this runner requires {expected}")
        cases = []
        for i, test in enumerate(problem["tests"] if problem else [], 1):
            case = snapshot / str(i)
            case.mkdir()
            (case / "case.in").write_text(test["input"], encoding="utf-8")
            (case / "case.out").write_text(test["output"], encoding="utf-8")
            cases.append((str(i), case))
        for directory, prefix in ((folder, ""), (folder / "custom", "custom/")):
            if problem and not prefix:
                continue
            paths = sorted(directory.glob("*.in"), key=lambda p: (not p.stem.isdigit(), int(p.stem) if p.stem.isdigit() else p.stem))
            for inp in paths:
                expected = inp.with_suffix(".out")
                if not expected.is_file():
                    raise ToolError(f"missing expected output: {expected}")
                if prefix and not inp.read_bytes().strip():
                    print(f"warning: skipped {prefix}{inp.stem}: custom input is empty", file=sys.stderr)
                    continue
                case = snapshot / str(len(cases) + 1)
                case.mkdir()
                shutil.copyfile(inp, case / "case.in")
                shutil.copyfile(expected, case / "case.out")
                cases.append((prefix + inp.stem, case))
        if not cases:
            raise ToolError(f"no tests for {pid}; try: cfast fetch {pid}")
        marker = folder / ".last-used"
        if folder.is_dir() and not marker.is_symlink():
            marker.touch()
    return metadata, cases


def fetch_samples(pid, open_page, fresh=False):
    """Get a problem from the browser. None if it is not already loaded there."""
    found = bridge.call("samples", 150, pid=pid, open=open_page, fresh=fresh)
    if found is None:
        return None
    received, samples, metadata = parse_payload(found["problem"])
    if received != pid:
        raise ToolError(f"the browser returned {received} instead of {pid}")
    print(f"samples: {len(samples)} {found['from']}", flush=True)
    return found["problem"]


def find_samples(pid):
    """Browser first, then samples saved on disk, then open the problem page."""
    saved = (TESTS / pid).is_dir() and any(p.suffix == ".in" for p in downloaded_samples(TESTS / pid))
    try:
        problem = fetch_samples(pid, open_page=False)
        if problem or saved:
            return problem
        print(f"opening {pid} in your browser ...", flush=True)
        return fetch_samples(pid, open_page=True)
    except bridge.BridgeError as error:
        # Saved samples and custom cases must keep working without a browser.
        if saved or any((TESTS / pid / "custom").glob("*.in")):
            if not isinstance(error, bridge.NotConnected):
                print(f"warning: {error}; using saved tests", file=sys.stderr)
            return None
        raise ToolError(f"no tests for {pid}: {error}") from None


def fetch(args):
    pid = problem_id(args.id)
    print(f"fetching {pid} ...", flush=True)
    problem = fetch_samples(pid, open_page=True, fresh=True)
    if not problem["tests"]:
        raise ToolError(f"{pid} has no samples on its page; add a case with: cfast add {pid}")
    if args.save:
        save_payload(problem)
    print(f"ready: {problem.get('name') or pid}. Run: cfast {pid}")
    return 0


def setup():
    found = bridge.register()
    if not found:
        raise ToolError("no Chrome, Chromium, Brave, Edge or Vivaldi profile found. "
                        "Open the browser once, then run cfast setup again. See the README for Firefox.")
    print(f"Registered with: {', '.join(found)}")
    try:
        bridge.call("ping", 5)
        print(color("The cfast extension is connected.", ok=True))
    except bridge.BridgeError:
        print("\nNow add the extension (once):\n"
              "  1. Open chrome://extensions in your browser\n"
              "  2. Turn on Developer mode\n"
              f"  3. Click 'Load unpacked' and choose: {ROOT / 'extension'}\n"
              "Already added it? Click its reload button. Then run cfast setup again to check.")
    return 0


def print_section(label, path):
    heading = f"--{label}--"
    print(heading if label in ("got", "expected") else styled(heading, "36"))
    with path.open("rb") as source:
        raw = source.read(65537)
    content = raw[:65536].decode("utf-8", errors="replace").rstrip("\n")
    if not raw:
        content = "(no output)" if label == "got" else "(empty)"
    elif not raw.strip():
        content = "(whitespace only)"
    if label == "stderr":
        content = styled(content, "31")
    elif label == "debug (stderr)":
        content = styled(content, "33")
    print(content)
    if len(raw) > 65536:
        print("[display truncated after 64 KiB]")


def styled(value, code):
    if COLOR_MODE == "never" or (COLOR_MODE == "auto" and
            (not sys.stdout.isatty() or os.environ.get("NO_COLOR"))):
        return value
    return f"\033[{code}m{value}\033[0m"


def color(value, ok=False):
    return styled(value, "1;32" if ok else "1;31")


def check_case(gnu_time, executable, case, timeout, memory, eps):
    # Output goes straight to files, so runaway programs cannot fill a pipe.
    # prlimit applies to the C++ program; GNU time measures it from outside, so
    # Python's own memory is never counted.
    out = case / "actual.txt"
    err = case / "stderr.txt"
    usage_file = case / "usage.txt"
    cpu = max(1, math.ceil(timeout))
    command = [
        gnu_time, "-f", "%U %S %M", "-o", str(usage_file),
        "prlimit", f"--as={int(memory * 1024 * 1024)}", f"--cpu={cpu}:{cpu + 1}",
        "--core=0", f"--fsize={OUTPUT_LIMIT}", "--", str(executable),
    ]
    started = time.monotonic()
    with (case / "case.in").open("rb") as stdin, out.open("wb") as stdout, err.open("wb") as stderr:
        process = subprocess.Popen(command, cwd=case, stdin=stdin, stdout=stdout, stderr=stderr,
                                   start_new_session=True)
        try:
            exitcode = process.wait(max(3.0, timeout * 3))
        except subprocess.TimeoutExpired:
            exitcode = None
        finally:
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGKILL)
                process.wait()
    result = {"exitcode": exitcode, "wall_elapsed": time.monotonic() - started, "elapsed": None}
    if exitcode is None:
        result["status"] = "TLE"
    elif exitcode != 0:
        result["status"] = "RE"
    else:
        matches = same_output(out.read_bytes(), (case / "case.out").read_bytes(), eps)
        result["status"] = "AC" if matches else "WA"
    if exitcode is not None:
        try:
            user, system, rss = usage_file.read_text().splitlines()[-1].split()
            result["elapsed"] = float(user) + float(system)
            result["memory"] = float(rss) / 1024
        except (OSError, ValueError, IndexError):
            raise ToolError("GNU time did not record resource measurements") from None
        if result["elapsed"] > timeout:
            result["status"] = "TLE"
        elif result["memory"] > memory:
            result["status"] = "MLE"
    stderr = err.read_text(encoding="utf-8", errors="replace")
    if "prlimit:" in stderr:
        raise ToolError(f"could not enforce resource limits: {stderr.strip()}")
    # bad_alloc can also come from an invalid size or invalid input. It is
    # not evidence that the process exceeded the problem's memory limit.
    if result["status"] in ("RE", "MLE") and ("std::bad_alloc" in stderr or "cannot allocate memory" in stderr.lower()):
        result["allocation_failure"] = True
    if result["status"] == "RE" and result.get("exitcode") in (128 + signal.SIGXCPU,):
        result["status"] = "TLE"
    if result["status"] == "RE" and (
        result.get("exitcode") == 128 + signal.SIGXFSZ or
        out.stat().st_size >= OUTPUT_LIMIT or err.stat().st_size >= OUTPUT_LIMIT
    ):
        result["status"] = "OLE"
    return result, out, err


def run(args):
    return run_tests(*pick_source(args.source, args.problem), args)


def run_tests(source, pid, args):
    gnu_time = check_tools()
    with tempfile.TemporaryDirectory(prefix=f"cfast-{pid}-") as scratch:
        scratch = Path(scratch)
        home = str(Path.home()) + "/"
        shown = str(source).replace(home, "~/", 1) if str(source).startswith(home) else source
        print(f"problem {pid}: {shown}", flush=True)
        metadata, cases = load_cases(pid, scratch, find_samples(pid))
        timeout = args.timeout or positive(metadata.get("timeLimit", DEFAULT_TIMEOUT * 1000)) / 1000
        memory = args.memory or positive(metadata.get("memoryLimit", DEFAULT_MEMORY))
        if memory < 16:
            raise ToolError("memory limits below 16 MiB are unsupported for this Linux C++ runner")
        print(f"limits: {timeout:g}s CPU, {memory:g} MiB address space; wall guard {max(3, timeout * 3):g}s", flush=True)
        executable = scratch / "solution"
        headers = fast_headers(source)
        print(f"compiling {source.name} ...", flush=True)
        # Keep __FILE__ in existing dbg() macros short without rewriting the
        # solution or shifting its source line numbers.
        macro_path = f"-fmacro-prefix-map={source}={source.name}"
        compiled = subprocess.run(COMPILE + headers + [macro_path, str(source), "-o", str(executable)])
        if compiled.returncode:
            print(color("FAILED: compile error"))
            return 1
        passed = 0
        for label, case in cases:
            result, actual, stderr = check_case(gnu_time, executable, case, timeout, memory, args.eps)
            status = result["status"]
            elapsed = result["elapsed"]
            memory_used = result.get("memory")
            stats = f"{elapsed:.3f}s CPU" if elapsed is not None else "CPU unavailable"
            stats += f", {result['wall_elapsed']:.3f}s wall"
            if memory_used is not None:
                stats += f", {memory_used:.2f} MiB peak RSS"
            if status == "AC":
                passed += 1
                print(color(f"test {label}: OK ({stats})", ok=True), flush=True)
            else:
                verdict = f"RE (exit {result.get('exitcode')})" if status == "RE" else status
                print(color(f"test {label}: {verdict} ({stats})"), flush=True)
                if status == "WA":
                    print_section("input", case / "case.in")
                if result.get("allocation_failure"):
                    print("Allocation failed: check input and allocation sizes. The address-space cap may also "
                          "deny an allocation; bad_alloc alone does not prove MLE.")
            if status in ("AC", "WA"):
                print_section("got", actual)
                print_section("expected", case / "case.out")
            if stderr.stat().st_size:
                section = "stderr" if status in ("RE", "MLE", "OLE") else "debug (stderr)"
                print_section(section, stderr)
        success = passed == len(cases)
        summary = f"{'PASSED' if success else 'FAILED'}: {passed}/{len(cases)} passed"
        if not success:
            summary += f" ({len(cases) - passed} failed)"
        print(color(summary, ok=success))
        return 0 if success else 1


def submit(args):
    source, pid = pick_source(args.source, args.problem)
    code = source.read_bytes()
    if not code.strip():
        raise ToolError(f"{source.name} is empty")
    if len(code) > MAX_SOURCE:
        raise ToolError("Codeforces accepts at most 64 KiB of source code")
    try:
        text = code.decode("utf-8")
    except UnicodeDecodeError:
        raise ToolError(f"{source.name} is not valid UTF-8") from None
    if not args.force:
        if run_tests(source, pid, args):
            raise ToolError("not submitted: fix the failing tests, or use --force to skip them")
        if source.read_bytes() != code:
            raise ToolError("not submitted: the file changed during testing; run the command again")
    print(f"submitting {source.name} to {pid} ...", flush=True)
    try:
        result = bridge.call("submit", 900, pid=pid, code=text, language=args.language)
    except KeyboardInterrupt:
        print("\nstopped. If it already said 'submitted' above, the submission went through.", file=sys.stderr)
        return 1
    details = ", ".join(filter(None, (result["time"], result["memory"])))
    print(color(f"{result['verdict']}{f' ({details})' if details else ''}", ok=result["accepted"]))
    print(result["url"])
    return 0 if result["accepted"] else 1


def appearance_parser():
    result = argparse.ArgumentParser(prog="cfast", add_help=False)
    result.add_argument("--color", choices=("auto", "always", "never"), default="auto",
                        help="terminal colors (default: auto; respects NO_COLOR)")
    return result


def print_overview():
    print(styled("cfast — fetch, test and submit Codeforces solutions", "1;36"))
    print("\nUsage: cfast [ID | COMMAND] [OPTIONS]")
    sections = [
        ("TEST YOUR CODE", [
            ("cfast", "Compile and test the latest .cpp in this directory"),
            ("cfast <ID>", "Compile and test <ID>.cpp"),
            ("cfast run <file.cpp>", "Compile and test a specific C++ file"),
        ]),
        ("SUBMIT", [
            ("cfast submit [ID]", "Test, submit in your browser, and show the verdict"),
            ("  --force", "Submit without running the tests first"),
            ("  --language NAME", f"Codeforces compiler to pick (default: {DEFAULT_LANGUAGE})"),
        ]),
        ("GET SAMPLES AND CREATE FILES", [
            ("cfast new <ID>", "Create <ID>.cpp from your template; never overwrite"),
            ("cfast fetch <ID>", "Load samples now, without pressing the extension"),
            ("  --save", "Also keep them on disk for working offline"),
            ("cfast setup", "Connect the browser extension, or check it"),
            ("cfast listen", "Receive samples from Competitive Companion instead"),
        ]),
        ("CUSTOM TEST CASES", [
            ("cfast add [ID]", "Open an editor to add input and expected output"),
            ("  --input FILE --output FILE", "Add a pair from files instead of an editor"),
        ]),
        ("CLEAN UP SAVED TESTS", [
            ("cfast clean", "Preview downloaded samples unused for 30 days"),
            ("cfast clean <ID> --yes", "Remove this problem's downloaded samples"),
            ("cfast clean --older-than N --yes", "Remove downloads unused for N days"),
            ("cfast clean --all --yes", "Reset ALL saved tests, including custom cases"),
            ("  --samples-only", "With --all, keep custom cases and metadata"),
            ("  --dry-run", "Preview cleanup without deleting (the default)"),
        ]),
        ("TESTING OPTIONS", [
            ("--problem ID", "Use ID's tests for a differently named source file"),
            ("--timeout SECONDS", "Override the problem's CPU-time limit"),
            ("--memory MIB", "Override the address-space memory cap"),
            ("--eps VALUE", "Enable absolute/relative floating-point tolerance"),
            ("--color auto|always|never", "Choose output colors; auto respects NO_COLOR"),
        ]),
        ("MORE HELP", [
            ("cfast --help", "Show this command guide"),
            ("cfast <command> --help", "Show all options for one command"),
            ("cfast listen --port PORT", "Use a different Companion port"),
        ]),
    ]
    for heading, entries in sections:
        print("\n" + styled(heading, "1;36"))
        for command, description in entries:
            width = max(40, min(110, shutil.get_terminal_size(fallback=(100, 24)).columns))
            if width < 90:
                print(f"  {command}")
                print(textwrap.fill(description, width=width, initial_indent="      ", subsequent_indent="      "))
            else:
                lines = textwrap.wrap(description, width=width - 39)
                print(f"  {command:<36} {lines[0]}")
                for line in lines[1:]:
                    print(" " * 39 + line)
    print("\n" + styled("EXAMPLES", "1;36"))
    print("  cfast 2266E\n  cfast submit 2266E\n  cfast run main.cpp --problem 2266E")
    print("\nSaved tests: ~/.cf/tests/<ID>/  |  Green: passed  |  Red: failed")


def parser():
    appearance = appearance_parser()
    result = argparse.ArgumentParser(prog="cfast", description=__doc__, parents=[appearance])
    subs = result.add_subparsers(dest="command")
    listening = subs.add_parser("listen", help="receive Competitive Companion samples", parents=[appearance])
    listening.add_argument("--port", type=int, default=27121)
    creating = subs.add_parser("new", help="create ID.cpp from your template", parents=[appearance])
    creating.add_argument("id")
    running = subs.add_parser("run", help="compile and test a C++ file", parents=[appearance])
    submitting = subs.add_parser("submit", help="test, then submit through your browser", parents=[appearance])
    for command in (running, submitting):
        command.add_argument("source", nargs="?", help="problem ID or C++ file (default: latest .cpp here)")
        command.add_argument("--problem", help="problem ID when the source has another name")
        command.add_argument("--timeout", type=positive, help="per-sample CPU seconds; overrides problem metadata")
        command.add_argument("--memory", type=positive, help="hard address-space ceiling in MiB")
        command.add_argument("--eps", type=positive, help="absolute/relative floating-point tolerance")
    submitting.add_argument("--force", action="store_true", help="submit without running the tests first")
    submitting.add_argument("--language", default=DEFAULT_LANGUAGE, metavar="NAME",
                            help="part of a compiler name on Codeforces (default: %(default)s)")
    fetching = subs.add_parser("fetch", help="load a problem's samples from Codeforces", parents=[appearance])
    fetching.add_argument("id", help="problem ID or URL")
    fetching.add_argument("--save", action="store_true", help="also keep the samples on disk")
    subs.add_parser("setup", help="connect the browser extension, or check it", parents=[appearance])
    adding = subs.add_parser("add", help="add a custom input/output pair", parents=[appearance])
    adding.add_argument("id", nargs="?")
    adding.add_argument("--input", type=Path)
    adding.add_argument("--output", type=Path)
    cleaning = subs.add_parser("clean", help="clean saved test data; preview by default", parents=[appearance])
    cleaning.add_argument("id", nargs="?", help="clean samples for one problem")
    selection = cleaning.add_mutually_exclusive_group()
    selection.add_argument("--older-than", type=positive, metavar="DAYS",
                           help=f"samples unused for this many days (default: {DEFAULT_RETENTION_DAYS})")
    selection.add_argument("--all", action="store_true", help="reset every problem cache, including custom cases")
    cleaning.add_argument("--samples-only", action="store_true",
                          help="with --all, keep custom cases and metadata")
    action = cleaning.add_mutually_exclusive_group()
    action.add_argument("--yes", action="store_true", help="delete selected samples")
    action.add_argument("--dry-run", action="store_true", help="preview only (the default)")
    return result


def main(argv=None):
    global COLOR_MODE
    argv = list(sys.argv[1:] if argv is None else argv)
    appearance, argv = appearance_parser().parse_known_args(argv)
    COLOR_MODE = appearance.color
    if argv in (["--help"], ["-h"]):
        print_overview()
        return 0
    commands = {"listen", "new", "run", "add", "clean", "fetch", "submit", "setup"}
    if not argv or (argv[0] not in commands and argv[0] not in ("-h", "--help")):
        argv.insert(0, "run")
    args = parser().parse_args(argv)
    try:
        if sys.platform != "linux":
            raise ToolError("cfast currently requires Linux for its resource limits")
        if args.command == "listen":
            if not 0 <= args.port <= 65535:
                raise ToolError("port must be between 0 and 65535")
            return listen(args.port)
        if args.command == "new":
            return new(args.id)
        if args.command == "add":
            return add(args)
        if args.command == "clean":
            return clean(args)
        if args.command == "fetch":
            return fetch(args)
        if args.command == "submit":
            return submit(args)
        if args.command == "setup":
            return setup()
        return run(args)
    except KeyboardInterrupt:
        print("interrupted", file=sys.stderr)
        return 1
    except BrokenPipeError:
        raise
    except (ToolError, bridge.BridgeError, OSError, ValueError, argparse.ArgumentTypeError) as error:
        print(f"cfast: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    try:
        code = main()
        sys.stdout.flush()
    except BrokenPipeError:  # For example: cfast --help | head
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())
        code = 1
    sys.exit(code)
