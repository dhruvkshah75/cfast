/*
 * The cfast test console: one part for each thing the command does.
 *
 *   keys       the whole interface: c f a s t and Enter
 *   cartridge  your .cpp file
 *   cards      saved samples, one card per test
 *   screen     what the terminal prints
 *   dials      CPU time and memory against the problem's limits
 *   lamps      one light per test
 *   strip      stderr, kept apart from the checked output
 *   watch      a light that is on while cfast watch is running
 *   submit     a guarded switch that only opens when every test passes
 *
 * One unit is about the width of a key. The top face is y = 0, x runs right
 * and z runs towards the viewer.
 */
import {
  CanvasTexture, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, LinearMipmapLinearFilter,
  Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Path, PlaneGeometry, RoundedBoxGeometry, Shape,
  SphereGeometry, SRGBColorSpace, TorusGeometry
} from '../../vendor/three-r188.min.js';
import { Screen } from './screen.js';

export const STATE = { pending: '#ffc21a', pass: '#13b36b', fail: '#f2402b', off: '#d9dbd6' };

/** Codeforces rank colours, by problem rating. */
export function rankColour(rating) {
  if (rating < 1200) return '#8b9097';
  if (rating < 1400) return '#1f9d4d';
  if (rating < 1600) return '#12a89d';
  if (rating < 1900) return '#2451d6';
  if (rating < 2100) return '#a22fb8';
  if (rating < 2400) return '#ff8a14';
  return '#ee2f2a';
}

export const LAYOUT = {
  body: { w: 10.6, d: 7, h: 1.05, r: 0.72 },
  screen: { x: -1.55, z: -1.02, w: 6.3, d: 3.3 },
  dials: [{ x: 2.7, z: -1.93 }, { x: 4.24, z: -1.93 }],
  dial: 0.62,
  lamps: { x: 2.22, z: -0.6, step: 0.5, count: 6, r: 0.13 },
  strip: { x: 3.46, z: 0.32, w: 2.72, d: 0.5 },
  keys: { x: -4.05, z: 2.05, pitch: 1.36, size: 1.2 },
  enter: { x: 3.46, z: 2.05, w: 2.62 },
  slot: { x: -1.55, z: -3.08, w: 2.9, d: 0.56 },
  tray: { x: -6.55, z: -1.02 },
  watch: { x: 2.22, z: 0.99 },
  submit: { x: 6.52, z: 0.55 },
  row: { z: 6.35, step: 3.15 }
};

function roundRect(target, x, z, w, d, r) {
  const l = x - w / 2, t = z - d / 2, q = l + w, b = t + d;
  target.moveTo(l + r, t);
  target.lineTo(q - r, t); target.quadraticCurveTo(q, t, q, t + r);
  target.lineTo(q, b - r); target.quadraticCurveTo(q, b, q - r, b);
  target.lineTo(l + r, b); target.quadraticCurveTo(l, b, l, b - r);
  target.lineTo(l, t + r); target.quadraticCurveTo(l, t, l + r, t);
  return target;
}

/** Extrude a flat shape downwards from y = 0, with softened edges. */
function slab(shape, height, bevel) {
  const geometry = new ExtrudeGeometry(shape, {
    depth: height - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelOffset: -bevel, bevelSegments: 4, curveSegments: 14
  });
  geometry.translate(0, 0, bevel);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

function picture(width, height, paint, { mips = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  if (mips) texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

const TEXT = '"Special Gothic", sans-serif';
const DISPLAY = '"Special Gothic Expanded One", sans-serif';
const MONO = '"Terminal", monospace';

/** A keycap: narrower at the top, with a shallow dish. */
function capGeometry(w, d, h) {
  const geometry = new RoundedBoxGeometry(w, h, d, 5, 0.12);
  const at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const up = Math.max(0, at.getY(i) / h + 0.5);
    const pull = 0.17 * up;
    const x = at.getX(i), z = at.getZ(i);
    at.setX(i, x - Math.sign(x) * Math.min(Math.abs(x), pull));
    at.setZ(i, z - Math.sign(z) * Math.min(Math.abs(z), pull));
  }
  geometry.computeVertexNormals();
  return geometry;
}

export class Machine {
  constructor({ env, small = false }) {
    this.group = new Group();
    this.env = env;
    const L = LAYOUT;
    // Every part can lift away from the rest: [x, y, z] when fully apart.
    this.parts = {};
    for (const [name, away] of Object.entries({
      base: [0, -2.6, 0], board: [0, -1.5, 0], glass: [0, 0.1, 0], shell: [0, 2.1, 0], gauges: [0, 3.5, 0],
      keys: [0, 3.7, 0], cartridge: [0, 4.0, 0], tray: [-0.9, 0, 0], submit: [2.6, 0, 0]
    })) {
      const group = new Group();
      this.group.add(group);
      this.parts[name] = { group, away, apart: 0, goal: 0 };
    }
    const part = name => this.parts[name].group;
    const plastic = (color, extra = {}) => new MeshPhysicalMaterial({
      color, roughness: 0.52, clearcoat: 0.25, clearcoatRoughness: 0.35, envMap: env, envMapIntensity: 0.75, ...extra
    });
    const add = (geometry, material, x = 0, y = 0, z = 0, parent = this.group) => {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const decal = (w, d, texture, x, y, z, parent = this.group) => {
      const mesh = new Mesh(new PlaneGeometry(w, d), new MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false
      }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    // Shell: one slab with a window for every part.
    const shell = roundRect(new Shape(), 0, 0, L.body.w, L.body.d, L.body.r);
    const window = (x, z, w, d, r) => shell.holes.push(roundRect(new Path(), x, z, w, d, r));
    const porthole = (x, z, r) => { const path = new Path(); path.absarc(x, z, r, 0, Math.PI * 2, true); shell.holes.push(path); };
    window(L.screen.x, L.screen.z, L.screen.w + 0.16, L.screen.d + 0.16, 0.2);
    const left = L.keys.x - L.keys.size / 2 - 0.07, right = L.enter.x + L.enter.w / 2 + 0.07;
    window((left + right) / 2, L.keys.z, right - left, L.keys.size + 0.14, 0.18);
    window(L.strip.x, L.strip.z, L.strip.w + 0.1, L.strip.d + 0.1, 0.14);
    window(L.slot.x, L.slot.z, L.slot.w, L.slot.d, 0.1);
    for (const dial of L.dials) porthole(dial.x, dial.z, L.dial + 0.05);
    for (let i = 0; i < L.lamps.count; i++) porthole(L.lamps.x + i * L.lamps.step, L.lamps.z, L.lamps.r + 0.035);
    this.body = plastic('#e9ebe7');
    const lid = slab(shell, L.body.h * 0.72, 0.07);
    add(lid, this.body, 0, 0, 0, part('shell'));
    // The triangles of a plate with this many windows leave hairline gaps, so a
    // second lid just underneath keeps the dark base from showing through.
    add(lid, this.body, 0, -0.014, 0, part('shell')).castShadow = false;
    this.dark = plastic('#1d1f21', { roughness: 0.62, clearcoat: 0.1 });
    add(slab(roundRect(new Shape(), 0, 0, L.body.w - 0.12, L.body.d - 0.12, L.body.r), 0.34, 0.05), this.dark, 0, -L.body.h * 0.72 + 0.005, 0, part('base'));
    add(slab(roundRect(new Shape(), 0, 0, L.body.w - 0.5, L.body.d - 0.5, 0.5), 0.2, 0.02), this.dark, 0, -0.42, 0, part('board'));

    // Screen.
    this.screen = new Screen(small ? { width: 1344, height: 704, pad: 44 } : {});
    this.glass = new MeshPhysicalMaterial({
      color: '#000000', emissive: '#ffffff', emissiveMap: this.screen.texture, emissiveIntensity: 0.95,
      roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 0.55
    });
    const pane = new Mesh(new PlaneGeometry(L.screen.w + 0.14, L.screen.d + 0.14), this.glass);
    pane.rotation.x = -Math.PI / 2;
    pane.position.set(L.screen.x, -0.072, L.screen.z);
    pane.receiveShadow = true;
    part('glass').add(pane);

    // The strip that keeps stderr apart.
    this.strip = new Screen({ width: 1088, height: 200, columns: 33, rows: 1, pad: 40, ticker: true });
    this.strip.cursor = false;
    this.strip.draw();
    const strip = new Mesh(new PlaneGeometry(L.strip.w + 0.08, L.strip.d + 0.08), new MeshPhysicalMaterial({
      color: '#000000', emissive: '#ffffff', emissiveMap: this.strip.texture, roughness: 0.2, clearcoat: 1, envMap: env, envMapIntensity: 0.5
    }));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(L.strip.x, -0.072, L.strip.z);
    part('glass').add(strip);

    // Keys.
    this.keys = {};
    const cap = capGeometry(L.keys.size, L.keys.size, 0.74);
    const black = plastic('#17191b', { roughness: 0.58, clearcoat: 0.2 });
    [...'cfast'].forEach((letter, i) => {
      const key = new Group();
      key.position.set(L.keys.x + i * L.keys.pitch, 0.06, L.keys.z);
      part('keys').add(key);
      const mesh = add(cap, black, 0, 0, 0, key);
      mesh.userData.key = letter;
      decal(0.8, 0.8, picture(256, 256, (c, w, h) => {
        c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `168px ${DISPLAY}`;
        c.fillText(letter, w / 2, h * 0.5);
      }), 0, 0.372, 0, key);
      this.keys[letter] = { group: key, mesh, rest: 0.06, press: 0 };
    });
    this.enterCap = new MeshPhysicalMaterial({
      color: STATE.pending, emissive: STATE.pending, emissiveIntensity: 0.28, roughness: 0.34, clearcoat: 0.7,
      clearcoatRoughness: 0.2, envMap: env, envMapIntensity: 0.7
    });
    const enter = new Group();
    enter.position.set(L.enter.x, 0.06, L.enter.z);
    part('keys').add(enter);
    const enterMesh = add(capGeometry(L.enter.w, L.keys.size, 0.74), this.enterCap, 0, 0, 0, enter);
    enterMesh.userData.key = 'Enter';
    decal(2.2, 0.8, picture(704, 256, (c, w, h) => {
      c.strokeStyle = '#17191b'; c.lineWidth = 24; c.lineJoin = 'miter'; c.lineCap = 'butt';
      c.beginPath(); c.moveTo(w - 92, 62); c.lineTo(w - 92, 146); c.lineTo(w - 268, 146); c.stroke();
      c.beginPath(); c.moveTo(w - 214, 92); c.lineTo(w - 268, 146); c.lineTo(w - 214, 200); c.stroke();
      c.fillStyle = '#17191b'; c.textBaseline = 'middle'; c.font = `600 104px ${TEXT}`;
      c.fillText('Enter', 56, 134);
    }), 0, 0.372, 0, enter);
    this.keys.Enter = { group: enter, mesh: enterMesh, rest: 0.06, press: 0 };

    // Dials. Each needle is measured against the problem's own limit.
    this.dials = {};
    const dialFace = (title, unit, limit, marks) => picture(512, 512, (c, w) => {
      const m = w / 2, angle = t => (-220 + 260 * t) * Math.PI / 180;
      c.fillStyle = '#fbfcf9'; c.beginPath(); c.arc(m, m, m, 0, 7); c.fill();
      c.lineCap = 'butt';
      c.strokeStyle = STATE.fail; c.lineWidth = 26;
      c.beginPath(); c.arc(m, m, m * 0.8, angle(0.88), angle(1)); c.stroke();
      c.strokeStyle = '#17191b';
      for (let i = 0; i <= 20; i++) {
        const t = (i / 20) * 0.88, major = i % 5 === 0;
        c.lineWidth = major ? 10 : 5;
        c.beginPath();
        c.moveTo(m + Math.cos(angle(t)) * m * 0.88, m + Math.sin(angle(t)) * m * 0.88);
        c.lineTo(m + Math.cos(angle(t)) * m * (major ? 0.70 : 0.78), m + Math.sin(angle(t)) * m * (major ? 0.70 : 0.78));
        c.stroke();
      }
      c.fillStyle = '#17191b'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `600 48px ${TEXT}`;
      marks.forEach(([t, label]) => c.fillText(label, m + Math.cos(angle(t)) * m * 0.55, m + Math.sin(angle(t)) * m * 0.55));
      c.font = `600 50px ${TEXT}`; c.fillText(title, m, m * 1.5);
      c.font = `400 40px ${TEXT}`; c.fillText(unit, m, m * 1.69);
    });
    const domeShape = new SphereGeometry(L.dial * 1.55, 40, 12, 0, Math.PI * 2, 0, Math.asin(1 / 1.55));
    const dome = new MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, roughness: 0.04, clearcoat: 1, envMap: env, envMapIntensity: 1.5, depthWrite: false });
    const needle = plastic('#17191b', { roughness: 0.4 });
    const makeDial = (name, spot, face) => {
      const plate = new Mesh(new CircleGeometry(L.dial + 0.01, 48), new MeshPhysicalMaterial({ map: face, roughness: 0.7, envMap: env, envMapIntensity: 0.6 }));
      plate.rotation.x = -Math.PI / 2;
      plate.position.set(spot.x, -0.03, spot.z);
      plate.receiveShadow = true;
      part('gauges').add(plate);
      const ring = add(new TorusGeometry(L.dial + 0.035, 0.052, 12, 64), this.dark, spot.x, 0.005, spot.z, part('gauges'));
      ring.rotation.x = Math.PI / 2;
      const hand = new Group();
      hand.position.set(spot.x, 0.012, spot.z);
      part('gauges').add(hand);
      add(new RoundedBoxGeometry(0.56, 0.022, 0.036, 2, 0.01), needle, 0.18, 0, 0, hand);
      add(new CylinderGeometry(0.075, 0.085, 0.06, 24), needle, 0, 0.012, 0, hand);
      const lid = new Mesh(domeShape, dome);
      lid.position.set(spot.x, 0.01 - Math.cos(Math.asin(1 / 1.55)) * L.dial * 1.55, spot.z);
      part('gauges').add(lid);
      this.dials[name] = { hand, value: 0 };
    };
    makeDial('cpu', L.dials[0], dialFace('CPU', 'seconds', 1, [[0, '0'], [0.44, '0.5'], [0.88, '1']]));
    makeDial('memory', L.dials[1], dialFace('Memory', 'MiB', 256, [[0, '0'], [0.44, '128'], [0.88, '256']]));

    // One lamp per test.
    this.lamps = [];
    const bulb = new SphereGeometry(L.lamps.r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let i = 0; i < L.lamps.count; i++) {
      const material = new MeshPhysicalMaterial({ color: '#b9bdb8', roughness: 0.18, clearcoat: 1, envMap: env, envMapIntensity: 1 });
      const lamp = add(bulb, material, L.lamps.x + i * L.lamps.step, -0.02, L.lamps.z, part('gauges'));
      lamp.scale.y = 0.75;
      this.lamps.push({ mesh: lamp, material, state: 'off' });
    }

    // Printed legends.
    const px = 200;
    decal(L.body.w, L.body.d, picture(L.body.w * px, L.body.d * px, (c, w, h) => {
      const at = (x, z) => [w / 2 + x * px, h / 2 + z * px];
      c.fillStyle = '#17191b';
      c.textBaseline = 'alphabetic';
      c.font = `600 34px ${TEXT}`;
      const say = (text, x, z, align = 'left') => { c.textAlign = align; const [a, b] = at(x, z); c.fillText(text, a, b); };
      say('Tests', 2.1, -0.82);
      say('stderr', 2.1, -0.02);
      say('Limits', 2.1, -2.78);
      say('stdout', -4.7, -2.78);
      c.font = `400 34px ${TEXT}`;
      say('runs on your machine', 4.82, 3.06, 'right');
      say('cfast', -4.7, 3.06);
      say('Watch', 2.4, 1.05);
    }), 0, 0.0025, 0, part('shell'));

    // Tray and card slot on the left.
    this.tray = new Group();
    this.tray.position.set(L.tray.x, -0.62, L.tray.z);
    part('tray').add(this.tray);
    add(slab(roundRect(new Shape(), 0, 0, 2.5, 1.86, 0.18), 0.12, 0.03), this.dark, 0.12, 0, 0, this.tray);
    add(new RoundedBoxGeometry(2.5, 0.36, 0.1, 3, 0.045), this.body, 0.12, 0.1, -0.88, this.tray);
    add(new RoundedBoxGeometry(2.5, 0.36, 0.1, 3, 0.045), this.body, 0.12, 0.1, 0.88, this.tray);
    add(new RoundedBoxGeometry(0.1, 0.36, 1.86, 3, 0.045), this.body, -1.12, 0.1, 0, this.tray);
    const mouth = add(new RoundedBoxGeometry(0.08, 0.34, 1.76, 3, 0.03), new MeshPhysicalMaterial({ color: '#060707', roughness: 0.9 }), -L.body.w / 2 + 0.005, -0.42, L.tray.z, part('shell'));
    mouth.castShadow = false;
    this.cards = [];

    // Collar for the cartridge.
    add(new RoundedBoxGeometry(L.slot.w + 0.22, 0.12, L.slot.d + 0.2, 3, 0.05), this.dark, L.slot.x, 0.0, L.slot.z, part('shell'));
    const makeCartridge = () => {
      const group = new Group();
      const material = plastic(rankColour(1000), { roughness: 0.46 });
      add(new RoundedBoxGeometry(2.62, 2.5, 0.4, 4, 0.09), material, 0, 0.85, 0, group);
      for (let i = 0; i < 5; i++) add(new RoundedBoxGeometry(1.5, 0.045, 0.05, 2, 0.02), material, 0, 1.9 - i * 0.09, 0.2, group);
      const label = new Mesh(new PlaneGeometry(2.24, 1.06), new MeshPhysicalMaterial({ roughness: 0.6, envMap: env, envMapIntensity: 0.7, transparent: true }));
      label.position.set(0, 0.86, 0.206);
      label.receiveShadow = true;
      group.add(label);
      return { group, material, label, file: null };
    };
    this.main = makeCartridge();
    this.cartridge = this.main.group;
    this.cartridge.position.set(L.slot.x, 0, L.slot.z);
    part('cartridge').add(this.cartridge);
    this.jolt = { lift: 0, tilt: 0 };
    this.reach = 1;
    this.insert({ file: '1A.cpp', name: 'Theatre Square', rating: 1000 });

    // The rest of a contest, lying on the table in front.
    this.row = [-1, 0, 1].map(i => {
      const spare = makeCartridge();
      spare.group.rotation.x = -Math.PI / 2;
      spare.spot = i * L.row.step;
      spare.group.visible = false;
      spare.lift = 0;
      this.group.add(spare.group);
      return spare;
    });

    // Watch light.
    this.watchLight = new MeshPhysicalMaterial({ color: '#b9bdb8', roughness: 0.2, clearcoat: 1, envMap: env });
    add(new SphereGeometry(0.075, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.watchLight, L.watch.x, 0.002, L.watch.z, part('shell'));

    // Submit module: it docks on the right when it is needed.
    this.dock = new Group();
    part('submit').add(this.dock);
    this.docked = 0;
    this.guard = 0;
    this.thrown = 0;
    add(slab(roundRect(new Shape(), 0, 0, 2.36, 3.3, 0.3), 0.56, 0.06), this.body, 0, 0, 0, this.dock);
    add(slab(roundRect(new Shape(), 0, 0, 2.28, 3.22, 0.3), 0.3, 0.04), this.dark, 0, -0.55, 0, this.dock);
    add(new RoundedBoxGeometry(0.34, 0.3, 1.5, 3, 0.05), this.dark, -1.22, -0.32, 0, this.dock).castShadow = false;
    decal(2.3, 3.2, picture(690, 960, (c, w) => {
      c.fillStyle = '#17191b'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.font = `78px ${DISPLAY}`; c.fillText('Submit', w / 2, 792);
      c.font = `400 41px ${TEXT}`; c.fillText('Opens when every', w / 2, 858); c.fillText('test passes', w / 2, 904);
    }), 0, 0.003, 0, this.dock);
    add(slab(roundRect(new Shape(), 0, 0, 1.24, 1.72, 0.14), 0.09, 0.025), this.dark, 0, 0.085, -0.5, this.dock);
    const steel = new MeshPhysicalMaterial({ color: '#d5d9dc', metalness: 1, roughness: 0.24, envMap: env, envMapIntensity: 1.2 });
    add(new CylinderGeometry(0.2, 0.23, 0.14, 28), steel, 0, 0.14, -0.42, this.dock);
    this.lever = new Group();
    this.lever.position.set(0, 0.16, -0.42);
    this.dock.add(this.lever);
    add(new CylinderGeometry(0.115, 0.07, 0.62, 20), steel, 0, 0.3, 0, this.lever);
    add(new SphereGeometry(0.115, 20, 12), steel, 0, 0.61, 0, this.lever);
    const red = new MeshPhysicalMaterial({ color: STATE.fail, roughness: 0.22, clearcoat: 1, transparent: true, opacity: 0.86, envMap: env, envMapIntensity: 0.9 });
    this.hinge = new Group();
    this.hinge.position.set(0, 0.12, -1.28);
    this.dock.add(this.hinge);
    const wall = (w, h, d, x, y, z) => add(new RoundedBoxGeometry(w, h, d, 3, 0.03), red, x, y, z, this.hinge);
    wall(0.98, 0.09, 1.5, 0, 0.9, 0.78);
    wall(0.09, 0.86, 1.5, -0.45, 0.47, 0.78);
    wall(0.09, 0.86, 1.5, 0.45, 0.47, 0.78);
    wall(0.98, 0.5, 0.09, 0, 0.66, 1.5);
    this.light('pending');
    this.settle();
  }

  /** Put a different solution in the slot. */
  insert(info) { this.dress(this.main, info); }
  dress(cartridge, { file, name, rating }) {
    cartridge.file = file;
    cartridge.material.color.set(rankColour(rating));
    const { material } = cartridge.label;
    material.map?.dispose();
    material.map = picture(896, 424, (c, w, h) => {
      c.fillStyle = '#fbfcf9';
      c.beginPath(); c.roundRect(0, 0, w, h, 34); c.fill();
      c.fillStyle = '#17191b'; c.textBaseline = 'alphabetic';
      let size = 176;
      do { c.font = `${size}px ${DISPLAY}`; size -= 4; } while (c.measureText(file).width > w - 96);
      c.fillText(file, 46, 226);
      size = 62;
      do { c.font = `400 ${size}px ${TEXT}`; size -= 2; } while (c.measureText(name).width > w - 96);
      c.fillText(name, 50, 346);
    });
    material.needsUpdate = true;
  }

  /** Lay out a contest's files. The one in the slot leaves a gap. */
  lineUp(list) {
    this.row.forEach((spare, i) => { if (list[i]) this.dress(spare, list[i]); spare.used = !!list[i]; });
  }

  /** Turn the watch light on or off. */
  watch(on) {
    this.watchLight.color.set(on ? STATE.pass : '#b9bdb8');
    this.watchLight.emissive.set(on ? STATE.pass : '#000000');
    this.watchLight.emissiveIntensity = on ? 0.6 : 0;
  }

  /** Lay sample cards in the tray. Each card shows its input and expected output. */
  deal(list) {
    for (const card of this.cards) card.group.removeFromParent();
    this.cards = list.map((sample, i) => {
      const group = new Group();
      const custom = sample.name.startsWith('custom');
      const mesh = new Mesh(new RoundedBoxGeometry(2.06, 0.05, 1.5, 3, 0.022), new MeshPhysicalMaterial({
        color: custom ? STATE.pending : '#ffffff', roughness: 0.6, clearcoat: 0.2, envMap: this.env, envMapIntensity: 0.7
      }));
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      const face = new Mesh(new PlaneGeometry(2.0, 1.44), new MeshPhysicalMaterial({
        map: this.cardFace(sample), transparent: true, roughness: 0.7, envMap: this.env, envMapIntensity: 0.6, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      }));
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.0262;
      face.receiveShadow = true;
      group.add(face);
      this.tray.add(group);
      return { group, mesh, face, sample, slide: 0, lift: 0, index: i };
    });
    this.placeCards();
  }
  cardFace({ name, input, output }) {
    return picture(800, 576, (c, w, h) => {
      c.fillStyle = '#17191b'; c.textBaseline = 'alphabetic';
      c.font = `92px ${DISPLAY}`;
      c.fillText(name, 40, 116);
      const block = (label, text, y) => {
        c.font = `600 44px ${TEXT}`; c.fillText(label, 42, y);
        let size = 74;
        do { c.font = `500 ${size}px ${MONO}`; size -= 2; } while (c.measureText(text).width > w - 84);
        c.fillText(text, 42, y + 82);
      };
      block('Input', input, 222);
      block('Expected', output, 408);
    });
  }
  /** A failing random test is kept as one of your own cases. */
  keep(card, name) {
    card.sample = { ...card.sample, name };
    card.mesh.material.color.set(STATE.pending);
    card.face.material.map.dispose();
    card.face.material.map = this.cardFace(card.sample);
  }
  placeCards() {
    const n = this.cards.length;
    this.cards.forEach((card, i) => {
      const order = n - 1 - i;
      const fan = (i % 3 - 1) * 0.016;
      card.group.position.set(0.1 + card.slide * 2.3, 0.04 + order * 0.056 + card.lift, 0);
      card.group.rotation.y = fan * (1 - Math.min(1, card.slide * 3));
    });
  }

  /** Colour of the Enter key: amber before a run, then the result. */
  light(state) {
    this.state = state;
    this.enterCap.color.set(STATE[state]);
    this.enterCap.emissive.set(STATE[state]);
  }
  lamp(i, state) {
    const lamp = this.lamps[i];
    if (!lamp) return;
    lamp.state = state;
    const on = state !== 'off';
    lamp.material.color.set(on ? STATE[state] : '#b9bdb8');
    lamp.material.emissive.set(on ? STATE[state] : '#000000');
    lamp.material.emissiveIntensity = on ? 0.42 : 0;
  }

  /** Take one part away from the rest: 0 is assembled, 1 is fully apart. */
  separate(name, amount, instant = false) {
    const part = this.parts[name];
    part.goal = amount;
    if (instant) part.apart = amount;
  }

  /** Move the parts towards where they were sent. Returns true while any is moving. */
  join(dt) {
    let moving = false;
    for (const part of Object.values(this.parts)) {
      const gap = part.goal - part.apart;
      if (!gap) continue;
      part.apart = Math.abs(gap) < 0.0005 ? part.goal : part.apart + gap * (1 - Math.exp(-dt * 11));
      moving = true;
    }
    return moving;
  }

  /** Apply key travel, needle angles, cartridge and part positions. */
  settle() {
    for (const { group, away, apart } of Object.values(this.parts)) {
      group.position.set(away[0] * apart, away[1] * apart, away[2] * apart);
    }
    // The card tray slides in and out of the case.
    this.tray.position.x = LAYOUT.tray.x + (1 - this.reach) * 2.62;
    this.tray.visible = this.reach > 0.01;
    this.dock.visible = this.docked > 0.004;
    this.dock.position.set(LAYOUT.submit.x + (1 - this.docked) * 8, 0, LAYOUT.submit.z);
    this.hinge.rotation.x = -1.95 * this.guard;
    this.lever.rotation.x = -0.52 + 1.04 * this.thrown;
    for (const spare of this.row) {
      spare.group.visible = !!spare.used && this.laid > 0.004 && spare.file !== this.main.file;
      spare.group.position.set(spare.spot, -0.88 + spare.lift, LAYOUT.row.z + (1 - (this.laid || 0)) * 7);
    }
    this.cartridge.position.y = this.jolt.lift;
    this.cartridge.rotation.z = this.jolt.tilt;
    for (const key of Object.values(this.keys)) key.group.position.y = key.rest - key.press * 0.2;
    for (const dial of Object.values(this.dials)) {
      dial.hand.rotation.y = -(-220 + 260 * Math.min(1, dial.value * 0.88)) * Math.PI / 180;
    }
  }
}
