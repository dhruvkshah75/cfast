/*
 * Output recorded from the real cfast, colour codes included. Nothing in this
 * file is written by hand. The runs use problem 1A with the programs shown on
 * the site, from /home/you/cf, on Linux. Timings are from that machine.
 */
export const runs = {
  ok: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.011s wall, 3.34 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[1;32mPASSED: 1/1 passed\x1b[0m`,
  wa: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: WA (0.000s CPU, 0.011s wall, 3.40 MiB peak RSS)\x1b[0m
\x1b[36m--input--\x1b[0m
6 6 4
--got--
1
--expected--
4
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  tle: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: TLE (0.990s CPU, 1.010s wall, 3.09 MiB peak RSS)\x1b[0m
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  re: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: RE (exit 139) (0.000s CPU, 0.012s wall, 3.07 MiB peak RSS)\x1b[0m
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  mem: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: RE (exit 134) (0.070s CPU, 0.092s wall, 131.68 MiB peak RSS)\x1b[0m
Allocation failed: check input and allocation sizes. The address-space cap may also deny an allocation; bad_alloc alone does not prove MLE.
\x1b[36m--stderr--\x1b[0m
\x1b[31mterminate called after throwing an instance of 'std::bad_alloc'
  what():  std::bad_alloc\x1b[0m
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  ole: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;31mtest 1: OLE (0.200s CPU, 0.230s wall, 3.27 MiB peak RSS)\x1b[0m
\x1b[1;31mFAILED: 0/1 passed (1 failed)\x1b[0m`,
  ce: `problem 1A: /home/you/cf/1A.cpp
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
  sample: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.013s wall, 3.50 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 2 2 \x1b[0m
\x1b[1;32mPASSED: 1/1 passed\x1b[0m`,
  overflow: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.012s wall, 3.52 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 2 2 \x1b[0m
\x1b[1;31mtest custom/1: WA (0.000s CPU, 0.012s wall, 3.54 MiB peak RSS)\x1b[0m
\x1b[36m--input--\x1b[0m
1000000000 1000000000 1
--got--
-1486618624
--expected--
1000000000000000000
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 1000000000 1000000000 \x1b[0m
\x1b[1;31mFAILED: 1/2 passed (1 failed)\x1b[0m`,
  fixed: `problem 1A: /home/you/cf/1A.cpp
limits: 1s CPU, 256 MiB address space; wall guard 3s
compiling 1A.cpp ...
\x1b[1;32mtest 1: OK (0.000s CPU, 0.012s wall, 3.51 MiB peak RSS)\x1b[0m
--got--
4
--expected--
4
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 2 2 \x1b[0m
\x1b[1;32mtest custom/1: OK (0.000s CPU, 0.011s wall, 3.48 MiB peak RSS)\x1b[0m
--got--
1000000000000000000
--expected--
1000000000000000000
\x1b[36m--debug (stderr)--\x1b[0m
\x1b[33m[1A.cpp:47] (down, across): 1000000000 1000000000 \x1b[0m
\x1b[1;32mPASSED: 2/2 passed\x1b[0m`,
  missing: `cfast: source file not found: 404.cpp`
};

export const sessions = {
  listen: `listening on http://127.0.0.1:27121 ...
saved 1 tests for 1A (A. Theatre Square)
saved 2 tests for 4C (C. Registration System)
saved 3 tests for 455A (A. Boredom)
saved 1 tests for 1B (B. Spreadsheet)
saved 1 tests for 2B (B. The least round way)`,
  create: `created /home/you/cf/1A.cpp`,
  add: `saved custom test 1 for 1A`,
  clean: `would remove 1B: 2 sample files (26.0 B)
would remove 2B: 2 sample files (27.0 B)
Preview: 4 sample files in 2 problems (53.0 B of sample data). Custom cases are kept.
Use --yes to apply this cleanup. Removed downloads can be re-imported with Competitive Companion.`,
  cleaned: `removed 1B: 2 sample files (26.0 B)
removed 2B: 2 sample files (27.0 B)
Removed: 4 sample files in 2 problems (53.0 B of sample data). Custom cases are kept.`
};
