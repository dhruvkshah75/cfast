"""cfast new, add, fetch and clean: files and saved tests."""

import os
import shlex
import shutil
import subprocess
import tempfile
from pathlib import Path

from cfast import samples, store, workspace
from cfast.errors import CfastError
from cfast.problems import problem_id
from cfast.terminal import human_size, say

RETENTION_DAYS = 30


def new(args):
    created = workspace.create(Path.cwd() / f"{problem_id(args.id)}.cpp")
    say(f"created {created}")
    return 0


def fetch(args):
    pid = problem_id(args.id)
    say(f"fetching {pid} ...")
    problem = samples.from_browser(pid, open_page=True, fresh=True)
    if not problem.samples:
        raise CfastError(f"{pid} has no samples on its page; add a case with: cfast add {pid}")
    if args.save:
        store.save(problem)
        say(f"saved {len(problem.samples)} tests for {pid}")
    say(f"ready: {problem.name}. Run: cfast {pid}")
    return 0


def add(args):
    pid = problem_id(args.id) if args.id else workspace.pick_source()[1]
    if bool(args.input) != bool(args.output):
        raise CfastError("provide both --input FILE and --output FILE")
    given, expected = (args.input.read_bytes(), args.output.read_bytes()) if args.input else edit_pair()
    if not given.strip():
        raise CfastError("custom test input is empty; no test saved")
    say(f"saved custom test {store.add_custom(pid, given, expected)} for {pid}")
    return 0


def edit_pair():
    """Let the user write a test in their editor."""
    with tempfile.TemporaryDirectory(prefix="cfast-add-") as temp:
        pair = [Path(temp) / "input.txt", Path(temp) / "expected.txt"]
        for path in pair:
            path.touch()
        editor = os.environ.get("EDITOR") or ("subl -w" if shutil.which("subl") else "vi")
        if subprocess.run([*shlex.split(editor), *map(str, pair)]).returncode:
            raise CfastError("editor failed; no test saved")
        return pair[0].read_bytes(), pair[1].read_bytes()


def clean(args):
    if args.id and (args.all or args.older_than is not None):
        raise CfastError("choose a problem ID, --all, or --older-than DAYS")
    if args.samples_only and not args.all:
        raise CfastError("--samples-only must be used with --all")
    reset = args.all and not args.samples_only
    days = None if args.id or args.all else args.older_than or RETENTION_DAYS
    verb = "removed" if args.yes else "would remove"
    total = store.clean(
        problem_id(args.id) if args.id else None, everything=args.all, keep_custom=not reset,
        older_than=days, delete=args.yes,
        report=lambda pid, count, size: say(f"{verb} {pid}: {count} test files ({human_size(size)})"))
    say(f"{'Removed' if args.yes else 'Preview'}: {total.files} test files in {total.problems} problems "
        f"({human_size(total.size)}). "
        + ("Includes your custom cases." if reset else "Your custom cases are kept."))
    if total.problems and not args.yes:
        say("Add --yes to delete them. cfast can fetch samples again.")
    return 0
