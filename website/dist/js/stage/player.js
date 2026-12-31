/*
 * Turns a recorded run into movement: keys go down, cards feed in, needles
 * climb, lines print, lamps light. The words on the screen always come from
 * runs.js; this file only decides when each one appears.
 */
import { InstancedMesh, Matrix4, MeshPhysicalMaterial, Quaternion, RoundedBoxGeometry, Vector3, Euler } from '../../vendor/three-r188.min.js';
import { parse } from '../ansi.js';
import { LAYOUT } from './machine.js';

const PROMPT = ['dim', '~/cf$ '];

/** A value that chases a target with a little overshoot, like a real needle. */
class Spring {
  constructor(value = 0, stiffness = 170, damping = 15) {
    this.value = this.target = value;
    this.speed = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }
  step(dt) {
    const pull = (this.target - this.value) * this.stiffness - this.speed * this.damping;
    this.speed += pull * dt;
    this.value += this.speed * dt;
    const still = Math.abs(this.speed) < 0.002 && Math.abs(this.target - this.value) < 0.0006;
    if (still) { this.value = this.target; this.speed = 0; }
    return !still;
  }
  jump(value) { this.value = this.target = value; this.speed = 0; }
}

/** Split parsed output into the part before the tests, each test, and the end. */
export function chapters(output) {
  const lines = parse(output);
  const text = line => line.map(run => run[1]).join('');
  const head = [], tests = [], tail = [];
  for (const line of lines) {
    const t = text(line);
    if (/^test /.test(t)) {
      const stats = /\(([\d.]+)s CPU, ([\d.]+)s wall, ([\d.]+) MiB/.exec(t) || [];
      tests.push({ lines: [line], pass: / OK \(/.test(t), cpu: Number(stats[1] || 0), memory: Number(stats[3] || 0) });
    } else if (tail.length || /^(PASSED|FAILED)/.test(t)) tail.push(line);
    else if (tests.length && !tail.length) tests[tests.length - 1].lines.push(line);
    else head.push(line);
  }
  return { head, tests, tail, pass: tail.length > 0 && /^PASSED/.test(text(tail[0])) };
}

export class Player {
  constructor(machine, scene, { onState = () => {}, onPrint = () => {} } = {}) {
    this.machine = machine;
    this.onState = onState;
    this.onPrint = onPrint;
    this.queue = [];
    this.clock = 0;
    this.typed = '';
    this.busy = false;
    this.press = Object.fromEntries(Object.keys(machine.keys).map(key => [key, new Spring(0, 900, 42)]));
    this.held = {};
    this.cpu = new Spring(0, 210, 17);
    this.memory = new Spring(0, 210, 17);
    this.lift = new Spring(0, 130, 12);
    this.tilt = new Spring(0, 150, 9);
    this.shake = 0;
    this.guard = new Spring(0, 120, 13);
    this.throw = new Spring(0, 420, 26);
    this.slides = [];
    this.sweep = null;
    this.pulse = false;
    this.moved = true;
    this.slips = [];
    this.paper = new InstancedMesh(
      new RoundedBoxGeometry(0.78, 0.02, 0.5, 2, 0.009),
      new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.7, envMap: machine.env, envMapIntensity: 0.8 }), 34
    );
    this.paper.count = 0;
    this.paper.castShadow = true;
    this.paper.frustumCulled = false;
    machine.group.add(this.paper);
    this.limits = { cpu: 1, memory: 256 };
  }

  at(time, action) { this.queue.push({ time, action }); }

  /** Stop whatever is going on and put every moving part back. */
  reset() {
    this.queue = [];
    this.clock = 0;
    this.busy = false;
    this.away = false;
    this.guard.target = this.throw.target = 0;
    this.machine.watch(false);
    this.pulse = false;
    this.sweep = null;
    this.slips.length = 0;
    this.falls = null;
    this.machine.cards.forEach(card => { card.lift = 0; });
    if (!this.change) this.lift.target = 0;
    this.tilt.target = 0;
    this.cpu.target = this.memory.target = 0;
    for (const key of Object.keys(this.press)) this.press[key].target = 0;
    this.machine.lamps.forEach((_, i) => this.machine.lamp(i, 'off'));
    this.machine.cards.forEach((card, i) => { this.slides[i] ||= new Spring(0, 260, 26); this.slides[i].target = 0; });
    this.machine.strip.slide = 0;
    this.machine.strip.show([]);
    this.moved = true;
  }

  /** Change the cartridge: up, swap, and back in with a thump. */
  swap(info, instant = false) {
    this.moved = true;
    if (instant) { this.change = null; this.machine.insert(info); return; }
    this.change = { info, t: 0, stage: 0 };
  }

  /** Let the newest cards fall into the tray, one after another. */
  drop(count, stay = false) {
    const { cards } = this.machine;
    this.falls = cards.map((card, i) => {
      const mine = stay ? i >= cards.length - count : i < count;
      card.lift = mine ? 9 : 0;
      return mine ? { wait: (stay ? i - (cards.length - count) : count - 1 - i) * 0.13, height: 3.4, speed: 0 } : null;
    });
    this.machine.placeCards();
    this.moved = true;
  }

  tap(key, hold = 0.09) {
    const spring = this.press[key];
    if (!spring) return;
    spring.target = 1;
    this.moved = true;
    this.held[key] = this.now + hold;
  }

  /** A clean prompt, waiting. */
  idle(lines = []) {
    this.reset();
    this.typed = '';
    this.machine.light('pending');
    this.machine.screen.show([...lines, [PROMPT]], true);
    this.onState('pending');
  }

  /** One letter from the visitor's own keyboard or a tap on a key. */
  type(letter) {
    if (this.busy) return;
    this.tap(letter, 0.12);
    const next = 'cfast'[this.typed.length];
    this.typed = letter === next ? this.typed + letter : letter === 'c' ? 'c' : this.typed;
    const { screen } = this.machine;
    if (!screen.lines.length || this.finished) { this.reset(); this.finished = false; screen.lines = [[PROMPT]]; this.machine.light('pending'); this.onState('pending'); }
    screen.cursor = true;
    screen.replaceLast([PROMPT, ['', this.typed]]);
  }

  /** Type a command and print what it says, for everything that isn't a test run. */
  session(command, lines, instant = false, state = 'pending') {
    const { screen } = this.machine;
    this.reset();
    this.typed = '';
    this.finished = true;
    this.machine.light('pending');
    this.onState('pending');
    const end = () => { this.busy = false; this.machine.light(state); if (state !== 'pending') this.onState(state); };
    if (instant) { screen.show([[PROMPT, ['', command]], ...lines], false); end(); return; }
    this.busy = true;
    screen.show([[PROMPT]], true);
    let t = this.typeOut(command, 0.1);
    this.at(t, () => { this.tap('Enter', 0.12); screen.cursor = false; });
    t += 0.16;
    lines.forEach((line, i) => this.at(t + i * 0.11, () => screen.print(line)));
    this.at(t + lines.length * 0.11, end);
  }

  /**
   * Play a run. `typed` presses the letter keys first; without it the run
   * starts at Enter. `program` is { output, spent, effect }.
   */
  play(program, { typed = true, instant = false, append = false } = {}) {
    const { machine } = this;
    const { screen } = machine;
    const story = chapters(program.output);
    const command = program.command || 'cfast';
    const before = append ? screen.lines.slice() : null;
    this.reset();
    if (append) machine.watch(true);
    this.finished = false;
    this.typed = '';
    this.busy = true;
    machine.light('pending');
    this.onState('running');

    if (instant) {
      screen.show([...(before || [[PROMPT, ['', command]]]), ...parse(program.output)], false);
      story.tests.forEach((test, i) => machine.lamp(i, test.pass ? 'pass' : 'fail'));
      if (program.effect === 'submit') { this.guard.jump(1); this.throw.jump(1); }
      const last = story.tests[story.tests.length - 1];
      if (last) { this.cpu.jump(last.cpu / this.limits.cpu); this.memory.jump(last.memory / this.limits.memory); }
      this.debug(story.tests, true);
      this.finish(story);
      return;
    }

    let t = 0.06;
    if (append) {
      // Saving the file is enough; nobody touches the keys.
      screen.show(before, false);
      t += 0.2;
    } else {
      screen.show([[PROMPT, ['', typed ? '' : command]]], true);
      if (typed) t = this.typeOut(command, t);
      this.at(t, () => { this.tap('Enter', 0.13); screen.cursor = false; });
      t += 0.12;
    }
    const say = line => { screen.print(line); this.onPrint(line); };
    for (const line of story.head) {
      const text = line.map(run => run[1]).join('');
      this.at(t, () => { say(line); if (/^compiling/.test(text)) this.pulse = true; });
      t += /^compiling/.test(text) ? 0.62 : 0.055;
    }
    this.at(t, () => { this.pulse = false; });

    story.tests.forEach((test, i) => {
      const spent = program.spent || 0.2;
      this.at(t, () => {
        if (this.slides[i]) this.slides[i].target = 1;
        this.sweep = { from: this.clock, to: this.clock + spent, cpu: test.cpu / this.limits.cpu, memory: test.memory / this.limits.memory, effect: program.effect };
        if (program.effect === 'pour') this.pour(spent);
      });
      t += spent + 0.14;
      this.at(t, () => {
        this.sweep = null;
        machine.lamp(i, test.pass ? 'pass' : 'fail');
        this.cpu.target = test.cpu / this.limits.cpu;
        this.memory.target = test.memory / this.limits.memory;
        if (program.effect === 'crash') this.crash();
        if (program.effect === 'burst') { this.shake = 0.5; }
        this.debug([test]);
      });
      test.lines.forEach((line, k) => this.at(t + k * 0.04, () => say(line)));
      t += test.lines.length * 0.04 + 0.05;
      this.at(t, () => { if (this.slides[i]) this.slides[i].target = 0; });
      t += 0.1;
    });
    if (program.effect === 'reject') this.at(t - 0.05, () => { this.lift.speed = 3.2; this.shake = 0.3; });
    this.at(t, () => say(story.tail[0]));
    const rest = story.tail.slice(1);
    if (program.effect === 'submit') t = this.send(t, rest, say);
    else {
      if (program.effect === 'locked') this.at(t + 0.3, () => { this.guard.speed = 3.4; this.shake = 0.25; });
      rest.forEach((line, i) => this.at(t + 0.35 + i * 0.1, () => say(line)));
      if (rest.length) t += 0.4 + rest.length * 0.1;
    }
    this.at(t, () => this.finish(story));
  }

  /** Type a command: real keys for `cfast`, and the rest just appears. */
  typeOut(command, t) {
    const { screen } = this.machine;
    for (let i = 0; i < command.length; i++) {
      this.at(t, () => { if (i < 5) this.tap(command[i]); screen.replaceLast([PROMPT, ['', command.slice(0, i + 1)]]); });
      t += i < 5 ? 0.075 : 0.024;
    }
    return t + 0.08;
  }

  /**
   * Everything passed, so the guard opens and the code goes out. The solution
   * leaves its slot while the judge has it, and comes back with the verdict.
   */
  send(t, lines, say) {
    const [submitting, waiting, running, verdict, ...more] = lines;
    this.at(t + 0.25, () => { this.guard.target = 1; });
    this.at(t + 0.8, () => { this.throw.target = 1; this.shake = 0.22; say(submitting); });
    this.at(t + 1.25, () => { this.away = true; this.lift.target = 11; say(waiting); });
    this.at(t + 2.1, () => say(running));
    this.at(t + 3.2, () => { this.away = false; this.lift.target = 0; this.lift.speed = -14; });
    this.at(t + 3.55, () => { this.shake = 0.5; say(verdict); more.forEach(say); });
    return t + 3.6;
  }

  /** cfast watch, waiting for a save. */
  watching(command, line) {
    const { screen } = this.machine;
    this.reset();
    this.typed = '';
    this.finished = false;
    this.busy = true;
    this.machine.light('pending');
    this.onState('pending');
    const on = () => { this.machine.watch(true); this.busy = false; };
    if (this.still) { screen.show([[PROMPT, ['', command]], line], false); on(); return; }
    screen.show([[PROMPT]], true);
    const t = this.typeOut(command, 0.1);
    this.at(t, () => { this.tap('Enter', 0.12); screen.cursor = false; });
    this.at(t + 0.2, () => { screen.print(line); on(); });
  }

  /**
   * cfast stress: random cards rush through until one disagrees. The ones that
   * pass are gone; the one that fails is kept.
   */
  storm(program, dealt, { instant = false } = {}) {
    const { machine } = this;
    const { screen } = machine;
    const lines = parse(program.output);
    const split = lines.findIndex(line => /^test seed/.test(line.map(run => run[1]).join('')));
    machine.deal(dealt);
    this.reset();
    this.typed = '';
    this.busy = true;
    machine.light('pending');
    this.onState('running');
    const last = dealt.length - 1;
    const end = () => {
      machine.keep(machine.cards[last], 'custom/1');
      this.finish({ pass: false });
    };
    if (instant) {
      screen.show([[PROMPT, ['', program.command]], ...lines], false);
      for (let i = 0; i < last; i++) { machine.lamp(i, 'pass'); this.slides[i].jump(1); machine.cards[i].slide = 1; }
      machine.placeCards();
      end();
      return;
    }
    screen.show([[PROMPT]], true);
    let t = this.typeOut(program.command, 0.08);
    this.at(t, () => { this.tap('Enter', 0.12); screen.cursor = false; });
    t += 0.15;
    lines.slice(0, split).forEach((line, i) => this.at(t + i * 0.3, () => { screen.print(line); this.pulse = i === 0; }));
    t += split * 0.3 + 0.15;
    dealt.forEach((_, i) => {
      this.at(t, () => {
        this.slides[i].target = 1;
        this.slides[i].speed = 9;
        this.cpu.target = 0.02 + 0.05 * (i % 3);
        this.memory.target = 0.014 + 0.006 * (i % 2);
      });
      if (i < last) this.at(t + 0.13, () => machine.lamp(i, 'pass'));
      t += 0.17;
    });
    t += 0.16;
    this.at(t, () => { this.shake = 0.7; this.slides[last].target = 0; this.slides[last].speed = -8; this.cpu.target = 0; });
    lines.slice(split).forEach((line, i) => this.at(t + i * 0.045, () => screen.print(line)));
    this.at(t + 0.1, () => this.debug([{ lines: lines.slice(split) }]));
    t += (lines.length - split) * 0.045 + 0.05;
    this.at(t, end);
  }

  /** Drop a contest's cartridges onto the table, one after another. */
  tumble() { this.machine.row.forEach((spare, i) => { spare.lift = 9; spare.fall = { wait: i * 0.14, speed: 0 }; }); this.moved = true; }
  landRow(dt) {
    let falling = false;
    for (const spare of this.machine.row) {
      const { fall } = spare;
      if (!fall) continue;
      falling = true;
      fall.wait -= dt;
      if (fall.wait > 0) continue;
      fall.speed += 34 * dt;
      spare.lift -= fall.speed * dt;
      if (spare.lift <= 0) {
        spare.lift = 0;
        if (fall.speed > 3) fall.speed *= -0.2; else spare.fall = null;
      }
    }
    return falling;
  }

  debug(tests, still = false) {
    const { strip } = this.machine;
    for (const test of tests) {
      const i = test.lines.findIndex(line => line.some(run => /debug \(stderr\)/.test(run[1])));
      if (i >= 0) { strip.slide = 0; strip.show([test.lines[i + 1]]); if (!still) this.tick = 0; }
    }
  }

  finish(story) {
    this.busy = false;
    this.finished = true;
    this.machine.light(story.pass ? 'pass' : 'fail');
    this.onState(story.pass ? 'pass' : 'fail');
    this.moved = true;
  }

  /** A segfault throws the cartridge out of its slot. */
  crash() {
    this.lift.speed = 9.5;
    this.tilt.speed = -3.4;
    this.lift.target = 0.34;
    this.tilt.target = -0.13;
    this.shake = 1;
  }

  /** Endless output: slips fly out of the card slot until the cap stops them. */
  pour(seconds) {
    const n = this.paper.instanceMatrix.count;
    for (let i = 0; i < n; i++) {
      const r = k => { const x = Math.sin((i + 1) * 91.7 + k * 47.3) * 43758.5; return x - Math.floor(x); };
      this.slips.push({
        born: this.clock + (i / n) * seconds, x: -5.3, y: -0.3, z: LAYOUT.tray.z + (r(1) - 0.5) * 1.1,
        vx: -3.2 - r(2) * 5.2, vy: 4 + r(3) * 4.4, vz: (r(4) - 0.35) * 5, rx: r(5) * 9 - 4, ry: r(6) * 7 - 3, rz: r(7) * 9 - 4,
        rest: r(8) * 6.28
      });
    }
  }

  /** Move everything forward. Returns true while something is still moving. */
  update(dt, now) {
    this.now = now;
    this.clock += dt;
    let active = this.moved || this.queue.length > 0;
    this.moved = false;
    if (this.queue.length) {
      const due = this.queue.filter(item => item.time <= this.clock).sort((a, b) => a.time - b.time);
      if (due.length) {
        this.queue = this.queue.filter(item => item.time > this.clock);
        const { queue } = this;
        for (const item of due) { item.action(); if (this.queue !== queue) break; }
      }
    }
    for (const [key, spring] of Object.entries(this.press)) {
      if (this.held[key] && now > this.held[key]) { spring.target = 0; this.held[key] = 0; }
      active = spring.step(dt) || active || !!this.held[key];
      this.machine.keys[key].press = Math.max(0, Math.min(1.15, spring.value));
    }
    if (this.sweep) {
      const { from, to, cpu, memory, effect } = this.sweep;
      const t = Math.min(1, (this.clock - from) / (to - from));
      this.cpu.target = effect === 'overtime' ? t * 1.04 : cpu * t;
      // A growing vector doubles, so its memory climbs in steps.
      this.memory.target = effect === 'burst' ? memory * Math.pow(2, Math.floor(t * 7) - 6) : memory * Math.min(1, t * 2);
      active = true;
    }
    active = this.cpu.step(dt) || active;
    active = this.memory.step(dt) || active;
    if (this.change) {
      const { change } = this;
      change.t += dt;
      if (change.stage === 0) { this.lift.target = 2.7; change.stage = 1; }
      if (change.stage === 1 && change.t > 0.3) { this.machine.insert(change.info); change.stage = 2; }
      if (change.stage === 2 && change.t > 0.38) { this.lift.target = 0; this.lift.speed = -6; change.stage = 3; }
      if (change.stage === 3 && this.lift.value < 0.03) { this.shake = 0.35; this.change = null; }
      active = true;
    }
    active = this.lift.step(dt) || active;
    active = this.tilt.step(dt) || active;
    active = this.guard.step(dt) || active;
    active = this.throw.step(dt) || active;
    this.machine.guard = Math.max(0, this.guard.value);
    this.machine.thrown = this.throw.value;
    if (this.landRow(dt)) active = true;
    this.machine.dials.cpu.value = this.cpu.value;
    this.machine.dials.memory.value = this.memory.value;
    this.machine.jolt.lift = Math.max(0, this.lift.value);
    this.machine.jolt.tilt = this.tilt.value;

    let slid = false;
    if (this.falls) {
      let falling = false;
      this.falls.forEach((fall, i) => {
        const card = this.machine.cards[i];
        if (!fall || !card) return;
        fall.wait -= dt;
        if (fall.wait > 0) { falling = true; return; }
        fall.speed += 34 * dt;
        fall.height -= fall.speed * dt;
        if (fall.height <= 0) {
          fall.height = 0;
          if (fall.speed > 2.2) { fall.speed *= -0.22; falling = true; } else { this.falls[i] = null; }
        } else falling = true;
        card.lift = fall.height;
      });
      if (!falling) this.falls = null;
      slid = true;
    }
    this.machine.cards.forEach((card, i) => {
      const spring = this.slides[i] ||= new Spring(0, 260, 26);
      slid = spring.step(dt) || slid;
      card.slide = Math.max(0, spring.value);
    });
    if (slid) { this.machine.placeCards(); active = true; }

    this.shake = Math.max(0, this.shake - dt * 2.6);
    const s = this.shake * this.shake;
    this.machine.group.position.set(Math.sin(now * 71) * 0.07 * s, Math.abs(Math.sin(now * 53)) * 0.09 * s, 0);
    this.machine.group.rotation.z = Math.sin(now * 61) * 0.01 * s;
    if (s > 0) active = true;

    const enter = this.machine.enterCap;
    enter.emissiveIntensity = this.pulse ? 0.28 + 0.3 * (0.5 + 0.5 * Math.sin(this.clock * 17)) : 0.28;
    if (this.pulse) active = true;

    const { strip } = this.machine;
    const over = strip.overflow();
    if (over > 0 && !this.still) {
      this.tick = (this.tick || 0) + dt;
      const slide = Math.min(over, Math.max(0, (this.tick - 0.5) * 11));
      if (slide !== strip.slide) { strip.slide = slide; strip.draw(); active = true; }
    }

    if (this.slips.length) active = this.scatter() || active;
    else if (this.paper.count) { this.paper.count = 0; active = true; }
    active = this.machine.join(this.still ? Infinity : dt) || active;
    this.machine.settle();
    return active;
  }

  scatter() {
    const { m, p, q, e, one } = Player;
    let live = false, n = 0;
    for (const slip of this.slips) {
      const t = this.clock - slip.born;
      if (t < 0) { live = true; continue; }
      const floor = -1.0;
      // Time at which the slip reaches the table.
      const land = (slip.vy + Math.sqrt(slip.vy * slip.vy + 2 * 15 * (slip.y - floor))) / 15;
      const f = Math.min(t, land), after = Math.max(0, t - land);
      const skid = 1 - Math.exp(-after * 7);
      p.set(slip.x + slip.vx * f + slip.vx * 0.06 * skid, slip.y + slip.vy * f - 7.5 * f * f, slip.z + slip.vz * f + slip.vz * 0.06 * skid);
      const flat = Math.min(1, after * 9);
      e.set(slip.rx * f * (1 - flat), slip.ry * f, slip.rz * f * (1 - flat));
      q.setFromEuler(e);
      if (after > 0) p.y = floor + n * 0.004;
      this.paper.setMatrixAt(n++, m.compose(p, q, one));
      if (after < 0.7) live = true;
    }
    this.paper.count = n;
    this.paper.instanceMatrix.needsUpdate = true;
    return live;
  }
}
Object.assign(Player, { m: new Matrix4(), p: new Vector3(), q: new Quaternion(), e: new Euler(), one: new Vector3(1, 1, 1) });
