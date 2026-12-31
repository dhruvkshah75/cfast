"""Samples and custom cases kept on disk, under ~/.cf/tests/<ID>/."""

import contextlib
import fcntl
import json
import re
import shutil
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

from cfast import config
from cfast.errors import CfastError
from cfast.problems import Problem, problem_id, require_supported
from cfast.terminal import warn


@dataclass(frozen=True)
class Case:
    """One test, copied into the temporary folder of the current run."""
    label: str
    folder: Path

    @property
    def input(self):
        return self.folder / "case.in"

    @property
    def expected(self):
        return self.folder / "case.out"

    @classmethod
    def create(cls, label, folder, given, expected):
        folder.mkdir()
        case = cls(label, folder)
        case.input.write_bytes(given)
        case.expected.write_bytes(expected)
        return case


@contextlib.contextmanager
def lock(pid, exclusive=True):
    """Stop two cfast processes from changing the same problem at once."""
    folder = config.TESTS / ".locks"
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / f"{problem_id(pid)}.lock").open("a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX if exclusive else fcntl.LOCK_SH)
        yield


def save(problem):
    """Replace a problem's samples in one step, keeping its custom cases."""
    with lock(problem.pid):
        destination = config.TESTS / problem.pid
        with tempfile.TemporaryDirectory(prefix=".incoming-", dir=config.TESTS) as scratch:
            stage = Path(scratch) / problem.pid
            stage.mkdir()
            for number, sample in enumerate(problem.samples, 1):
                (stage / f"{number}.in").write_text(sample.input, encoding="utf-8")
                (stage / f"{number}.out").write_text(sample.output, encoding="utf-8")
            (stage / "meta.json").write_text(json.dumps(problem.metadata, indent=2) + "\n", encoding="utf-8")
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


def add_custom(pid, given, expected):
    """Save one custom case. Returns its number; an exact duplicate is reused."""
    with lock(pid):
        folder = config.TESTS / pid / "custom"
        folder.mkdir(parents=True, exist_ok=True)
        numbers = sorted(int(path.stem) for path in folder.glob("*.in") if path.stem.isdigit())
        for number in numbers:
            answer = folder / f"{number}.out"
            if (folder / f"{number}.in").read_bytes() == given and answer.is_file() and answer.read_bytes() == expected:
                return number
        number = max(numbers, default=0) + 1
        (folder / f"{number}.in").write_bytes(given)
        (folder / f"{number}.out").write_bytes(expected)
        return number


def sample_files(folder):
    """Only the numbered sample files, which can be fetched again."""
    if not folder.is_dir():
        return []
    return sorted(path for path in folder.iterdir()
                  if re.fullmatch(r"[0-9]+\.(?:in|out)", path.name) and path.is_file() and not path.is_symlink())


def has_samples(pid):
    return any(path.suffix == ".in" for path in sample_files(config.TESTS / pid))


def has_custom(pid):
    return any((config.TESTS / pid / "custom").glob("*.in"))


def metadata(pid):
    path = config.TESTS / pid / "meta.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    except ValueError:
        data = None
    if not isinstance(data, dict):
        raise CfastError(f"the saved data for {pid} is damaged; run: cfast fetch {pid} --save")
    return data


def _numbered_first(path):
    return (0, int(path.stem), "") if path.stem.isdigit() else (1, 0, path.stem)


def load(pid, scratch, problem: Problem | None = None):
    """Copy the tests of a problem into scratch. Returns (metadata, cases).

    Samples from the browser replace saved ones. Custom cases always run too.
    """
    with lock(pid, exclusive=False):
        folder = config.TESTS / pid
        data = problem.metadata if problem else metadata(pid)
        require_supported(data)
        cases = []
        if problem:
            for number, sample in enumerate(problem.samples, 1):
                cases.append(Case.create(str(number), scratch / str(number),
                                         sample.input.encode(), sample.output.encode()))
        sources = [(folder / "custom", "custom/")] if problem else [(folder, ""), (folder / "custom", "custom/")]
        for directory, prefix in sources:
            for given in sorted(directory.glob("*.in"), key=_numbered_first):
                expected = given.with_suffix(".out")
                if not expected.is_file():
                    raise CfastError(f"missing expected output: {expected}")
                label = prefix + given.stem
                if prefix and not given.read_bytes().strip():
                    warn(f"skipped {label}: custom input is empty")
                    continue
                cases.append(Case.create(label, scratch / str(len(cases) + 1),
                                         given.read_bytes(), expected.read_bytes()))
        if not cases:
            raise CfastError(f"no tests for {pid}; try: cfast fetch {pid}")
        marker = folder / ".last-used"
        if folder.is_dir() and not marker.is_symlink():
            marker.touch()
    return data, cases


@dataclass
class Cleaned:
    problems: int = 0
    files: int = 0
    size: int = 0


def clean(pid=None, everything=False, keep_custom=True, older_than=None, delete=False, report=lambda *_: None):
    """Remove saved tests, or only count them unless delete is set."""
    cutoff = time.time() - older_than * 86400 if older_than is not None else None
    total = Cleaned()
    if pid:
        folders = [config.TESTS / pid]
    else:
        folders = sorted(config.TESTS.iterdir()) if config.TESTS.is_dir() else []
    for folder in folders:
        try:
            name = problem_id(folder.name)
        except CfastError:
            continue
        if pid and folder.is_symlink():
            raise CfastError(f"refusing to clean a symlink: {folder}")
        # The lock keeps cleanup away from a run that is still copying its cases.
        with lock(name):
            if folder.is_symlink() or not folder.is_dir():
                continue
            if everything and not keep_custom:
                files = [path for path in folder.rglob("*") if path.is_file() and not path.is_symlink()]
                count = sum(path.suffix in (".in", ".out") for path in files)
            else:
                files = sample_files(folder)
                count = len(files)
                if not files or (cutoff is not None and _last_used(folder, files) >= cutoff):
                    continue
            size = sum(path.stat().st_size for path in files)
            if delete and everything and not keep_custom:
                shutil.rmtree(folder)
            elif delete:
                for path in files:
                    path.unlink()
            total.problems += 1
            total.files += count
            total.size += size
            report(name, count, size)
    return total


def _last_used(folder, files):
    times = [path.stat().st_mtime for path in files]
    marker = folder / ".last-used"
    if marker.is_file() and not marker.is_symlink():
        times.append(marker.stat().st_mtime)
    return max(times)
