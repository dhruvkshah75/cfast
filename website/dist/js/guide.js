/* The other pages. Each one puts a different part of the console to work. */
import { programs, SAMPLE, BIG } from './programs.js';
import { runs, sessions } from './runs.js';
import { parse, transcript } from './ansi.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = t => 1 - Math.pow(1 - t, 3);

/** Typing on any page still works the keys, and Enter still runs. */
const keys = (app, run) => key => {
  if (key === 'Enter') run({ typed: app.stage.player.typed !== 'cfast' });
  else app.stage.player.type(key);
};
const runOk = app => options => app.stage.player.play(programs.ok, { instant: app.still, ...options });

/* Install: the console starts in pieces and each step puts some of them back. */
export function install(main, app) {
  const steps = [...main.querySelectorAll('[data-step]')];
  const joins = [['base', 'board'], ['shell', 'glass', 'keys'], ['tray'], ['gauges', 'cartridge']];
  let begun = 0, ran = false;
  const machine = () => app.stage.machine;
  return {
    start() {
      machine().deal([SAMPLE]);
      app.stage.player.idle();
      begun = performance.now();
      if (!app.still) for (const name of joins.flat()) machine().separate(name, 1);
    },
    frame() {
      const { stage } = app;
      let together = true;
      steps.forEach((step, i) => {
        // On a small screen the console is above the steps, so it goes by time.
        const t = app.still ? 1 : stage.narrow
          ? clamp((performance.now() - begun - 500 - i * 420) / 620)
          : clamp((stage.height * 0.8 - step.getBoundingClientRect().top) / (stage.height * 0.36));
        for (const name of joins[i]) {
          const part = machine().parts[name], apart = 1 - ease(t);
          if (Math.abs(part.apart - apart) > 0.0005) { machine().separate(name, apart); stage.player.moved = true; }
        }
        if (t < 1) together = false;
      });
      if (together && !ran) { ran = true; runOk(app)(); }
    },
    leave() { if (app.stage) for (const name of joins.flat()) machine().separate(name, 0); },
    press: keys(app, runOk(app))
  };
}

/* Commands: the screen prints whatever the command being read about prints. */
export function commands(main, app) {
  const shows = {
    run: { type: 'cfast', output: runs.ok },
    listen: { type: 'cfast listen', output: sessions.listen },
    new: { type: 'cfast new 1A', output: sessions.create, then: player => player.swap({ file: '1A.cpp', name: 'Theatre Square', rating: 1000 }, app.still) },
    add: { type: 'cfast add 1A --input in.txt --output out.txt', output: sessions.add, then: player => { app.stage.machine.deal([SAMPLE, BIG]); if (!app.still) player.drop(1, true); } },
    clean: { type: 'cfast clean', output: sessions.clean }
  };
  for (const [id, { type, output }] of Object.entries(shows)) {
    // Small screens can't show the console beside the text, so print it here.
    const pre = Object.assign(document.createElement('pre'), { className: 'term transcript', tabIndex: 0 });
    pre.setAttribute('aria-label', `What ${type} prints`);
    const code = document.createElement('code');
    code.append(`$ ${type}\n`, transcript(output));
    pre.append(code);
    main.querySelector(`#${id}`)?.append(pre);
  }
  let showing = null;
  return {
    start() { app.stage.machine.deal([SAMPLE]); },
    shot(name) {
      const id = name.replace('c-', '');
      if (id === showing || !shows[id]) return;
      showing = id;
      const { player, machine } = app.stage;
      if (id !== 'add') machine.deal([SAMPLE]);
      if (id === 'run') { player.play(programs.ok, { instant: app.still }); return; }
      player.session(shows[id].type, parse(shows[id].output), app.still);
      shows[id].then?.(player);
    },
    press: keys(app, runOk(app))
  };
}

const quiet = (main, app) => ({
  start() { app.stage.machine.deal([SAMPLE]); app.stage.player.idle(); },
  press: keys(app, runOk(app))
});
export const privacy = quiet;
export const terms = quiet;

/* Not found: nothing in the slot, and cfast's own words for it. */
export function lost(main, app) {
  const say = () => app.stage.player.session('cfast 404', parse(runs.missing), app.still, 'fail');
  return {
    start() {
      app.stage.machine.deal([]);
      app.stage.machine.cartridge.visible = false;
      say();
    },
    leave() { if (app.stage) app.stage.machine.cartridge.visible = true; },
    press: keys(app, say)
  };
}
