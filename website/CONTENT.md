# Content and design notes

Source of truth: the repository README, `cf.py`, and `install.sh`. This file
records what the site may claim and why it looks the way it does.

## Who it is for

C++ competitive programmers on Linux or WSL who solve in their own editor. The
one thing the site wants them to do is install the tool.

## Facts, in order of importance

1. Bare `cfast` compiles and tests the most recently saved `.cpp` in the current
   folder. That is six keystrokes including Enter, which is the headline.
2. `cfast listen` receives samples and limits from Competitive Companion on port
   27121. It accepts connections only from the same machine.
3. Solutions stay in the user's folders. Samples and custom cases live under
   `~/.cf/tests/<ID>/`. Compiled programs are deleted after each run.
4. Each test shows got and expected output, CPU time, wall time and peak memory,
   on passes as well as failures. Debug output is separate from checked output.
5. Verdicts are OK, WA, TLE, MLE, RE and OLE. A compile error stops the run.
6. Limits come from the problem and can be overridden. The memory limit is a hard
   cap on address space, so a program that asks for too much normally fails to
   allocate and is reported as RE with an explanation. The site shows that real
   result and doesn't invent an MLE one.
7. Custom cases survive importing a problem again. Cleanup only previews until
   `--yes`. A full reset also deletes custom cases.
8. It needs Linux or WSL, Python 3.10+, a C++20 `g++`, GNU time, prlimit and Git.
   Saved cases run offline.
9. Interactive problems, file input and output, and special checkers are not
   supported. Passing locally doesn't guarantee acceptance.

No license, testimonials, user counts, benchmarks or exact judge parity are
claimed. The repository doesn't currently contain a license.

## The running example

Problem 1A, Theatre Square. Its sample passes with `int`, and a billion by a
billion overflows, which makes the case for custom tests with a bug most readers
have met. Ratings on the cartridges are from the Codeforces problemset.

## Landing page

Hero with a live run, then a tour where each section is one part of the console:
importing samples, your own file, every way a run can end, limits, debug output,
and the overflow story. Then the five commands, a short install, questions, and
a closing call to install.

## Design

- **One object.** The console carries the page. There are no icons, cards or
  decorative gradients around it.
- **Colour is state.** Amber `#ffc933` is waiting, mint `#b9efcd` passed, blush
  `#ffc9bf` failed. Everything else is black and white. Cartridges use the
  Codeforces rank colours.
- **Type.** Special Gothic Expanded One for headings and keycaps, Special Gothic
  for text, Spline Sans Mono for code and the screen.
- **Buttons are keys.** They have a thick lower edge and sink when pressed.
- **Terminal cells.** Anything that changes the page does it in character cells:
  a result spreads from the Enter key, pages wipe and print, and section edges
  break up as they arrive.
- **Motion answers the visitor.** One run plays by itself when the landing page
  opens. After that, things move because of scrolling, typing or a click.

## Voice

Plain and direct, second person, sentence case. Say what happens, not how good it
is. Buttons name the action, and errors say how to fix the problem.
