/* The home page: each section of the tour drives one part of the console. */
import { programs, watching, imports, files, SAMPLE, FOUND } from './programs.js';
import { sessions, dealt } from './runs.js';
import { parse, transcript, summary } from './ansi.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

export function home(main, app) {
  const $ = selector => main.querySelector(selector);
  let ready = programs.ok;       // what Enter runs right now
  let picked = 'wa';             // selection in the "every way a run can end" list
  let imported = 1;
  let file = '1A';
  let fixed = false;             // has the overflow been fixed and saved?
  let first;
  const live = () => app.stage && app.stage.machine;
  const player = () => app.stage.player;
  const deal = cards => live() && app.stage.machine.deal(cards);

  /* Run something on the console, or just note the result if there isn't one. */
  function run(program, options = {}) {
    ready = program;
    if (!live()) { app.setState(program.effect === 'submit' || /PASSED/.test(summary(program.output)) ? 'pass' : 'fail'); return; }
    player().play(program, { typed: true, instant: app.still, ...options });
  }
  function plug(id) {
    if (id === file) return;
    file = id;
    if (live()) player().swap(files[id], app.still);
  }

  /* Hero */
  const button = $('[data-run]');
  button.addEventListener('click', () => { plug('1A'); run(programs.ok); });

  /* Samples */
  const extension = $('[data-import]'), importNote = $('#import-note');
  const loaded = () => imports.slice(0, imported).flatMap(item => item.cards).reverse();
  extension.addEventListener('click', () => {
    imported = imported >= imports.length ? 1 : imported + 1;
    const { id, cards } = imports[imported - 1];
    extension.classList.remove('ready');
    requestAnimationFrame(() => requestAnimationFrame(() => extension.classList.add('ready')));
    // The words are the extension's own tooltip.
    importNote.textContent = `${id} is ready. Run: cfast ${id}`;
    deal(loaded());
    if (live() && !app.still) player().drop(cards.length);
  });

  /* Files */
  main.querySelectorAll('input[name="file"]').forEach(input => input.addEventListener('change', () => plug(input.value)));

  /* Verdicts */
  const list = $('[data-programs]');
  for (const key of ['ok', 'wa', 'tle', 're', 'mem', 'ole', 'ce']) {
    const input = el('input', { type: 'radio', name: 'program', value: key, checked: key === picked });
    input.addEventListener('change', () => { picked = key; describe(); run(programs[key], { typed: false }); });
    list.append(el('label', {}, input, el('span', { textContent: programs[key].label })));
  }
  function describe() {
    const { line, note, output } = programs[picked];
    const full = el('pre', { className: 'term transcript', tabIndex: 0 }, el('code', {}, transcript(output)));
    full.setAttribute('aria-label', 'Full output');
    $('[data-program-note]').replaceChildren(el('pre', { className: 'term' }, el('code', { textContent: line })), el('p', { textContent: note }), full);
  }
  describe();

  /* Stress, watch, submit: one bug, found, fixed and sent */
  const stressNote = $('[data-stress-note]');
  function stress() {
    ready = programs.stress;
    stressNote.textContent = '';
    if (live()) player().storm(programs.stress, dealt, { instant: app.still });
    else app.setState('fail');
  }
  const save = $('[data-save]'), saveNote = $('[data-save-note]'), snippet = $('[data-fix]');
  function show(isFixed) {
    fixed = isFixed;
    snippet.classList.toggle('fixed', fixed);
    snippet.classList.toggle('failing', !fixed);
    save.textContent = fixed ? 'Put the bug back' : 'Fix it and save';
    saveNote.textContent = fixed ? '2 of 2 passing.' : 'Waiting for a save.';
  }
  function wait() {
    show(false);
    deal([SAMPLE, FOUND]);
    ready = programs.watch;
    if (live()) player().watching(programs.watch.command, parse(watching)[0]);
    else app.setState('pending');
  }
  save.addEventListener('click', () => {
    if (fixed) { wait(); return; }
    show(true);
    run(programs.watch, { typed: false, append: true });
  });
  const verdict = $('[data-verdict]');
  const outcome = program => parse(program.output).map(line => line.map(run => run[1]).join('')).find(text => /^Accepted|^cfast: not/.test(text)).replace('cfast: n', 'N');
  const send = key => { deal([SAMPLE, FOUND]); verdict.textContent = ''; run(programs[key]); };
  main.querySelectorAll('[data-play]').forEach(key => key.addEventListener('click', () => {
    if (key.dataset.play === 'stress') stress(); else send(key.dataset.play);
  }));
  show(false);

  /* Scrolling to a part shows what that part does. */
  let showing = null;
  const enter = {
    hero() { plug('1A'); deal([SAMPLE]); ready = programs.ok; player().idle(); },
    samples() { plug('1A'); player().idle(); deal(loaded()); ready = programs.ok; },
    file() {
      deal([SAMPLE]);
      ready = programs.ok;
      app.stage.machine.lineUp(Object.values(files));
      player().session('cfast contest 1', parse(sessions.contest), app.still);
      if (!app.still) player().tumble();
      plug(main.querySelector('input[name="file"]:checked').value);
    },
    verdict() { plug('1A'); deal([SAMPLE]); run(programs[picked], { typed: false }); },
    limits() { plug('1A'); deal([SAMPLE]); run(programs.tle, { typed: false }); },
    stderr() { plug('1A'); deal([SAMPLE]); run(programs.sample, { typed: false }); },
    stress() { plug('1A'); stress(); },
    watch() { plug('1A'); wait(); },
    submit() { plug('1A'); show(true); send('submit'); },
    end() { plug('1A'); deal([SAMPLE]); ready = programs.ok; player().idle(); }
  };

  return {
    /** The console is ready. Show it at work once, without being asked. */
    start() {
      deal([SAMPLE]);
      player().idle();
      if (scrollY > innerHeight * 0.5) return;
      // Give the console a moment to arrive before it starts typing.
      first = setTimeout(() => { if (!player().typed && showing === 'hero') run(programs.ok); }, app.still ? 0 : 750);
    },
    leave() { clearTimeout(first); },
    shot(name) {
      if (name === showing) return;
      const opening = showing === null && name === 'hero';
      showing = name;
      if (!opening) enter[name]?.();
    },
    press(key) {
      if (key !== 'Enter') { player().type(key); return; }
      if (ready === programs.stress) stress();
      else if (ready === programs.watch) save.click();
      else run(ready, { typed: player().typed !== 'cfast' });
    },
    state(state) {
      if (state !== 'pass' && state !== 'fail') return;
      button.textContent = 'Run it again';
      if (ready === programs.stress) { stressNote.textContent = 'Failed on random test 7.'; return; }
      if (ready === programs.submit || ready === programs.refused) verdict.textContent = outcome(ready);
      else app.announce(summary(ready.output));
    }
  };
}
