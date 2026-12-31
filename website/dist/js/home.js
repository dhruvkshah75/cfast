/* The home page: each section of the tour drives one part of the console. */
import { programs, imports, files, SAMPLE, BIG } from './programs.js';
import { sessions } from './runs.js';
import { parse, transcript, summary } from './ansi.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

export function home(main, app) {
  const $ = selector => main.querySelector(selector);
  const listening = parse(sessions.listen);
  let ready = programs.ok;       // what Enter runs right now
  let picked = 'wa';             // selection in the "every way a run can end" list
  let step = 0;                  // progress through the overflow story
  let imported = 1;
  let file = '1A';
  let first;
  const live = () => app.stage && app.stage.machine;

  /* Run something on the console, or just note the result if there isn't one. */
  function run(program, options = {}) {
    ready = program;
    if (!live()) { app.setState(/PASSED/.test(summary(program.output)) ? 'pass' : 'fail'); return; }
    app.stage.player.play(program, { typed: true, instant: app.still, ...options });
  }
  const deal = cards => live() && app.stage.machine.deal(cards);

  function plug(id) {
    if (id === file) return;
    file = id;
    if (live()) app.stage.player.swap(files[id], app.still);
  }

  /* Hero */
  const button = $('[data-run]');
  button.addEventListener('click', () => { plug('1A'); run(programs.ok); });

  /* Samples */
  const importNote = $('#import-note');
  function showImports(animate) {
    if (!live()) return;
    const { player } = app.stage;
    player.idle();
    const count = imports.slice(0, imported).flatMap(item => item.cards);
    app.stage.machine.screen.show([[['dim', '~/cf$ '], ['', 'cfast listen']], ...listening.slice(0, imported + 1)], false);
    deal(count.slice().reverse());
    if (animate) player.drop(imports[imported - 1].cards.length);
  }
  $('[data-import]').addEventListener('click', () => {
    imported = imported >= imports.length ? 1 : imported + 1;
    const { id, cards } = imports[imported - 1];
    importNote.textContent = `Saved ${cards.length} ${cards.length === 1 ? 'sample' : 'samples'} for ${id}.`;
    showImports(!app.still);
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

  /* The overflow story */
  const story = $('[data-story]'), storyNote = $('[data-story-note]'), snippet = $('[data-fix]');
  const chapters = [
    { button: 'Add the big case', note: '1 of 1 passing.', program: programs.sample, cards: [SAMPLE], look: '' },
    { button: 'Fix the overflow', note: '1 of 2 passing. Got -1486618624.', program: programs.overflow, cards: [SAMPLE, BIG], look: 'failing' },
    { button: 'Start over', note: '2 of 2 passing.', program: programs.fixed, cards: [SAMPLE, BIG], look: 'fixed' }
  ];
  function tell(next, instant) {
    step = next;
    const now = chapters[step];
    story.textContent = now.button;
    storyNote.textContent = now.note;
    snippet.classList.toggle('failing', now.look === 'failing');
    snippet.classList.toggle('fixed', now.look === 'fixed');
    deal(now.cards);
    if (step === 1 && live() && !app.still) app.stage.player.drop(1, true);
    run(now.program, instant ? { instant: true } : {});
  }
  story.addEventListener('click', () => tell((step + 1) % 3, false));

  /* Scrolling to a part shows what that part does. */
  let showing = null;
  const enter = {
    hero() { plug('1A'); deal([SAMPLE]); ready = programs.ok; if (showing) app.stage.player.idle(); },
    samples() { plug('1A'); showImports(false); ready = programs.ok; },
    file() { deal([SAMPLE]); app.stage.player.idle(); ready = programs.ok; const chosen = main.querySelector('input[name="file"]:checked').value; if (chosen !== file) plug(chosen); else if (!app.still) app.stage.player.swap(files[file]); },
    verdict() { plug('1A'); deal([SAMPLE]); run(programs[picked], { typed: false }); },
    limits() { plug('1A'); deal([SAMPLE]); run(programs.tle, { typed: false }); },
    stderr() { plug('1A'); deal([SAMPLE]); run(programs.sample, { typed: false }); },
    custom() { plug('1A'); tell(0, true); },
    end() { plug('1A'); deal([SAMPLE]); ready = programs.ok; app.stage.player.idle(); }
  };

  return {
    /** The console is ready. Show it at work once, without being asked. */
    start() {
      deal([SAMPLE]);
      app.stage.player.idle();
      if (scrollY > innerHeight * 0.5) return;
      // Give the console a moment to arrive before it starts typing.
      first = setTimeout(() => { if (!app.stage.player.typed && showing === 'hero') run(programs.ok); }, app.still ? 0 : 750);
    },
    leave() { clearTimeout(first); },
    shot(name) {
      if (name === showing) return;
      const first = showing === null;
      if (!(first && name === 'hero')) enter[name]?.();
      showing = name;
    },
    press(key) {
      if (key === 'Enter') run(ready, { typed: app.stage.player.typed !== 'cfast' });
      else app.stage.player.type(key);
    },
    state(state) {
      if (state === 'pass' || state === 'fail') {
        button.textContent = 'Run it again';
        if (showing !== 'custom') app.announce(summary(ready.output));
      }
    }
  };
}
