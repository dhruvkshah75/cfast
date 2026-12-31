"""Decide whether a program's output is right."""

import math
from dataclasses import dataclass

from cfast.compiler import build
from cfast.errors import CfastError
from cfast.problems import Limits
from cfast.runner import Execution, execute

HELPER_LIMITS = Limits(seconds=10, memory=1024)  # for checkers, generators and brute forces


def same_tokens(actual, expected, eps=None):
    """Compare whitespace-separated words, with an optional numeric tolerance."""
    actual, expected = actual.split(), expected.split()
    if eps is None or len(actual) != len(expected):
        return actual == expected

    def close(x, y):
        try:
            return math.isclose(float(x), float(y), rel_tol=eps, abs_tol=eps)
        except ValueError:
            return x == y
    return all(map(close, actual, expected))


class TokenJudge:
    """The normal comparison: same words in the same order."""

    def __init__(self, eps=None):
        self.eps = eps

    def accepts(self, case, output):
        return same_tokens(output.read_bytes(), case.expected.read_bytes(), self.eps), ""


class CheckerJudge:
    """Ask the user's checker program, for problems with many right answers.

    It is called like a testlib checker: `checker input output answer`. Exit
    code 0 accepts, 1 or 2 rejects, and its first line of text is shown.
    """

    def __init__(self, source, folder):
        self.source = source
        self.command = build(source, folder)

    def accepts(self, case, output):
        folder = case.folder / "checker"
        folder.mkdir(exist_ok=True)
        files = [str(path) for path in (case.input, output, case.expected)]
        run = execute([*self.command, *files], "/dev/null", folder, HELPER_LIMITS)
        text = (run.stdout.read_text(errors="replace") + run.errors).strip()
        # A crashed Python program also exits with 1, which must not look like WA.
        if run.failure(HELPER_LIMITS) not in (None, "RE") or run.exitcode not in (0, 1, 2) or "Traceback (" in text:
            raise CfastError(f"checker {self.source.name} failed on test {case.label}:\n{text[-2000:]}")
        return run.exitcode == 0, text.split("\n")[0]


@dataclass(frozen=True)
class Result:
    verdict: str  # OK, WA, TLE, MLE, RE or OLE
    run: Execution
    message: str = ""

    @property
    def ok(self):
        return self.verdict == "OK"

    @property
    def finished(self):
        """The program ended normally, so its output is worth showing."""
        return self.verdict in ("OK", "WA")

    @property
    def title(self):
        verdict = f"RE (exit {self.run.exitcode})" if self.verdict == "RE" else self.verdict
        return f"{verdict} ({self.run.stats})"


def judge(command, case, limits, rule):
    """Run a solution on one case and give a verdict."""
    run = execute(command, case.input, case.folder, limits)
    if failure := run.failure(limits):
        return Result(failure, run)
    accepted, message = rule.accepts(case, run.stdout)
    return Result("OK" if accepted else "WA", run, message)
