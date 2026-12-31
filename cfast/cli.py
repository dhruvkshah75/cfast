"""Command line parsing and the help page."""

import argparse
import os
import shutil
import sys
import textwrap
from pathlib import Path

from cfast import __version__, config
from cfast.commands import connect, contest, files, stress, submit, test, watch
from cfast.errors import CfastError
from cfast.problems import positive
from cfast.terminal import heading, set_color

GUIDE = [
    ("TEST YOUR CODE", [
        ("cfast", "Compile and test the .cpp you saved last in this folder"),
        ("cfast <ID>", "Compile and test <ID>.cpp"),
        ("cfast watch [ID]", "Test again every time you save"),
        ("cfast stress <ID>", "Find a failing case with random tests and a slow solution"),
        ("cfast run <file.cpp>", "Test a file with another name; add --problem ID"),
    ]),
    ("SUBMIT", [
        ("cfast submit [ID]", "Test, submit in your browser, and show the verdict"),
        ("  --force", "Submit without running the tests first"),
        ("  --language NAME", f"Codeforces compiler to pick (default: {config.LANGUAGE})"),
    ]),
    ("GET SAMPLES AND CREATE FILES", [
        ("cfast contest <ID>", "Make a folder with every problem of a contest"),
        ("cfast new <ID>", "Create <ID>.cpp from your template; never overwrite"),
        ("cfast fetch <ID>", "Load samples now, without pressing the extension"),
        ("cfast add [ID]", "Add your own test, in an editor or with --input and --output"),
        ("  --save", "With contest or fetch: also keep the samples on disk"),
    ]),
    ("TESTING OPTIONS", [
        ("--timeout SECONDS", "Override the problem's CPU-time limit"),
        ("--memory MIB", "Override the memory limit"),
        ("--eps VALUE", "Accept small differences in decimal answers"),
        ("--checker FILE", "Judge answers with your own .cpp or .py checker"),
        ("-q, --quiet", "Show details only for tests that fail"),
    ]),
    ("CLEAN UP SAVED TESTS", [
        ("cfast clean", "Preview saved samples unused for 30 days"),
        ("cfast clean <ID> --yes", "Delete one problem's samples"),
        ("cfast clean --all --yes", "Delete ALL saved tests, including your own"),
    ]),
    ("CONNECT YOUR BROWSER", [
        ("cfast setup", "Connect the browser extension"),
        ("cfast doctor", "Check every part and explain how to fix problems"),
        ("cfast listen", "Receive samples from Competitive Companion instead"),
    ]),
]


def print_guide():
    print(heading("cfast — fetch, test and submit Codeforces solutions"))
    print("\nUsage: cfast [ID | COMMAND] [OPTIONS]")
    width = max(40, min(110, shutil.get_terminal_size(fallback=(100, 24)).columns))
    for title, entries in GUIDE:
        print("\n" + heading(title))
        for command, description in entries:
            if width < 90:
                print(f"  {command}")
                print(textwrap.indent(textwrap.fill(description, width - 6), " " * 6))
            else:
                print(f"  {command:<28} {textwrap.fill(description, width - 31, subsequent_indent=' ' * 31)}")
    print("\nEvery option of one command: cfast <command> --help")


def positive_argument(value):
    try:
        return positive(value)
    except ValueError as error:
        raise argparse.ArgumentTypeError(str(error)) from None


def whole_number(value):
    if not value.isascii() or not value.isdigit() or int(value) == 0:
        raise argparse.ArgumentTypeError("must be a whole number above 0")
    return int(value)


def color_parser():
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--color", choices=("auto", "always", "never"), default="auto",
                        help="terminal colors (default: auto; respects NO_COLOR)")
    return parser


def testing_parser():
    """Options shared by every command that runs a solution."""
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("source", nargs="?", help="problem ID or C++ file (default: the .cpp you saved last)")
    parser.add_argument("--problem", metavar="ID", help="problem ID when the file has another name")
    parser.add_argument("--timeout", type=positive_argument, metavar="SECONDS", help="CPU time limit per test")
    parser.add_argument("--memory", type=positive_argument, metavar="MIB", help="memory limit")
    parser.add_argument("--eps", type=positive_argument, metavar="VALUE", help="absolute or relative tolerance")
    parser.add_argument("--checker", type=Path, metavar="FILE",
                        help="your own checker (default: <ID>_checker.cpp or .py, if it exists)")
    parser.add_argument("-q", "--quiet", action="store_true", help="show details only for tests that fail")
    return parser


def build_parser():
    color, testing = color_parser(), testing_parser()
    parser = argparse.ArgumentParser(prog="cfast", description=__doc__, parents=[color])
    commands = parser.add_subparsers(dest="command")

    def command(name, handler, text, *parents):
        added = commands.add_parser(name, help=text, description=text, parents=[color, *parents])
        added.set_defaults(handler=handler)
        return added

    command("run", test.main, "compile and test a solution", testing)
    command("watch", watch.main, "test again every time a solution is saved", testing)

    added = command("submit", submit.main, "test, then submit through your browser", testing)
    added.add_argument("--force", action="store_true", help="submit without running the tests first")
    added.add_argument("--language", default=config.LANGUAGE, metavar="NAME",
                       help="part of a compiler name on Codeforces (default: %(default)s)")

    added = command("stress", stress.main, "compare with a slow solution on random tests", testing)
    added.add_argument("--brute", type=Path, metavar="FILE", help="slow solution (default: <ID>_brute.cpp or .py)")
    added.add_argument("--gen", type=Path, metavar="FILE", help="input generator (default: <ID>_gen.cpp or .py)")
    added.add_argument("--count", type=whole_number, default=300, help="number of tests (default: %(default)s)")
    added.add_argument("--seed", type=whole_number, default=1, help="first random seed (default: %(default)s)")

    added = command("contest", contest.main, "make a folder with every problem of a contest")
    added.add_argument("id", help="contest number or URL")
    added.add_argument("--save", action="store_true", help="also keep the samples on disk")

    added = command("fetch", files.fetch, "load a problem's samples from Codeforces")
    added.add_argument("id", help="problem ID or URL")
    added.add_argument("--save", action="store_true", help="also keep the samples on disk")

    added = command("new", files.new, "create ID.cpp from your template")
    added.add_argument("id", help="problem ID or URL")

    added = command("add", files.add, "add your own test")
    added.add_argument("id", nargs="?")
    added.add_argument("--input", type=Path, metavar="FILE")
    added.add_argument("--output", type=Path, metavar="FILE")

    added = command("clean", files.clean, "delete saved tests; only a preview by default")
    added.add_argument("id", nargs="?", help="one problem's samples")
    selection = added.add_mutually_exclusive_group()
    selection.add_argument("--older-than", type=positive_argument, metavar="DAYS",
                           help=f"samples unused for this many days (default: {files.RETENTION_DAYS})")
    selection.add_argument("--all", action="store_true", help="every problem, including your own tests")
    added.add_argument("--samples-only", action="store_true", help="with --all, keep your own tests")
    action = added.add_mutually_exclusive_group()
    action.add_argument("--yes", action="store_true", help="really delete")
    action.add_argument("--dry-run", action="store_true", help="only preview (the default)")

    command("setup", connect.setup, "connect the browser extension")
    command("doctor", connect.doctor, "check every part of cfast")
    added = command("listen", connect.listen, "receive samples from Competitive Companion")
    added.add_argument("--port", type=int, default=27121)
    return parser, set(commands.choices)


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    color, argv = color_parser().parse_known_args(argv)
    set_color(color.color)
    if argv in (["--help"], ["-h"], ["help"]):
        print_guide()
        return 0
    if argv in (["--version"], ["-V"]):
        print(f"cfast {__version__}")
        return 0
    parser, commands = build_parser()
    if not argv or argv[0] not in commands:
        argv.insert(0, "run")  # `cfast 1032D` is short for `cfast run 1032D`.
    args = parser.parse_args(argv)
    try:
        if sys.platform != "linux":
            raise CfastError("cfast currently requires Linux for its resource limits")
        return args.handler(args)
    except KeyboardInterrupt:
        print("interrupted", file=sys.stderr)
        return 1
    except BrokenPipeError:
        raise
    except (CfastError, OSError) as error:
        print(f"cfast: {error}", file=sys.stderr)
        return 1


def entry():
    try:
        code = main()
        sys.stdout.flush()
    except BrokenPipeError:  # For example: cfast --help | head
        os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())
        code = 1
    sys.exit(code)
