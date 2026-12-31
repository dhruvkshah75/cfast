<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo-light.svg" alt="cfast" height="72">
  </picture>
</p>

<p align="center"><b>Test and submit Codeforces solutions without leaving your terminal.</b></p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#use-it">Use it</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#if-something-goes-wrong">Help</a> ·
  <a href="docs/GUIDE.md">Full guide</a>
</p>

![Clicking the extension, running cfast 9001A, then cfast submit 9001A until it shows Accepted](docs/demo.gif)

No copying samples. No pasting code into the submit page.

1. **Click** the cfast button on a problem.
2. **Run** `cfast 1032D` to test your code on its samples.
3. **Submit** with `cfast submit 1032D` and see the verdict in your terminal.

## Install

You need **Linux**, **Python 3.10+**, **g++**, and **Chrome, Chromium, Brave, Edge or Vivaldi**.

**1. Install the command**

```bash
sudo apt install python3 g++ git time util-linux
git clone https://github.com/dhruvkshah75/cfast.git ~/dev/cfast
cd ~/dev/cfast && ./install.sh
```

**2. Add the extension** (once)

1. Open `chrome://extensions` in your browser.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose `~/dev/cfast/extension`.
4. Pin cfast from the puzzle-piece menu, so the button is always visible.

**3. Check it**

```bash
cfast setup
```

You should see `The cfast extension is connected.`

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

<img src="docs/extension.png" alt="The cfast button with a green tick next to the address bar" width="620">

Forgot to press it? `cfast 1032D` reads the problem from an open tab, or opens
the page for a moment to read it.

### Test your code

cfast compiles your file and runs every sample. When one fails, you see the
input, your output, the right answer, and anything you printed to `cerr`.

<img src="docs/wrong-answer.png" alt="A wrong answer, showing the input, the output and the expected output" width="560">

### Submit

cfast submits **only if every sample passes**. It uses the browser where you are
already logged in, so it never asks for your password.

<img src="docs/submit.png" alt="cfast submit showing passed samples and then Accepted" width="560">

## Commands

| Command | What it does |
| --- | --- |
| `cfast` | Test the `.cpp` file you saved last |
| `cfast 1032D` | Test `1032D.cpp` |
| `cfast submit 1032D` | Test, submit, and show the verdict |
| `cfast new 1032D` | Create `1032D.cpp` from your template |
| `cfast add 1032D` | Add your own test case |
| `cfast fetch 1032D` | Get the samples again (`--save` keeps them for offline use) |
| `cfast setup` | Connect the extension, or check that it works |
| `cfast --help` | Show everything else |

Handy options:

| Option | What it does |
| --- | --- |
| `--eps 1e-6` | Accept small differences in decimal answers |
| `--timeout 2` / `--memory 256` | Change the time (seconds) or memory (MiB) limit |
| `cfast submit --language "G++23"` | Choose another compiler (default: G++20) |
| `cfast submit --force` | Submit without testing first |

A problem ID can be `1032D`, `1032d`, `gym102001A`, or the problem's full URL.

## If something goes wrong

| You see | Do this |
| --- | --- |
| `cfast: command not found` | Add `export PATH="$HOME/.local/bin:$PATH"` to `~/.bashrc` and open a new terminal |
| `extension is not connected` | Open your browser, then run `cfast setup` and follow its steps |
| `not logged in to Codeforces` | Log in using the tab that opened, then submit again |
| `human check` or `checking your browser` | Finish the check in the tab that opened; cfast carries on by itself |
| `no language matching` | Copy a name from the list it prints into `--language` |
| Right answer marked `WA` | The problem may accept several answers. Check by hand, then use `--force` |

**Firefox, WSL, or a Snap or Flatpak browser?** You can still test, but not
submit. See [other browsers](docs/GUIDE.md#other-browsers).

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

Want to change the code? Start with [How it works](docs/GUIDE.md#how-it-works).

<sub>The clip and screenshots show the real tool running on a local practice page, not on the live Codeforces site.</sub>
