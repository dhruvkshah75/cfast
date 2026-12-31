"""cfast contest: prepare a folder with every problem of a contest."""

from pathlib import Path

from cfast import samples, store, workspace
from cfast.browser import client
from cfast.errors import BrowserError, CfastError
from cfast.problems import contest_id, problem_id
from cfast.terminal import good, say, warn


def main(args):
    contest = contest_id(args.id)
    say(f"opening contest {contest} in your browser ...")
    found = client.call("contest", 150, contest=contest)
    # IDs become file names, so never take them from the page unchecked.
    pids = [problem_id(contest + str(problem["index"])) for problem in found["problems"]]
    if not pids:
        raise CfastError(f"no problems found in contest {contest}")
    folder = Path.cwd() / contest
    folder.mkdir(exist_ok=True)
    ready = 0
    for pid, info in zip(pids, found["problems"], strict=True):
        path = folder / f"{pid}.cpp"
        kept = path.exists()
        if not kept:
            workspace.create(path)
        say(f"{path.name}  {info['name']}" + ("  (kept your file)" if kept else ""))
        try:
            problem = samples.from_browser(pid, open_page=True)
        except BrowserError as error:
            warn(f"{pid}: {error}")
            continue
        if args.save:
            store.save(problem)
        ready += bool(problem.samples)
    say(good(f"ready: {ready} of {len(pids)} problems have samples"))
    say(f"Next: cd {contest} && cfast watch")
    return 0 if ready else 1
