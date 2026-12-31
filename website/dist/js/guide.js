/* The other pages. Each one puts a different part of the console to work. */
import { programs, watching, files, SAMPLE, FOUND } from './programs.js';
import { runs, sessions, dealt } from './runs.js';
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
  const joins = [['base', 'board', 'shell', 'glass', 'keys'], ['tray', 'submit'], ['gauges', 'cartridge']];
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
          ? clamp((performance.now() - begun - 500 - i * 480) / 640)
          : clamp((stage.height * (i ? 0.8 : 0.62) - step.getBoundingClientRect().top) / (stage.height * (i ? 0.36 : 0.42)));
        for (const name of joins[i]) {
          const part = machine().parts[name], apart = 1 - ease(t);
          if (Math.abs(part.apart - apart) > 0.0005) { machine().separate(name, apart); stage.player.moved = true; }
        }
        if (t < 1) together = false;
      });
      if (together && !ran) { ran = true; app.stage.player.session('cfast setup', parse(sessions.setup), app.still, 'pass'); }
    },
    leave() { if (app.stage) for (const name of joins.flat()) machine().separate(name, 0); },
    press: keys(app, runOk(app))
  };
}

/* Commands: the screen prints whatever the command being read about prints. */
export function commands(main, app) {
  const shows = {
    run: { type: 'cfast', output: runs.ok },
    watch: { type: 'cfast watch', output: runs.watch.split('\n\nstopped')[0] },
    submit: { type: 'cfast submit 1A', output: runs.submit },
    stress: { type: 'cfast stress 1A', output: runs.stress },
    contest: { type: 'cfast contest 1', output: sessions.contest },
    files: { type: 'cfast fetch 4C', output: sessions.fetch },
    clean: { type: 'cfast clean', output: sessions.clean },
    setup: { type: 'cfast doctor', output: sessions.doctor }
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
  let showing = null, save;
  const still = () => app.still;
  const act = {
    run: player => player.play(programs.ok, { instant: still() }),
    watch(player) {
      app.stage.machine.deal([SAMPLE, FOUND]);
      player.watching('cfast watch', parse(watching)[0]);
      save = setTimeout(() => player.play(programs.watch, { typed: false, append: true, instant: still() }), still() ? 0 : 2200);
    },
    submit(player) { app.stage.machine.deal([SAMPLE, FOUND]); player.play(programs.submit, { instant: still() }); },
    stress: player => player.storm(programs.stress, dealt, { instant: still() }),
    contest(player) {
      app.stage.machine.lineUp(Object.values(files));
      player.session('cfast contest 1', parse(sessions.contest), still());
      if (!still()) player.tumble();
    }
  };
  return {
    start() { app.stage.machine.deal([SAMPLE]); },
    leave() { clearTimeout(save); },
    shot(name) {
      const id = name.replace('c-', '');
      if (id === showing || !shows[id]) return;
      showing = id;
      clearTimeout(save);
      const { player, machine } = app.stage;
      machine.deal([SAMPLE]);
      if (act[id]) act[id](player);
      else player.session(shows[id].type, parse(shows[id].output), still());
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
  const say = () => app.stage.player.session('cfast 404', parse(sessions.missing), app.still, 'fail');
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
