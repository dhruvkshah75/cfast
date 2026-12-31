/*
 * Output recorded from the real cfast, colour codes included. Nothing in this
 * file is written by hand. Everything ran in /home/you/cf on Linux, with the
 * programs shown on the site; timings are from that machine.
 *
 * Commands that use the browser ran with the real extension in Chromium, on a
 * local practice page standing in for Codeforces. That includes `submit`.
 */
export const runs = {
  ok: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.003s wall, 3.31 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[1;32mPASSED: 1/1 passed\x1b[0m`,
  wa: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: WA (0.000s CPU, 0.003s wall, 3.40 MiB peak RSS)\x1b[0m
\x1b[36m--input--\x1b[0m
6 6 4
--got--
1
--expected--
4
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  tle: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: TLE (1.000s CPU, 1.019s wall, 3.06 MiB peak RSS)\x1b[0m
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  re: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: RE (exit 139) (0.000s CPU, 0.004s wall, 3.06 MiB peak RSS)\x1b[0m
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  mem: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: RE (exit 134) (0.070s CPU, 0.115s wall, 131.74 MiB peak RSS)\x1b[0m
Allocation failed: check input and allocation sizes. The address-space cap may also deny an allocation; bad_alloc alone does not prove MLE.
\x1b[36m--stderr--\x1b[0m
\x1b[31mterminate called after throwing an instance of 'std::bad_alloc'
  what():  std::bad_alloc\x1b[0m
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  ole: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: OLE (0.150s CPU, 0.164s wall, 3.10 MiB peak RSS)\x1b[0m
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  ce: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
/home/you/cf/1A.cpp: In function ‘int main()’:
/home/you/cf/1A.cpp:6:23: error: expected ‘;’ before ‘cout’
    6 |     cin >> n >> m >> a
      |                       ^
      |                       ;
    7 |     cout << ((n + a - 1) / a) * ((m + a - 1) / a) << '\\n';
      |     ~~~~               
\x1b[1;31mFAILED: compile error\x1b[0m`,
  sample: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.003s wall, 3.45 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 2 2 \x1b[0m
\x1b[1;32mPASSED: 1/1 passed\x1b[0m`,
  stress: `compiling 1A.cpp ...
comparing 1A.cpp with 1A_brute.py on 300 random tests ...
\x1b[1;31mtest seed 7: WA (0.000s CPU, 0.004s wall, 3.45 MiB peak RSS)\x1b[0m
\x1b[36m--input--\x1b[0m
19773 682555 1
--got--
611258127
--expected--
13496160015
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 19773 682555 \x1b[0m
\x1b[1;31mFAILED on random test 7, after 6 passed\x1b[0m
Saved as custom test 1. From now on, cfast 1A runs it too.`,
  refused: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.004s wall, 3.57 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 2 2 \x1b[0m
\x1b[1;31mtest custom/1: WA (0.000s CPU, 0.004s wall, 3.45 MiB peak RSS)\x1b[0m
\x1b[36m--input--\x1b[0m
19773 682555 1
--got--
611258127
--expected--
13496160015
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 19773 682555 \x1b[0m
\x1b[1;31mFAILED: 1/2 passed (1 failed)\x1b[0m
cfast: not submitted: fix the failing tests, or use --force to skip them`,
  watch: `watching every .cpp in cf/. Save one to test it. Press Ctrl+C to stop.

\x1b[1;36m=== 1A.cpp at 12:20:45 ===\x1b[0m
problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.004s wall, 3.56 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 2 2 \x1b[0m
\x1b[1;32mtest custom/1: OK (0.000s CPU, 0.003s wall, 3.58 MiB peak RSS)\x1b[0m
--got--
13496160015
--expected--
13496160015
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 19773 682555 \x1b[0m
\x1b[1;32mPASSED: 2/2 passed\x1b[0m

stopped watching`,
  submit: `problem 1A: ~/cf/1A.cpp
samples: 1 already loaded
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.004s wall, 3.59 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 2 2 \x1b[0m
\x1b[1;32mtest custom/1: OK (0.000s CPU, 0.003s wall, 3.52 MiB peak RSS)\x1b[0m
--got--
13496160015
--expected--
13496160015
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 19773 682555 \x1b[0m
\x1b[1;32mPASSED: 2/2 passed\x1b[0m
submitting 1A.cpp to 1A ...
submitted, waiting for the verdict ...
Running on test 3
\x1b[1;32mAccepted (15 ms, 0 KB)\x1b[0m
https://codeforces.com/contest/1/submission/1002`
};

export const sessions = {
  setup: `Registered with: Chromium
\x1b[1;32mThe cfast extension is connected.\x1b[0m`,
  doctor: `\x1b[1;32mok\x1b[0m    Python: 3.13.18
\x1b[1;32mok\x1b[0m    C++ compiler: 13.3.0
\x1b[1;32mok\x1b[0m    GNU time and prlimit: /usr/bin/time
\x1b[1;32mok\x1b[0m    cfast command: /home/you/.local/bin/cfast
\x1b[1;32mok\x1b[0m    browser: Chromium
\x1b[1;32mok\x1b[0m    extension: connected, version 1.1.0
\x1b[1;32mEverything works.\x1b[0m`,
  create: `created /home/you/cf/1A.cpp`,
  fetch: `fetching 4C ...
samples: 2 from Codeforces
ready: C. Registration system. Run: cfast 4C`,
  save: `fetching 1B ...
samples: 1 from Codeforces
saved 1 tests for 1B
ready: B. Spreadsheet. Run: cfast 1B`,
  contest: `opening contest 1 in your browser ...
1A.cpp  Theatre Square
samples: 1 already loaded
1B.cpp  Spreadsheet
samples: 1 already loaded
1C.cpp  Ancient Berland Circus
samples: 1 from Codeforces
\x1b[1;32mready: 3 of 3 problems have samples\x1b[0m
Next: cd 1 && cfast watch`,
  add: `saved custom test 1 for 1A`,
  clean: `would remove 1B: 2 test files (26.0 B)
would remove 4C: 4 test files (118.0 B)
Preview: 6 test files in 2 problems (144.0 B). Your custom cases are kept.
Add --yes to delete them. cfast can fetch samples again.`,
  missing: `cfast: invalid problem ID: '404'; expected e.g. 1032D, 1234B1 or gym102001A`
};

/** The random tests of that stress run, from the same generator and seeds. */
export const dealt = [
  { name: 'seed 1', input: '73 5 8', output: '10' },
  { name: 'seed 2', input: '1 6 95', output: '1' },
  { name: 'seed 3', input: '607 17505052 79158', output: '222' },
  { name: 'seed 4', input: '311 7 2600004', output: '1' },
  { name: 'seed 5', input: '274281999 90499 3893016', output: '71' },
  { name: 'seed 6', input: '882566438 8 604', output: '1461203' },
  { name: 'seed 7', input: '19773 682555 1', output: '13496160015' }
];
