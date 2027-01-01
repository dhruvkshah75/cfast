<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/dhruvkshah75/cfast/main/docs/images/logo-dark.svg">
    <img src="https://raw.githubusercontent.com/dhruvkshah75/cfast/main/docs/images/logo-light.svg" alt="cfast" height="80">
  </picture>
</p>

<p align="center"><b>Test and submit Codeforces solutions without leaving your terminal.</b></p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#use-it">Use it</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#if-something-goes-wrong">Help</a> ·
  <a href="https://github.com/dhruvkshah75/cfast/blob/main/docs/GUIDE.md">Full guide</a>
</p>

![Clicking the extension, running cfast 9001A, then cfast submit 9001A until it shows Accepted](https://raw.githubusercontent.com/dhruvkshah75/cfast/main/docs/images/demo.gif)

No copying samples. No pasting code into the submit page.

1. **Click** the cfast button on a problem.
2. **Run** `cfast 1032D` to test your code on its samples.
3. **Submit** with `cfast submit 1032D` and see the verdict in your terminal.

## Install

You need **Linux or macOS**, and **Chrome, Chromium, Brave, Edge or Vivaldi**.

**1. Install the command**

On Ubuntu or Debian:

```bash
sudo apt install g++ time util-linux pipx
pipx install cfast && pipx ensurepath
```

On macOS, with [Homebrew](https://brew.sh):

```bash
brew install gcc pipx
pipx install cfast && pipx ensurepath
```

Open a new terminal afterwards. Prefer [uv](https://docs.astral.sh/uv/)? Use `uv tool install cfast`.

**2. Connect your browser** (once)

```bash
cfast setup
```

The extension came with cfast. This prints the path of its folder, then waits
while you add it:

1. Open `chrome://extensions` in your browser.
2. Turn on **Developer mode**, and leave it on.
3. Click **Load unpacked**, press `Ctrl+L` (`Cmd+Shift+G` on macOS), and paste the path.
4. Pin cfast from the puzzle-piece menu, so the button is always visible.

You should see `The cfast extension is connected.` If not, `cfast doctor` checks
every part and tells you what to fix.

## Use it

```bash
cfast new 1032D        # create 1032D.cpp from your template
                       # ... write your solution and save ...
cfast 1032D            # test it
cfast submit 1032D     # test it again, then submit it
```

### Get the samples

Press the cfast button on a problem. A green ✓ means the samples are ready, and
you can close the tab.

<img src="https://raw.githubusercontent.com/dhruvkshah75/cfast/main/docs/images/extension.png" alt="The cfast button with a green tick next to the address bar" width="620">

Forgot to press it? `cfast 1032D` reads the problem from an open tab, or opens
the page for a moment to read it.

### Test your code

cfast compiles your file and runs every sample. When one fails, you see the
input, your output, the right answer, and anything you printed to `cerr`.

<img src="https://raw.githubusercontent.com/dhruvkshah75/cfast/main/docs/images/wrong-answer.png" alt="A wrong answer, showing the input, the output and the expected output" width="560">

**Save and see.** Leave `cfast watch` running in a second terminal, and your code
is tested every time you save it.

### Submit

cfast submits **only if every sample passes**. It uses the browser where you are
already logged in, so it never asks for your password.

<img src="https://raw.githubusercontent.com/dhruvkshah75/cfast/main/docs/images/submit.png" alt="cfast submit showing passed samples and then Accepted" width="560">

### In a contest

```bash
cfast contest 1900     # makes 1900/ with a file for every problem, samples loaded
cd 1900
cfast watch            # tests whichever file you save
```

### Find a hidden bug

The samples pass, but Codeforces says wrong answer? `cfast stress 1032D` runs your
code against a slow but correct solution on random inputs, until they disagree.
The failing case is saved, so it is tested from then on.

<img src="https://raw.githubusercontent.com/dhruvkshah75/cfast/main/docs/images/stress.png" alt="cfast stress showing a small input where the answer is wrong" width="560">

The first run creates two small files for you to fill in: a random input
generator and the slow solution. [See how](https://github.com/dhruvkshah75/cfast/blob/main/docs/GUIDE.md#stress-testing).

## Commands

| Command | What it does |
| --- | --- |
| `cfast` | Test the `.cpp` file you saved last |
| `cfast 1032D` | Test `1032D.cpp` |
| `cfast watch` | Test again every time you save |
| `cfast submit 1032D` | Test, submit, and show the verdict |
| `cfast stress 1032D` | Look for a failing case with random tests |
| `cfast contest 1900` | Set up a folder for a whole contest |
| `cfast new 1032D` | Create `1032D.cpp` from your template |
| `cfast add 1032D` | Add your own test case |
| `cfast fetch 1032D` | Get the samples again (`--save` keeps them for offline use) |
| `cfast setup` | Connect the browser extension |
| `cfast doctor` | Check that everything works |
| `cfast --help` | Show everything else |

Handy options:

| Option | What it does |
| --- | --- |
| `--eps 1e-6` | Accept small differences in decimal answers |
| `--quiet` | Show details only for tests that fail |
| `--timeout 2` / `--memory 256` | Change the time (seconds) or memory (MiB) limit |
| `cfast submit --language "G++23"` | Choose another compiler (default: G++20) |
| `cfast submit --force` | Submit without testing first |

A problem ID can be `1032D`, `1032d`, `gym102001A`, or the problem's full URL.

## If something goes wrong

| You see | Do this |
| --- | --- |
| Anything unclear | Run `cfast doctor` |
| `cfast: command not found` | Run `pipx ensurepath` (or `uv tool update-shell`) and open a new terminal |
| `extension is not connected` | Open your browser, then run `cfast setup` and follow its steps |
| `not logged in to Codeforces` | Log in using the tab that opened, then submit again |
| `human check` or `checking your browser` | Finish the check in the tab that opened; cfast carries on by itself |
| `no language matching` | Copy a name from the list it prints into `--language` |
| Right answer marked `WA` | The problem may accept several answers. Add a [checker](https://github.com/dhruvkshah75/cfast/blob/main/docs/GUIDE.md#problems-with-many-right-answers), or check by hand and use `--force` |

**Firefox, WSL, or a Snap or Flatpak browser?** You can still test, but not
submit. See [other browsers](https://github.com/dhruvkshah75/cfast/blob/main/docs/GUIDE.md#other-browsers).

## Good to know

- **Private.** The extension works only on Codeforces pages and talks only to
  cfast on your computer. Samples stay in your browser's memory until you close it.
- **Passing the samples is not a guarantee.** Codeforces has hidden tests.
- **Not supported:** interactive problems, file input/output, and languages other than C++.
- **Rated contests:** check the current Codeforces rules before using any tool in one.

cfast is an independent project and is not affiliated with Codeforces.

## Feedback

Found a bug or have an idea? [Open an issue](https://github.com/dhruvkshah75/cfast/issues).
For a bug, include the command you ran and what it printed.

cfast is written in Python, with a small JavaScript browser extension. Want to
change something? Start with [How it works](https://github.com/dhruvkshah75/cfast/blob/main/docs/GUIDE.md#how-it-works).

## License

[GPL-3.0](https://github.com/dhruvkshah75/cfast/blob/main/LICENSE). The files in
`cfast/templates/` are an exception: use them in your own solutions however you
like, with no conditions.

<sub>The clip and screenshots show the real tool running on a local practice page, not on the live Codeforces site.</sub>
