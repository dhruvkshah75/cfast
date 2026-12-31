"""Problem and contest IDs, and the problem data sent by the browser."""

import math
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from cfast import config
from cfast.errors import CfastError

METADATA = ("name", "url", "group", "interactive", "timeLimit", "memoryLimit", "testType", "input", "output")


def _codeforces_path(url):
    """The path of a Codeforces URL, or None for anything else."""
    if not isinstance(url, str):
        return None
    try:
        parts = urlsplit(url)
        host = parts.hostname or ""
    except ValueError:
        return None
    ours = host == "codeforces.com" or host.endswith(".codeforces.com")
    return parts.path if parts.scheme in ("http", "https") and ours else None


def pid_from_url(url):
    path = _codeforces_path(url)
    if path is None:
        return None
    if match := re.fullmatch(r"/(contest|gym)/(\d{1,12})/problem/([A-Za-z]\d{0,3})/?", path, re.ASCII):
        kind, contest, index = match.groups()
        return ("gym" if kind == "gym" else "") + contest + index.upper()
    match = re.fullmatch(r"/problemset/problem/(\d{1,12})/([A-Za-z]\d{0,3})/?", path, re.ASCII)
    return match[1] + match[2].upper() if match else None


def problem_id(value):
    """Accept any way of writing a problem: 1032D, 1032d, gym102001A or a URL."""
    if pid := pid_from_url(value):
        return pid
    match = re.fullmatch(r"(gym)?(\d{1,12}[A-Z]\d{0,3})", value, re.IGNORECASE | re.ASCII) \
        if isinstance(value, str) else None
    if not match:
        raise CfastError(f"invalid problem ID: {value!r}; expected e.g. 1032D, 1234B1 or gym102001A")
    return ("gym" if match[1] else "") + match[2].upper()


def contest_id(value):
    """Accept 1900, gym102001, or the URL of a contest or one of its pages."""
    if match := re.match(r"/(contest|gym)/(\d{1,12})(?:/|$)", _codeforces_path(value) or "", re.ASCII):
        return ("gym" if match[1] == "gym" else "") + match[2]
    if match := re.fullmatch(r"(gym)?(\d{1,12})", value, re.IGNORECASE | re.ASCII):
        return ("gym" if match[1] else "") + match[2]
    raise CfastError(f"invalid contest ID: {value!r}; expected e.g. 1900, gym102001 or a contest URL")


def positive(value):
    """A positive, finite number. Raises ValueError otherwise."""
    if isinstance(value, bool):
        raise ValueError("must be a positive number")
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError("must be a positive number") from None
    if not math.isfinite(number) or number <= 0:
        raise ValueError("must be a positive number")
    return number


@dataclass(frozen=True)
class Sample:
    input: str
    output: str


@dataclass
class Problem:
    pid: str
    samples: list[Sample] = field(default_factory=list)
    metadata: dict = field(default_factory=dict)

    @property
    def name(self):
        return self.metadata.get("name") or self.pid

    @classmethod
    def from_payload(cls, data):
        """Check a problem sent by the extension or by Competitive Companion."""
        if not isinstance(data, dict):
            raise CfastError("payload must be a JSON object")
        pid = pid_from_url(data.get("url"))
        if pid is None:
            raise CfastError(f"could not parse problem id from {data.get('url')!r}")
        tests = data.get("tests")
        if not isinstance(tests, list) or not all(
            isinstance(test, dict) and isinstance(test.get("input"), str) and isinstance(test.get("output"), str)
            for test in tests
        ):
            raise CfastError("tests must be an array of input/output string pairs")
        metadata = {key: data[key] for key in METADATA if key in data}
        for key in ("timeLimit", "memoryLimit"):
            if key in metadata:
                try:
                    metadata[key] = positive(metadata[key])
                except ValueError:
                    raise CfastError(f"invalid {key}: must be positive and finite") from None
        return cls(pid, [Sample(test["input"], test["output"]) for test in tests], metadata)


@dataclass(frozen=True)
class Limits:
    seconds: float = config.SECONDS
    memory: float = config.MEMORY  # MiB

    @property
    def wall(self):
        """Real time after which a program that is stuck gets stopped."""
        return max(3.0, self.seconds * 3)

    @classmethod
    def choose(cls, metadata, seconds=None, memory=None):
        """The user's limits first, then the problem's, then the defaults."""
        try:
            limits = cls(seconds or positive(metadata.get("timeLimit", config.SECONDS * 1000)) / 1000,
                         memory or positive(metadata.get("memoryLimit", config.MEMORY)))
        except ValueError as error:
            raise CfastError(f"invalid saved limit: {error}") from None
        if limits.memory < config.MIN_MEMORY:
            raise CfastError(f"memory limits below {config.MIN_MEMORY:g} MiB are unsupported")
        return limits


def require_supported(metadata):
    """Refuse problems that a plain input/output runner cannot judge."""
    if metadata.get("interactive"):
        raise CfastError("interactive problems are unsupported: they need a program to talk to")
    for key, expected in (("input", "stdin"), ("output", "stdout")):
        stream = metadata.get(key, {"type": expected})
        if not isinstance(stream, dict) or stream.get("type") != expected:
            raise CfastError(f"file-based {key} is unsupported; this runner requires {expected}")
