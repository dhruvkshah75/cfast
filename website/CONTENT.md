# Content and design notes

Source of truth: the repository README, `docs/GUIDE.md`, and the code. This file
records what the site may claim and why it looks the way it does.

## Who it is for

C++ competitive programmers on Linux and macOS who solve in their own editor. The one thing
the site wants them to do is install the tool.

## Facts, in order of importance

1. Bare `cfast` compiles and tests the `.cpp` saved last in the current folder.
   That is six keystrokes including Enter, which is the headline.
2. The cfast extension loads a problem's samples and limits with one click. If it
   wasn't pressed, cfast reads the open tab or opens the page for a moment.
3. `cfast submit` tests first and sends the code only if every case passes. It uses
   the browser where the user is already logged in, never asks for a password,
   presses Submit once and never retries.
4. `cfast watch` tests on every save. `cfast contest` creates a folder with a file
   for every problem. `cfast stress` compares with a slow solution on random
   inputs and keeps the case that fails.
5. Each test shows got and expected output, CPU time, wall time and peak memory,
   on passes as well as failures. Debug output is separate from checked output.
6. Verdicts are OK, WA, TLE, MLE, RE and OLE. A compile error stops the run.
7. Limits come from the problem and can be overridden. The memory limit is a hard
   cap on address space, so a program that asks for too much normally fails to
   allocate and is reported as RE with an explanation. The site shows that real
   result and doesn't invent an MLE one. macOS has no such cap: memory is checked
   when the program ends and reported as MLE.
8. Samples stay in the browser until it closes unless saved with `--save`. Cleanup
   only previews until `--yes`.
9. It needs Linux (with GNU time and prlimit) or macOS (with Homebrew's GCC),
   Python 3.10+, a C++20 `g++`, and Chrome,
   Chromium, Brave, Edge or Vivaldi. With Firefox, WSL, Snap or Flatpak browsers it
   can test but not submit, using Competitive Companion.
10. Interactive problems, file input and output, and other languages are not
    supported. Problems with many right answers need a checker. Passing locally
    doesn't guarantee acceptance.

No testimonials, user counts, benchmarks or exact judge parity are
claimed. The license is GPL-3.0. Anyone thinking of
using cfast in a rated contest is told to check the current Codeforces rules.

## The running example

Problem 1A, Theatre Square. Its sample passes with `int`, but large inputs
overflow, a bug most readers have met. The tour tells it as one story: stress finds
the overflow on its seventh random test, watch re-tests the fix on save, and submit
refuses the bug but sends the fix. All of it is recorded output.

## Landing page

Hero with a live run, then a tour where each section is one part of the console:
loading samples, your files and a whole round, every way a run can end, limits,
debug output, stress, watch and submit. Then the other commands, a short install,
questions, and a closing call to install.

## Design

- **One object.** The console carries the page. There are no icons, cards or
  decorative gradients around it.
- **Colour is state.** Amber `#ffc933` is waiting, mint `#b9efcd` passed, blush
  `#ffc9bf` failed. Everything else is black and white. Cartridges use the
  Codeforces rank colours.
- **Mark.** A flat version of the project logo: a dark window with `>` and a green
  tick. The extension button on the page uses the same mark.
- **Type.** Special Gothic Expanded One for headings and keycaps, Special Gothic
  for text, Spline Sans Mono for code and the screen.
- **Buttons are keys.** They have a thick lower edge and sink when pressed.
- **Terminal cells.** Anything that changes the page does it in character cells:
  a result spreads from the Enter key, a ring crosses the window from the link
  that was pressed, and section edges break up while they move. Each runs straight
  through to its end. None may pause part of the way or rest half done.
- **Motion answers the visitor.** One run plays by itself when the landing page
  opens. After that, things move because of scrolling, typing or a click.

## Voice

Plain and direct, second person, sentence case. Say what happens, not how good it
is. Buttons name the action, and errors say how to fix the problem.
