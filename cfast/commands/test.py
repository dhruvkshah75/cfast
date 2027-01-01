"""cfast <ID>: compile a solution and run it on every test."""

import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

from cfast import samples, store
from cfast.compiler import CompileError, build
from cfast.errors import CfastError
from cfast.judge import CheckerJudge, TokenJudge, judge
from cfast.problems import Limits
from cfast.terminal import bad, good, say, section, short_path
from cfast.workspace import find_helper, pick_source

ALLOCATION_NOTE = ("Allocation failed: check input and allocation sizes. The address-space cap may also "
                   "deny an allocation; bad_alloc alone does not prove MLE.")


@dataclass(frozen=True)
class Options:
    timeout: float | None = None
    memory: float | None = None
    eps: float | None = None
    checker: Path | None = None
    quiet: bool = False

    @classmethod
    def from_args(cls, args):
        if args.checker and args.eps:
            raise CfastError("use either --checker or --eps, not both")
        if args.checker and not args.checker.is_file():
            raise CfastError(f"checker not found: {args.checker}")
        return cls(args.timeout, args.memory, args.eps, args.checker and args.checker.resolve(), args.quiet)

    def rule(self, source, folder):
        """How to compare outputs: a checker if there is one, else word by word."""
        checker = self.checker or (None if self.eps else find_helper(source, "checker"))
        if checker is None:
            return TokenJudge(self.eps)
        say(f"checker: {checker.name}")
        return CheckerJudge(checker, folder)


def main(args):
    return 0 if test_solution(*pick_source(args.source, args.problem), Options.from_args(args)) else 1


def test_solution(source, pid, options):
    """Test one solution and print the results. True if everything passed."""
    with tempfile.TemporaryDirectory(prefix=f"cfast-{pid}-") as scratch:
        scratch = Path(scratch)
        say(f"problem {pid}: {short_path(source)}")
        metadata, cases = store.load(pid, scratch, samples.find(pid))
        limits = Limits.choose(metadata, options.timeout, options.memory)
        kind = "memory" if sys.platform == "darwin" else "address space"
        say(f"limits: {limits.seconds:g}s CPU, {limits.memory:g} MiB {kind}; wall guard {limits.wall:g}s")
        try:
            command = build(source, scratch)
        except CompileError:
            say(bad("FAILED: compile error"))
            return False
        rule = options.rule(source, scratch)
        passed = 0
        for case in cases:
            result = judge(command, case, limits, rule)
            passed += result.ok
            show(case, result, options.quiet)
    failed = len(cases) - passed
    if failed:
        say(bad(f"FAILED: {passed}/{len(cases)} passed ({failed} failed)"))
    else:
        say(good(f"PASSED: {passed}/{len(cases)} passed"))
    return not failed


def show(case, result, quiet=False):
    paint = good if result.ok else bad
    say(paint(f"test {case.label}: {result.title}"))
    if result.message:
        say(f"checker: {result.message}")
    if quiet and result.ok:
        return
    if result.verdict == "WA":
        section("input", case.input)
    if result.verdict in ("RE", "MLE") and result.run.allocation_failed:
        say(ALLOCATION_NOTE)
    if result.finished:
        section("got", result.run.stdout)
        section("expected", case.expected)
    if result.run.stderr.stat().st_size:
        section("stderr" if result.verdict in ("RE", "MLE", "OLE") else "debug (stderr)", result.run.stderr)
