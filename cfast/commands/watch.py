"""cfast watch: test again every time a solution is saved."""

import time
from pathlib import Path

from cfast import workspace
from cfast.commands.test import Options, test_solution
from cfast.errors import CfastError
from cfast.problems import problem_id
from cfast.terminal import bad, heading, say

INTERVAL = 0.25  # seconds between looks at the files


def main(args):
    options = Options.from_args(args)
    if args.source:
        source, pid = workspace.pick_source(args.source, args.problem)
        watcher = Watcher(lambda: [source])  # An empty memory: test it right away.
        say(f"watching {source.name}. Press Ctrl+C to stop.")
    else:
        if args.problem:
            raise CfastError("--problem needs a file: cfast watch main.cpp --problem 1032D")
        folder, pid = Path.cwd(), None
        watcher = Watcher(lambda: workspace.solutions(folder))
        watcher.changed()
        say(f"watching every .cpp in {folder.name}/. Save one to test it. Press Ctrl+C to stop.")
    try:
        while True:
            for path in watcher.changed():
                say("\n" + heading(f"=== {path.name} at {time.strftime('%H:%M:%S')} ==="))
                try:
                    test_solution(path, pid or problem_id(path.stem), options)
                except (CfastError, OSError) as error:
                    say(bad(f"cfast: {error}"))  # Keep watching; the next save may fix it.
            time.sleep(INTERVAL)
    except KeyboardInterrupt:
        say("\nstopped watching")
        return 0


class Watcher:
    """Remembers files and reports the ones that changed since the last look."""

    def __init__(self, files):
        self.files = files
        self.seen = {}

    def changed(self):
        result = []
        for path in self.files():
            try:
                status = path.stat()
                stamp = (status.st_mtime_ns, status.st_size)
                if stamp[1] == 0 or self.seen.get(path) == stamp:
                    continue  # Some editors empty a file for a moment while saving.
                is_new = path not in self.seen
                self.seen[path] = stamp
                if is_new and path.read_bytes() == workspace.template("solution").read_bytes():
                    continue  # Just created by `cfast new`: nothing to test yet.
            except FileNotFoundError:
                continue  # Other editors replace the file; it will be back.
            result.append(path)
        return result
