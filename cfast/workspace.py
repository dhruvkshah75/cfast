"""The user's own files in the current folder: solutions and their helpers."""

import shutil
from pathlib import Path

from cfast import config
from cfast.errors import CfastError
from cfast.problems import problem_id

HELPERS = ("brute", "gen", "checker")  # 1032D_brute.cpp belongs to 1032D.cpp


def is_helper(path):
    return any(path.stem.endswith(f"_{kind}") for kind in HELPERS)


def solutions(folder=None):
    return [path for path in (folder or Path.cwd()).glob("*.cpp") if path.is_file() and not is_helper(path)]


def pick_source(value=None, explicit_pid=None):
    """Find the solution to work on. Returns (path, problem ID)."""
    if value is None:
        found = solutions()
        if not found:
            raise CfastError("no .cpp in this directory")
        source = max(found, key=lambda path: (path.stat().st_mtime_ns, path.name))
    else:
        source = Path(value if value.endswith(".cpp") else f"{value}.cpp")
        if not source.is_file() and not value.endswith(".cpp"):
            source = Path(f"{problem_id(value)}.cpp")  # Accept 1032d and problem URLs.
    if not source.is_file():
        raise CfastError(f"source file not found: {source}")
    return source.resolve(), problem_id(explicit_pid or source.stem)


def find_helper(source, kind):
    """1032D_brute.cpp or 1032D_brute.py next to 1032D.cpp, if there is one."""
    for suffix in (".cpp", ".py"):
        path = source.with_name(f"{source.stem}_{kind}{suffix}")
        if path.is_file():
            return path
    return None


def template(name):
    """A template file. The user's own copy in ~/.cf wins for solutions."""
    own = config.HOME / "template.cpp"
    return own if name == "solution" and own.is_file() else config.TEMPLATES / f"{name}.cpp"


def create(destination, name="solution"):
    """Copy a template to a new file. Never overwrites an existing file."""
    with template(name).open("rb") as source:
        try:
            with destination.open("xb") as output:
                shutil.copyfileobj(source, output)
        except FileExistsError:
            raise CfastError(f"already exists: {destination}; refusing to overwrite") from None
    return destination
