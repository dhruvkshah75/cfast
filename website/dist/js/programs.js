/*
 * What the console can run. `line` is the part of a solution to problem 1A
 * that decides the result, and `output` is what cfast printed for it. `spent`
 * is how long a card stays in the machine and `effect` how the machine reacts.
 */
import { runs } from './runs.js';

export const programs = {
  ok: {
    label: 'Correct', output: runs.ok, spent: 0.2,
    line: 'cout << ((n + a - 1) / a) * ((m + a - 1) / a);',
    note: 'Everything matches, so the run ends green. You still see what was printed and what was expected, even on a pass.'
  },
  wa: {
    label: 'Wrong answer', output: runs.wa, spent: 0.2,
    line: 'cout << (n / a) * (m / a);',
    note: 'It rounds down instead of up. You get the input, your output and the expected output, one under the other.'
  },
  tle: {
    label: 'Too slow', output: runs.tle, spent: 1.05, effect: 'overtime',
    line: 'for (long long s = 0; s < 1LL << 40; s++)',
    note: 'It tries a trillion things. cfast stops it when the problem’s CPU limit runs out.'
  },
  re: {
    label: 'Crashes', output: runs.re, spent: 0.16, effect: 'crash',
    line: 'vector<int> side;  cout << side[n];',
    note: 'It reads past the end of an empty vector. RE comes with the exit status, and 139 is a segmentation fault.'
  },
  mem: {
    label: 'Too much memory', output: runs.mem, spent: 0.95, effect: 'burst',
    line: 'while (a) tiles.push_back(a);',
    note: 'The memory limit is a hard cap, so the allocation itself fails. cfast tells you that rather than guessing at MLE.'
  },
  ole: {
    label: 'Endless output', output: runs.ole, spent: 0.85, effect: 'pour',
    line: "while (a) cout << a << '\\n';",
    note: 'It never stops printing. Output is cut off at 8 MiB, so a runaway loop can’t fill your disk.'
  },
  ce: {
    label: 'Doesn’t compile', output: runs.ce, spent: 0, effect: 'reject',
    line: 'cin >> n >> m >> a',
    note: 'A missing semicolon. Nothing runs, and you see g++’s own message with the line to fix.'
  },
  sample: { output: runs.sample, spent: 0.2 },
  stress: { command: 'cfast stress 1A', output: runs.stress },
  // A watch session: its first line appears at once, the rest after a save.
  watch: { command: 'cfast watch', output: runs.watch.split('\n').slice(1).join('\n').split('\n\nstopped')[0], spent: 0.2 },
  submit: { command: 'cfast submit 1A', output: runs.submit, spent: 0.2, effect: 'submit' },
  refused: { command: 'cfast submit 1A', output: runs.refused, spent: 0.2, effect: 'locked' }
};
export const watching = runs.watch.split('\n')[0];

export const SAMPLE = { name: '1', input: '6 6 4', output: '4' };
export const FOUND = { name: 'custom/1', input: '19773 682555 1', output: '13496160015' };

/** Problems for the extension button to load, with their samples. */
export const imports = [
  { id: '1A', cards: [SAMPLE] },
  { id: '4C', cards: [{ name: '4C/1', input: '4 abacaba acaba …', output: 'OK OK abacaba1 OK' }, { name: '4C/2', input: '6 first first …', output: 'OK first1 OK …' }] },
  { id: '455A', cards: [{ name: '455A/1', input: '2  1 2', output: '2' }, { name: '455A/2', input: '3  1 2 3', output: '4' }, { name: '455A/3', input: '9  1 2 1 3 2 2 …', output: '10' }] },
  { id: '1B', cards: [{ name: '1B/1', input: '2 R23C55 BC23', output: 'BC23 R23C55' }] },
  { id: '1C', cards: [{ name: '1C/1', input: '0 0  1 1  0 1', output: '1.00000000' }] }
];

/** Contest 1, with names and ratings from the Codeforces problemset. */
export const files = {
  '1A': { file: '1A.cpp', name: 'Theatre Square', rating: 1000 },
  '1B': { file: '1B.cpp', name: 'Spreadsheet', rating: 1600 },
  '1C': { file: '1C.cpp', name: 'Ancient Berland Circus', rating: 2100 }
};
