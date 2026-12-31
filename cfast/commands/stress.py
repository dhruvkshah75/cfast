"""cfast stress: compare a solution with a slow, trusted one on random tests."""

import sys
import tempfile
import time
from pathlib import Path

from cfast import store, workspace
from cfast.commands.test import Options, show
from cfast.compiler import build
from cfast.errors import CfastError
from cfast.judge import HELPER_LIMITS, judge
from cfast.problems import Limits
from cfast.runner import execute
from cfast.terminal import bad, good, say, section

PURPOSE = {"gen": "prints one random input", "brute": "a slow solution that you trust"}


def main(args):
    source, pid = workspace.pick_source(args.source, args.problem)
    options = Options.from_args(args)
    helpers = {"gen": args.gen, "brute": args.brute}
    missing = []
    for kind, path in helpers.items():
        if path and not path.is_file():
            raise CfastError(f"file not found: {path}")
        helpers[kind] = path.resolve() if path else workspace.find_helper(source, kind)
        if helpers[kind] is None:
            missing.append(kind)
    if missing:
        for kind in missing:
            created = workspace.create(source.with_name(f"{source.stem}_{kind}.cpp"), kind)
            say(f"created {created.name}: {PURPOSE[kind]}")
        say(f"Fill in the new file{'s' if len(missing) > 1 else ''}, then run the same command again.")
        return 1
    with tempfile.TemporaryDirectory(prefix=f"cfast-stress-{pid}-") as scratch:
        return stress(source, pid, helpers, options, args, Path(scratch))


def stress(source, pid, helpers, options, args, scratch):
    limits = Limits.choose({}, options.timeout, options.memory)
    solution = build(source, scratch)
    programs = {kind: build(path, scratch) for kind, path in helpers.items()}
    rule = options.rule(source, scratch)
    folders = {kind: scratch / kind for kind in helpers}
    for folder in folders.values():
        folder.mkdir()
    case = store.Case.create("", scratch / "case", b"", b"")

    def helper(kind, seed, given, *arguments):
        run = execute([*programs[kind], *arguments], given, folders[kind], HELPER_LIMITS)
        if failure := run.failure(HELPER_LIMITS):
            raise CfastError(f"{helpers[kind].name} failed with {failure} for seed {seed}:\n{run.errors[-2000:]}")
        return run.stdout.read_bytes()

    say(f"comparing {source.name} with {helpers['brute'].name} on {args.count} random tests ...")
    done, shown = 0, time.monotonic()
    try:
        for seed in range(args.seed, args.seed + args.count):
            given = helper("gen", seed, "/dev/null", str(seed))
            if not given.strip():
                raise CfastError(f"{helpers['gen'].name} printed nothing for seed {seed}")
            case.input.write_bytes(given)
            case.expected.write_bytes(helper("brute", seed, case.input))
            result = judge(solution, case, limits, rule)
            if not result.ok:
                clear_progress(done)
                number = store.add_custom(pid, given, case.expected.read_bytes())
                show(store.Case(f"seed {seed}", case.folder), result)
                if not result.finished:
                    section("input", case.input)
                say(bad(f"FAILED on random test {done + 1}, after {done} passed"))
                say(f"Saved as custom test {number}. From now on, cfast {pid} runs it too.")
                return 1
            done += 1
            if sys.stdout.isatty() and time.monotonic() - shown > 0.2:
                shown = time.monotonic()
                print(f"\r{done}/{args.count} passed", end="", flush=True)
    except KeyboardInterrupt:
        clear_progress(done)
        say(f"stopped after {done} tests; no difference found")
        return 0
    clear_progress(done)
    say(good(f"PASSED: {done} random tests"))
    return 0


def clear_progress(done):
    if sys.stdout.isatty() and done:
        print("\r\033[K", end="", flush=True)
