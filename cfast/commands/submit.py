"""cfast submit: test, then submit once through the logged-in browser."""

import sys

from cfast import config
from cfast.browser import client
from cfast.commands.test import Options, test_solution
from cfast.errors import CfastError
from cfast.terminal import bad, good, say
from cfast.workspace import pick_source


def main(args):
    source, pid = pick_source(args.source, args.problem)
    code = source.read_bytes()
    text = readable(source, code)
    if not args.force:
        if not test_solution(source, pid, Options.from_args(args)):
            raise CfastError("not submitted: fix the failing tests, or use --force to skip them")
        if source.read_bytes() != code:
            raise CfastError("not submitted: the file changed during testing; run the command again")
    say(f"submitting {source.name} to {pid} ...")
    try:
        result = client.call("submit", 900, pid=pid, code=text, language=args.language)
    except KeyboardInterrupt:
        print("\nstopped. If it already said 'submitted' above, the submission went through.", file=sys.stderr)
        return 1
    details = ", ".join(filter(None, (result["time"], result["memory"])))
    paint = good if result["accepted"] else bad
    say(paint(result["verdict"] + (f" ({details})" if details else "")))
    say(result["url"])
    return 0 if result["accepted"] else 1


def readable(source, code):
    """Refuse files that Codeforces would refuse too."""
    if not code.strip():
        raise CfastError(f"{source.name} is empty")
    if len(code) > config.MAX_SOURCE:
        raise CfastError("Codeforces accepts at most 64 KiB of source code")
    try:
        return code.decode("utf-8")
    except UnicodeDecodeError:
        raise CfastError(f"{source.name} is not valid UTF-8") from None
