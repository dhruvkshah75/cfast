"""Turn solutions and helper programs into commands that can be run."""

import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from cfast import config
from cfast.errors import CfastError
from cfast.terminal import say


class CompileError(CfastError):
    """g++ has already printed the details."""


def find_compiler():
    """The path of g++. On macOS, plain g++ is really clang, so find Homebrew's g++-15."""
    if sys.platform == "darwin":
        found = [path for folder in os.get_exec_path() for path in Path(folder).glob("g++-*")
                 if re.fullmatch(r"g\+\+-\d+", path.name)]
        if not found:
            raise CfastError("g++ is missing (Apple's own g++ cannot be used); run: brew install gcc")
        return str(max(found, key=lambda path: int(path.name[4:])))
    path = shutil.which("g++")
    if path is None:
        raise CfastError("g++ is missing; on Ubuntu/Debian: sudo apt install g++")
    return path


def build(source, folder):
    """Prepare a .cpp or .py file. Returns the command that runs it."""
    if source.suffix == ".py":
        return [sys.executable, str(source)]
    compiler = find_compiler()
    headers = fast_headers(source, compiler)
    say(f"compiling {source.name} ...")
    executable = folder / f"{source.stem}.bin"
    # Keep __FILE__ in dbg() macros short, without rewriting the user's file or
    # shifting its line numbers.
    short_names = f"-fmacro-prefix-map={source}={source.name}"
    done = subprocess.run([compiler, *config.FLAGS, *headers, short_names, str(source), "-o", str(executable)])
    if done.returncode:
        raise CompileError(f"{source.name} does not compile")
    return [str(executable)]


def header_cache(compiler):
    """Where the fast headers for this exact compiler and flags belong."""
    compiler = Path(compiler).resolve()
    identity = repr((str(compiler), compiler.stat().st_mtime_ns, config.FLAGS))
    return config.CACHE / hashlib.sha256(identity.encode()).hexdigest()[:16]


def fast_headers(source, compiler):
    """Precompile <bits/stdc++.h> once; it is most of a small compile.

    Returns extra g++ arguments. If anything goes wrong, for example a full
    disk, it returns none and the normal compile still works.
    """
    if not re.search(rb"^\s*#\s*include\s*<bits/stdc\+\+\.h>", source.read_bytes(), re.MULTILINE):
        return []
    folder = header_cache(compiler)
    if not folder.is_dir():
        say("preparing faster compiles (first run only) ...")
        try:
            _precompile(folder, compiler)
        except OSError:
            pass
    return ["-I", str(folder)] if folder.is_dir() else []


def _precompile(folder, compiler):
    config.CACHE.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".build-", dir=config.CACHE) as temp:
        stage = Path(temp) / folder.name
        (stage / "bits").mkdir(parents=True)
        header = Path(temp) / "all.h"
        header.write_text("#include <bits/stdc++.h>\n")
        output = stage / "bits/stdc++.h.gch"
        done = subprocess.run([compiler, *config.FLAGS, "-x", "c++-header", str(header), "-o", str(output)],
                              capture_output=True)
        if done.returncode:
            return
        stage.rename(folder)
    for old in config.CACHE.iterdir():  # Left by a previous compiler version.
        if re.fullmatch(r"[0-9a-f]{16}", old.name) and old != folder:
            shutil.rmtree(old, ignore_errors=True)
