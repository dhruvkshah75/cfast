# cfast guide

The details behind the [README](../README.md).

- [Results](#results)
- [Time and memory limits](#time-and-memory-limits)
- [Watching and contests](#watching-and-contests)
- [Stress testing](#stress-testing)
- [Problems with many right answers](#problems-with-many-right-answers)
- [Your template](#your-template)
- [Your own test cases](#your-own-test-cases)
- [Saved tests and cleanup](#saved-tests-and-cleanup)
- [Submitting](#submitting)
- [Other browsers](#other-browsers)
- [Update cfast](#update-cfast)
- [How it works](#how-it-works)

## Results

| Verdict | Meaning |
| --- | --- |
| `OK` | Your output matches |
| `WA` | Wrong answer |
| `TLE` | Too slow, or stuck |
| `MLE` | Used too much memory |
| `RE` | Crashed, or returned a non-zero exit code |
| `OLE` | Printed more than 8 MiB |

Spaces and blank lines are ignored when comparing. Text printed to `cerr` never
affects the result; it appears under `--debug (stderr)--`. Long output is cut
at 64 KiB on screen.

`cfast` exits with `0` if everything passed, `1` if not, and `2` for a mistyped
command. Colors turn off with `--color never` or `NO_COLOR=1`.

Your code is compiled with `g++ -std=c++20 -O2 -Wall -DLOCAL`. On macOS that is
Homebrew's `g++`, because Apple's is a different compiler. The first run
prepares `<bits/stdc++.h>` to make later compiles faster. This takes a few
seconds and about 125 MB in `~/.cf/cache`, which you can delete at any time.

If your file has another name, say which problem it is:

```bash
cfast run main.cpp --problem 1032D
```

## Time and memory limits

cfast uses the problem's own limits, or 5 seconds and 256 MiB if it has none.

- **Time** is CPU time. A program that is stuck without using the CPU is stopped
  after three times the limit (at least 3 seconds).
- **Memory** is capped as address space, which can be stricter than Codeforces.
  If an allocation fails you may see `RE` with a note instead of `MLE`. Try a
  higher `--memory` if you think your program is fine.
- **On macOS** there is no such cap. Memory is checked when the program ends, so
  using too much is always `MLE`, but only the time limit stops a program that
  keeps allocating.

Your computer is not the Codeforces judge, so times will differ.

## Watching and contests

`cfast watch` tests whichever `.cpp` you save in the current folder.
`cfast watch 1032D` follows one file and tests it right away. Press Ctrl+C to stop.

`cfast contest 1900` opens the contest page, creates `1900/1900A.cpp` and so on,
and loads every problem's samples. Files you already have are kept. Gym contests
work too: `cfast contest gym102001`. Add `--save` to keep the samples on disk.

## Stress testing

```bash
cfast stress 1032D
```

You need two extra files next to `1032D.cpp`. If they are missing, cfast creates
them with instructions inside. Both can be C++ (`.cpp`) or Python (`.py`).

| File | Job |
| --- | --- |
| `1032D_gen.cpp` | Prints one random input. It gets a different seed as its first argument each time |
| `1032D_brute.cpp` | A slow, simple solution that you are sure is right |

For example, `1032D_gen.py` could be:

```python
import random, sys
random.seed(int(sys.argv[1]))
n = random.randint(1, 5)
print(n)
print(*(random.randint(-9, 9) for _ in range(n)))
```

Keep the inputs small, so that a failing case is easy to understand. cfast stops
at the first difference, crash or timeout and saves that input as one of your own
test cases. Change the number of tests with `--count 1000`, or the first seed with
`--seed 5000`. Limits are 5 seconds and 256 MiB unless you set others.

## Problems with many right answers

Some problems accept any valid answer. For those, write a checker and save it as
`1032D_checker.py` or `1032D_checker.cpp` next to your solution. cfast then uses it
automatically for testing, submitting and stress testing.

A checker gets three files: the input, your output, and the expected output. It
exits with `0` if your answer is right and `1` if not. Anything it prints is shown.

```python
import sys

given, output, expected = (open(path).read().split() for path in sys.argv[1:])
if sorted(output) != sorted(expected):
    print("not a permutation of the expected numbers")
    sys.exit(1)
```

Checkers written with testlib work too, if `testlib.h` is in the same folder.
Use `--checker FILE` for a checker with another name.

## Your template

`cfast new` copies `cfast/templates/solution.cpp`. To use your own, save it as
`~/.cf/template.cpp`.

The included template has a `dbg(x, y)` macro that prints values with their line
number. It works for numbers, strings, pairs and vectors, and does nothing on
Codeforces. The template reads a test count first, so for problems with a
single test, replace the loop in `main` with one `solve();`.

## Your own test cases

```bash
cfast add 1032D                                  # opens an editor
cfast add 1032D --input in.txt --output out.txt  # or use files
```

They are kept in `~/.cf/tests/1032D/custom/` and run after the samples. Set
`EDITOR` to choose the editor, for example `EDITOR="subl -w"`.

## Saved tests and cleanup

Samples are not saved unless you ask with `cfast fetch 1032D --save`, or import
them with `cfast listen`. cfast looks for samples in this order:

1. The browser: samples already loaded, or an open tab
2. Saved samples in `~/.cf/tests/`
3. The problem page, opened for a moment

```bash
cfast clean                    # preview samples unused for 30 days
cfast clean --yes              # delete them
cfast clean --older-than 90 --yes
cfast clean 1032D --yes        # delete one problem's samples
cfast clean --all --yes        # delete everything, including your own cases
cfast clean --all --samples-only --yes  # delete all samples, keep your own cases
```

Nothing is deleted without `--yes`. Your solution files are never touched.

## Submitting

`cfast submit` runs the samples, opens the submit page in a background tab, fills
in the form, presses Submit **once**, and waits for the verdict. It never retries,
so one command cannot create two submissions.

- **Ctrl+C** cancels if the code has not been sent yet. Once you see `submitted`,
  it only stops waiting for the verdict.
- If cfast cannot confirm that a submission went through, it says so. Check your
  submissions on Codeforces before trying again.
- If Codeforces wants to check that you are human, cfast shows you the tab and
  waits. It does not try to get around the check.

## Other browsers

The extension needs a Chromium-based browser installed as a normal package.
Snap and Flatpak browsers usually block extensions from talking to programs on
your computer, and a browser on Windows cannot reach cfast inside WSL.

There you can test, but not submit, using
[Competitive Companion](https://github.com/jmerle/competitive-companion):

1. Install Competitive Companion and add `27121` to its **Custom ports**.
2. Keep `cfast listen` running in a spare terminal.
3. Press its green **+** on a problem, then run `cfast 1032D`.

## Update cfast

```bash
pipx upgrade cfast        # or: uv tool upgrade cfast
cfast doctor
```

This updates the extension's folder too. If the extension changed, `cfast doctor`
asks you to press the reload button on its card in `chrome://extensions`. If the
card shows an error because the folder moved, for example after a Python upgrade,
remove it and run `cfast setup` again.

**Installed from a clone before version 1.2?** Delete `~/.local/bin/cfast`, remove
the old cfast card in `chrome://extensions`, and follow the
[new steps](../README.md#install). Your saved tests are kept.

## How it works

```text
cfast command  <-- private socket -->  bridge  <-- native messaging -->  extension  -->  Codeforces tab
```

cfast uses only the Python standard library. JavaScript is used only where the
browser requires it.

| Folder | What is inside |
| --- | --- |
| `cfast/` | The Python package |
| `cfast/commands/` | One file per command: `test`, `watch`, `stress`, `contest`, `submit`, ... |
| `cfast/browser/` | The bridge between the command and the extension |
| `cfast/extension/` | The browser extension |
| `cfast/templates/` | Starting files for solutions, generators and slow solutions |
| `tests/` | Tests for the command, and `tests/e2e/` for the whole chain in a real browser |
| `tools/` | Scripts that draw the logo and record the README clip |
| `website/` | The product website |

The most useful files to know:

| File | Job |
| --- | --- |
| `cfast/runner.py` | Runs a program with limits and measures it |
| `cfast/judge.py` | Compares outputs and decides the verdict |
| `cfast/samples.py` | Decides where samples come from |
| `cfast/store.py` | Saved samples and your own test cases |
| `cfast/extension/page.js` | Reads the Codeforces pages. **If Codeforces changes its layout, fix it here** |

The bridge opens no network port. Its socket can be used only by your own user
account, and only the cfast extension can start it.

### Working on cfast

```bash
uv tool install --editable .     # the cfast command now runs this folder
```

After changing `cfast/extension/`, raise `version` in its `manifest.json`
and press the reload button in `chrome://extensions`.

To release, change `__version__` in `cfast/__init__.py`, merge, and push a tag with
the same number, such as `v1.2.0`. The Release workflow tests it, publishes it to
PyPI and creates a GitHub release. PyPI needs this once, under **Publishing**: a
trusted publisher for owner `dhruvkshah75`, repository `cfast`, workflow
`release.yml` and environment `pypi`.

### Tests

```bash
python3 -m unittest                             # the command; no setup needed
python3 -m unittest tests.e2e.test_browser      # the whole chain in a real Chromium
python3 tools/record_demo.py                    # record the README clip again
```

The last two need [Playwright](https://playwright.dev/python/):
`pip install playwright && playwright install chromium`. They use a local practice
page (`tests/e2e/mock_codeforces.py`) and cannot reach the real site.
