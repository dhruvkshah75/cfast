"""Get a problem's samples: from the browser, from disk, or from its page."""

from cfast import store
from cfast.browser import client
from cfast.errors import BrowserError, CfastError, NotConnected
from cfast.problems import Problem
from cfast.terminal import say, warn


def from_browser(pid, open_page, fresh=False):
    """Ask the extension. None if the page is not loaded and may not be opened."""
    found = client.call("samples", 150, pid=pid, open=open_page, fresh=fresh)
    if found is None:
        return None
    problem = Problem.from_payload(found["problem"])
    if problem.pid != pid:
        raise CfastError(f"the browser returned {problem.pid} instead of {pid}")
    say(f"samples: {len(problem.samples)} {found['from']}")
    return problem


def find(pid):
    """What to test with. None means: use the tests saved on disk."""
    saved = store.has_samples(pid)
    try:
        problem = from_browser(pid, open_page=False)
        if problem or saved:
            return problem
        say(f"opening {pid} in your browser ...")
        return from_browser(pid, open_page=True)
    except BrowserError as error:
        # Saved samples and custom cases must keep working without a browser.
        if saved or store.has_custom(pid):
            if not isinstance(error, NotConnected):
                warn(f"{error}; using saved tests")
            return None
        raise CfastError(f"no tests for {pid}: {error}") from None
