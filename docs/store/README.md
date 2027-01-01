# Publishing cfast

The command goes to PyPI and the extension to the Chrome Web Store. Publish the
command first, so that the store's reviewers can install it.

## The command

1. Change `__version__` in `cfast/__init__.py` and merge.
2. Push a tag with the same number, such as `v1.2.0`. The Release workflow tests,
   publishes to PyPI and creates a GitHub release.

PyPI needs this once, under **Publishing**: a trusted publisher for owner
`dhruvkshah75`, repository `cfast`, workflow `release.yml`, environment `pypi`.

## The extension

It needs a new upload only when something in `extension/` changed.

1. Raise `version` in `extension/manifest.json`. Keep its first number the same as
   cfast's, unless older versions of cfast can no longer work with it.
2. Run `python3 tools/pack_extension.py`.
3. Upload `dist/cfast-extension.zip` in the
   [developer dashboard](https://chrome.google.com/webstore/devconsole) and submit
   it for review.

**First upload only.** The store chooses the extension's ID. Copy the public key
from the **Package** tab into `key` in `extension/manifest.json`, and the item ID
into `EXTENSION_ID` in `cfast/browser/install.py` and the store links in
`README.md` and `website/dist/`. Do this before the first release of the command.

## Store listing

**Summary** comes from `description` in the manifest. **Category:** Developer Tools.
**Images:** `screenshot-1.png` and `screenshot-2.png` in this folder.

**Description**

> Test and submit Codeforces solutions without leaving your terminal.
>
> This extension connects Codeforces in your browser to cfast, a free, open-source
> command for Linux and macOS. It does nothing without that command. Install it
> first: https://cfast.vercel.app/install.html
>
> • Press the button on a problem, and its samples are ready in your terminal.
> • Run "cfast 1032D" to compile your C++ and test it on every sample.
> • Run "cfast submit 1032D" to submit from your own logged-in browser and see the
>   verdict in your terminal. It submits only when you ask, and only if the samples
>   pass.
>
> It works only on Codeforces pages, talks only to cfast on your own computer, and
> never asks for your password.
>
> cfast is an independent project and is not affiliated with Codeforces.

**Single purpose**

> Connect Codeforces pages to the cfast command on the user's computer, so that the
> user can load samples and submit solutions from the terminal.

**Permissions**

| Permission | Reason |
| --- | --- |
| `nativeMessaging` | Exchanges samples, code and verdicts with the cfast command that the user installed. This is the extension's only connection. |
| `scripting` | Reads the problem statement's samples and limits, fills in the submit form, and reads the verdict, on Codeforces pages. |
| `storage` | Holds loaded samples in session memory until the browser closes. |
| `alarms` | Reconnects to the cfast command if the connection was lost. |
| Host access to `codeforces.com` | These are the only pages it reads or opens for cfast. |

**Remote code:** No.

**Data use:** declare *Website content*, because it reads Codeforces pages and
passes them to the local command. Nothing is sent to the developer or sold.

**Privacy policy:** https://cfast.vercel.app/privacy.html

**Test instructions**

> The extension needs its companion command on Linux or macOS.
> 1. Ubuntu: sudo apt install g++ time util-linux pipx && pipx install cfast && pipx ensurepath
>    macOS: brew install gcc pipx && pipx install cfast && pipx ensurepath
> 2. Open a new terminal and run: cfast setup
> 3. Open https://codeforces.com/problemset/problem/1/A and press the cfast button.
>    A green tick appears.
> 4. Run: cfast new 1A && cfast 1A
>    It compiles the empty template and tests it on the sample. "WA" is expected.
> Steps 1 to 4 need no account. Submitting needs a free Codeforces account.
> Without the command, pressing the button opens the install page.
