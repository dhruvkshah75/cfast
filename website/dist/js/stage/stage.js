/*
 * One canvas, one console, one camera, kept alive across every page.
 *
 * HTML decides the layout. An element with [data-stand] says where in the
 * window the console should sit, and [data-shot] names the camera shot. This
 * file blends between shots as the page scrolls, and only draws when
 * something has changed.
 */
import {
  DirectionalLight, MathUtils, Mesh, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry,
  Raycaster, Scene, ShadowMaterial, Vector2, Vector3, WebGLRenderer
} from '../../vendor/three-r188.min.js';
import { view, onResize } from '../viewport.js';
import { studio } from './light.js';
import { Machine } from './machine.js';
import { Player } from './player.js';

const FOV = 24;
const rad = MathUtils.degToRad;

/*
 * at:   the point the camera looks at, in console units
 * az:   degrees around the console, el: degrees above the table
 * w, h: how many units must fit across and down the stand
 */
const SHOTS = {
  hero: { at: [-0.75, 0.1, -0.1], az: -15, el: 52, w: 13.7, h: 10.2, narrow: { at: [-0.95, 0.1, -0.1], az: -12, el: 58, w: 13.2, h: 10 } },
  samples: { at: [-5.1, -0.3, -0.95], az: -34, el: 46, w: 7.4, h: 6.2, narrow: { at: [-5.4, -0.3, -0.95], w: 6.2, h: 4.6 } },
  file: { at: [0, -0.2, 2.2], az: -11, el: 54, w: 12, h: 10.6, tray: 0, row: 1, narrow: { at: [0, -0.2, 2.2], w: 11.4, h: 9.4 } },
  verdict: { at: [0, 0, -0.35], az: 0, el: 68, w: 11.4, h: 8, tray: 0, narrow: { at: [-1.45, 0, -1.0], el: 72, w: 6.9, h: 4 } },
  limits: { at: [3.1, 0, -1.35], az: -16, el: 58, w: 5.6, h: 4.8, tray: 0, narrow: { at: [3.45, 0, -1.5], w: 4.2, h: 2.9 } },
  stderr: { at: [1.9, 0, -0.45], az: 14, el: 56, w: 8, h: 5.6, tray: 0, narrow: { at: [3.3, 0, 0], w: 4.4, h: 2.9 } },
  stress: { at: [-1.5, 0, -0.5], az: -9, el: 62, w: 12.7, h: 8, narrow: { at: [-2.6, 0, -1], w: 9.6, h: 4.6 } },
  watch: { at: [0, 0, -0.2], az: -9, el: 60, w: 11.4, h: 8.2, tray: 0, narrow: { at: [-1.2, 0, -0.8], az: 0, el: 70, w: 7.4, h: 4.4 } },
  submit: { at: [1.5, 0.3, -0.1], az: 12, el: 51, w: 13, h: 8.4, tray: 0, dock: 1, narrow: { at: [4.4, 0.3, 0], az: 12, w: 7.4, h: 4.8 } },
  end: { at: [0.7, 0.1, 0], az: 19, el: 47, w: 15.6, h: 10.4, dock: 1, narrow: { w: 15.4, h: 10 } },
  install: { at: [0.2, 0.8, -0.1], az: -27, el: 24, w: 18, h: 12.8, dock: 1, narrow: { w: 18, h: 13 } },
  installed: { at: [0.3, 0.1, -0.1], az: -15, el: 50, w: 15.8, h: 10.4, dock: 1 },
  'c-run': { at: [0, 0, -0.35], az: -5, el: 64, w: 11.4, h: 8.4, tray: 0, narrow: { w: 11.2, h: 7.6 } },
  'c-watch': { at: [0, 0, -0.2], az: -9, el: 60, w: 11.4, h: 8.2, tray: 0 },
  'c-submit': { at: [1.3, 0.2, 0], az: -13, el: 50, w: 13.6, h: 9.4, tray: 0, dock: 1 },
  'c-stress': { at: [-1.4, 0, -0.6], az: -9, el: 60, w: 13.2, h: 8.8 },
  'c-contest': { at: [0, -0.2, 2.2], az: -7, el: 55, w: 12.2, h: 10.8, tray: 0, row: 1 },
  'c-files': { at: [-1.2, 0, -0.7], az: -13, el: 58, w: 13.2, h: 9 },
  'c-clean': { at: [0, 0, -0.5], az: -12, el: 60, w: 11.2, h: 8.2, tray: 0 },
  'c-setup': { at: [0, 0, -0.35], az: -6, el: 62, w: 11.6, h: 8.4, tray: 0 },
  privacy: { at: [0, 0, 0.1], az: -24, el: 44, w: 11.8, h: 8.6, tray: 0 },
  terms: { at: [0, 0, -0.2], az: -9, el: 63, w: 11.6, h: 8.4, tray: 0 },
  lost: { at: [-1, 0.1, -0.5], az: -13, el: 50, w: 13.2, h: 9.4 }
};

const ease = t => t * t * (3 - 2 * t);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;

export class Stage {
  constructor(canvas, { still = false, onShot = () => {}, onState = () => {} } = {}) {
    this.canvas = canvas;
    this.still = still;
    this.onShot = onShot;
    this.onState = onState;
    this.small = Math.min(innerWidth, innerHeight) < 700;
    const renderer = this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    this.ratio = Math.min(devicePixelRatio || 1, this.small ? 2 : 2);
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(FOV, 1, 2, 160);

    const env = studio(renderer);
    this.machine = new Machine({ env, small: this.small });
    this.scene.add(this.machine.group);
    this.player = new Player(this.machine, this.scene, { onState });

    const key = new DirectionalLight('#fffaf0', 1.9);
    key.position.set(-7, 14, -3);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(this.small ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 2, far: 36 });
    key.shadow.radius = 5;
    key.shadow.normalBias = 0.03;
    key.shadow.bias = -0.0003;
    const fill = new DirectionalLight('#ffffff', 1.1);
    fill.position.set(5, 5, 14);
    this.scene.add(key, fill);
    const table = new Mesh(new PlaneGeometry(90, 90), new ShadowMaterial({ color: '#000000', opacity: 0.3 }));
    table.rotation.x = -Math.PI / 2;
    table.position.y = -1.1;
    table.receiveShadow = true;
    this.table = table;
    this.scene.add(table);

    this.stands = [];
    this.page = null;
    this.rig = null;
    this.goal = { at: new Vector3(), az: 0, el: 0, scale: 1, x: 0, y: 0 };
    this.lean = new Vector2();
    this.leanTo = new Vector2();
    this.ray = new Raycaster();
    this.pointer = new Vector2();
    this.shot = null;
    this.dirty = true;
    this.shown = false;
    this.last = 0;
    this.slow = 0;
    this.resize();
    this.warm();
    onResize(() => this.resize());
    addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || this.still) return;
      this.leanTo.set(event.clientX / innerWidth - 0.5, event.clientY / innerHeight - 0.5);
    }, { passive: true });
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.renderer.shadowMap.needsUpdate = true; this.dirty = true; });
  }

  resize() {
    this.width = view.width;
    this.height = view.height;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.narrow = this.width <= 860;
    if (this.page) this.setPage(this.page);
    this.dirty = true;
  }

  /**
   * Draw every part once before anyone is looking. A part that is first drawn
   * when it slides into view would hold up that very movement.
   */
  warm() {
    const { renderer, scene, camera } = this, hidden = [];
    scene.traverse(part => { if (!part.visible) { hidden.push(part); part.visible = true; } });
    camera.position.set(0, 60, 24);
    camera.lookAt(0, 0, 0);
    camera.far = 160;
    camera.updateProjectionMatrix();
    renderer.compile(scene, camera);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    renderer.clear();
    for (const part of hidden) part.visible = false;
  }

  /** Read the stands from a page. Call again after the page changes. */
  setPage(root) {
    this.page = root;
    this.stands = [...root.querySelectorAll('[data-stand]')].map(el => {
      const section = el.closest('[data-section]') || el;
      const style = getComputedStyle(el);
      return { el, section, sticky: style.position === 'sticky' ? parseFloat(style.top) || 0 : null, shot: el.dataset.shot, stops: [...section.querySelectorAll('[data-stop]')], text: section.querySelector('.column'), last: el.dataset.stand === 'end' };
    });
    this.dirty = true;
  }

  /** Which shot, where, and how strongly, for the current scroll position. */
  aim() {
    const H = this.height;
    let from = null, to = null, blend = 0;
    for (const stand of this.stands) {
      const box = stand.section.getBoundingClientRect();
      stand.box = box;
      if (box.bottom <= 0 || box.top >= H) continue;
      if (!from) from = stand;
      else { to = stand; blend = ease(clamp((H - box.top) / H)); }
    }
    if (!from) return null;
    const a = this.place(from);
    if (!to) return a;
    const b = this.place(to);
    return this.blend(a, b, blend);
  }

  place(stand) {
    // The console doesn't chase the page. Each stand has one resting place in
    // the window: its sticky position, or where it is at either end of the page.
    const el = stand.el.getBoundingClientRect();
    const end = stand.last ? document.documentElement.scrollHeight - this.height : 0;
    const top = stand.sticky ?? (this.narrow ? el.top : el.top + scrollY - end);
    const area = { x: el.left + el.width / 2, y: top + el.height / 2, w: el.width, h: el.height, floor: this.narrow && stand.sticky !== null ? top + el.height : this.height };
    if (!stand.stops.length) {
      return this.frameShot(stand.shot, stand.text && !this.narrow ? this.beside(stand.text.getBoundingClientRect(), area) : area);
    }
    const middle = this.narrow ? this.height * 0.72 : this.height * 0.5;
    const stops = stand.stops.map(stop => {
      const r = stop.getBoundingClientRect();
      return { name: stop.dataset.stop, y: r.top + r.height / 2, area: this.narrow ? area : this.beside(r, area) };
    });
    let i = 0;
    while (i < stops.length - 1 && stops[i + 1].y < middle) i++;
    const here = stops[i], next = stops[i + 1];
    const t = next ? clamp((middle - here.y) / (next.y - here.y)) : 0;
    const e = ease(clamp((t - 0.22) / 0.56));
    const a = this.frameShot(here.name, here.area);
    if (!next || e <= 0) return a;
    return this.blend(a, this.frameShot(next.name, next.area), e);
  }

  /** The part of the window that a column of text leaves free. */
  beside(text, area) {
    const gap = this.width * 0.025;
    const onLeft = text.left + text.width / 2 < this.width / 2;
    const from = onLeft ? text.right + gap : 0, to = onLeft ? this.width : text.left - gap;
    return { ...area, x: (from + to) / 2, w: to - from };
  }

  frameShot(name, area) {
    const base = SHOTS[name] || SHOTS.hero;
    const shot = this.narrow && base.narrow ? { ...base, ...base.narrow } : base;
    return { name, at: shot.at, az: shot.az, el: shot.el, scale: Math.min(area.w / shot.w, area.h / shot.h), x: area.x, y: area.y, tray: shot.tray ?? 1, dock: shot.dock ?? 0, row: shot.row ?? 0, floor: area.floor };
  }

  blend(a, b, t) {
    return {
      name: t < 0.5 ? a.name : b.name,
      at: a.at.map((v, i) => mix(v, b.at[i], t)),
      az: mix(a.az, b.az, t), el: mix(a.el, b.el, t),
      scale: Math.exp(mix(Math.log(a.scale), Math.log(b.scale), t)),
      x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), tray: mix(a.tray, b.tray, t), dock: mix(a.dock, b.dock, t), row: mix(a.row, b.row, t), floor: mix(a.floor, b.floor, t)
    };
  }

  /** The page has changed. If the console wasn't in view, let it rise into place. */
  arrive() { this.arriving = !this.shown; this.shot = null; }

  frame(now) {
    if (this.lost) return;
    const dt = clamp(this.last ? (now - this.last) / 1000 : 0.016, 0, 0.05);
    this.last = now;
    const goal = this.aim();
    if (!goal) {
      if (this.shown) { this.renderer.clear(); this.shown = false; this.rig = null; }
      return;
    }
    if (goal.name !== this.shot) { this.shot = goal.name; this.onShot(goal.name); }

    // On a small screen a sticky stand is a panel, and the console stays inside it.
    const cut = Math.max(0, Math.round(this.height - goal.floor));
    if (cut !== this.cut) { this.cut = cut; this.canvas.style.clipPath = cut ? `inset(0 0 ${cut}px 0)` : ''; }
    const rig = this.rig;
    let moving = false;
    if (!rig || !this.shown || this.still) {
      moving = !rig || ['az', 'el', 'scale', 'x', 'y'].some(k => Math.abs(rig[k] - goal[k]) > 1e-3) || rig.at.some((v, i) => Math.abs(v - goal.at[i]) > 1e-4);
      this.rig = { ...goal, at: [...goal.at] };
      if (this.arriving && !this.still) { this.rig.y += this.height * 0.95; this.rig.az -= 14; moving = true; }
      if (this.arriving) this.gliding = true;
      this.arriving = false;
    } else {
      const k = 1 - Math.exp(-dt * (this.hurry || 9));
      const chase = (key, tolerance) => {
        const gap = goal[key] - rig[key];
        if (Math.abs(gap) < tolerance) { rig[key] = goal[key]; return; }
        rig[key] += gap * k;
        moving = true;
      };
      chase('az', 0.004); chase('el', 0.004); chase('scale', 0.004); chase('x', 0.04);
      if (this.narrow && !this.gliding) { if (rig.y !== goal.y) { rig.y = goal.y; moving = true; } }
      else { chase('y', 0.04); if (Math.abs(rig.y - goal.y) < 1) this.gliding = false; }
      for (const part of ['tray', 'dock', 'row']) {
        const before = rig[part];
        chase(part, 0.002);
        if (rig[part] !== before) this.dirty = true;
      }
      goal.at.forEach((v, i) => {
        const gap = v - rig.at[i];
        if (Math.abs(gap) < 0.0004) rig.at[i] = v;
        else { rig.at[i] += gap * k; moving = true; }
      });
    }
    this.machine.reach = this.rig.tray;
    this.machine.docked = this.rig.dock;
    this.machine.laid = this.rig.row;
    const drift = 1 - Math.exp(-dt * 5);
    const dx = this.leanTo.x - this.lean.x, dy = this.leanTo.y - this.lean.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.0006) { this.lean.x += dx * drift; this.lean.y += dy * drift; moving = true; }

    const acted = this.player.update(dt, now / 1000);
    if (!moving && !acted && !this.dirty) return;
    if (acted || this.dirty) this.renderer.shadowMap.needsUpdate = true;
    this.dirty = false;
    this.shown = true;
    this.shoot();
    this.pace(dt, acted || moving);
  }

  shoot() {
    const { rig, camera, height: H, width: W } = this;
    const az = rad(rig.az + this.lean.x * 7), el = rad(clamp(rig.el - this.lean.y * 5, 8, 86));
    const distance = H / (2 * Math.tan(rad(FOV) / 2) * rig.scale);
    const [x, y, z] = rig.at;
    camera.position.set(x + Math.sin(az) * Math.cos(el) * distance, y + Math.sin(el) * distance, z + Math.cos(az) * Math.cos(el) * distance);
    camera.lookAt(x, y, z);
    camera.near = Math.max(0.5, distance - 14);
    camera.far = distance + 60;
    camera.setViewOffset(W, H, W / 2 - rig.x, H / 2 - rig.y, W, H);
    this.renderer.render(this.scene, camera);
  }

  /** Drop the resolution if this machine can't keep up. */
  pace(dt, busy) {
    if (!busy || this.still) return;
    this.slow = dt > 0.03 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 24 && this.ratio > 1) {
      this.ratio = Math.max(1, this.ratio * 0.75);
      this.slow = 0;
      this.resize();
    }
  }

  /** The key under a point in the window, if any. */
  keyAt(clientX, clientY) {
    if (!this.shown || !this.rig) return null;
    this.pointer.set((clientX / this.width) * 2 - 1, -(clientY / this.height) * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
    const hit = this.ray.intersectObjects(Object.values(this.machine.keys).map(key => key.mesh), false)[0];
    return hit ? hit.object.userData.key : null;
  }

  /** Window position of a point on the console, for effects drawn elsewhere. */
  spot(x, y, z) {
    if (!this.shown || !this.rig) return null;
    const p = new Vector3(x, y, z).project(this.camera);
    return { x: (p.x + 1) / 2 * this.width, y: (1 - p.y) / 2 * this.height };
  }
}
