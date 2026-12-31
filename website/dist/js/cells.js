/*
 * Everything that changes the page happens in terminal cells, drawn with p5.js:
 *
 *   flood   the ground takes the colour of a finished run, spreading from Enter
 *   wipe    a ring of cells crosses the window from the link that was pressed,
 *           the old page ahead of it and the new one already behind it
 *   seams   the edge of a section breaks up into cells while it moves
 *
 * Each of these runs to its end by itself. None of them waits for the network,
 * for more scrolling or for another step, so none can stop part of the way.
 */
import p5 from '../vendor/p5-2.4.0.min.js';
import { view, onResize } from './viewport.js';

const GLYPHS = '0123456789{}()<>+-*/=;:&|%_$#';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out = t => 1 - Math.pow(1 - t, 3);

function mount(host, sketch) {
  return new Promise(ready => {
    new p5(p => sketch(p, () => ready(p)), host);
  });
}

/** Letters go straight to the canvas, without disturbing the fill p5 remembers. */
function write(c, colour, pixels, draw) {
  c.save();
  c.fillStyle = colour;
  c.font = `500 ${Math.round(pixels)}px "Terminal", monospace`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  draw(c);
  c.restore();
}

/**
 * The cells of a window in the order a wave from `origin` reaches them. `far` runs
 * from 0, where the wave enters the window, to 1 at the farthest corner. `ragged`
 * keeps the front from being a clean circle.
 */
function spread(p, cell, origin) {
  const cols = Math.ceil(p.width / cell), rows = Math.ceil(p.height / cell), seed = p.random(100);
  const reach = Math.max(...[[0, 0], [p.width, 0], [0, p.height], [p.width, p.height]].map(([x, y]) => p.dist(origin.x, origin.y, x, y)));
  const near = p.dist(origin.x, origin.y, clamp(origin.x, 0, p.width), clamp(origin.y, 0, p.height));
  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.5) * cell, y = (row + 0.5) * cell;
      cells.push({
        x, y,
        far: Math.max(0, p.dist(origin.x, origin.y, x, y) - near) / (reach - near),
        ragged: p.noise(col * 0.17, row * 0.17, seed) * 0.42 + p.random(0.12),
        glyph: GLYPHS[Math.floor(p.random(GLYPHS.length))]
      });
    }
  }
  return { cols, rows, cells };
}

const size = () => (view.width <= 860 ? 26 : Math.max(36, Math.round(view.width / 48)));
const density = () => Math.min(devicePixelRatio || 1, 1.5);

/** A canvas over the whole window that only draws while `step` has work to do. */
function sheet(host, step) {
  return mount(host, (p, ready) => {
    p.setup = () => {
      p.pixelDensity(density());
      p.createCanvas(view.width, view.height);
      p.noStroke();
      p.rectMode(p.CENTER);
      p.noLoop();
      ready();
    };
    p.draw = step;
  });
}

/** The coloured ground behind the console. */
export async function makeGround(host) {
  const SECONDS = 0.75, SPAN = 0.255;
  let live = [], born = 0, cell = 36, colour = '', settle = null;
  const p = await sheet(host, () => { if (settle) step(); });

  /** Draw only the cells that are changing. */
  function step() {
    const time = (performance.now() - born) / 1000, letters = [];
    p.fill(colour);
    live = live.filter(spot => {
      const k = (time - spot.at) / SPAN;
      if (k <= 0) return true;
      const width = cell * out(clamp(k)) + (k >= 1 ? 1 : 0);
      if (width > 0.5) p.rect(spot.x, spot.y, width, width);
      if (k < 0.72) letters.push(spot);
      return k < 1;
    });
    write(p.drawingContext, '#000000', cell * 0.62, c => { for (const spot of letters) c.fillText(spot.glyph, spot.x, spot.y + 1); });
    if (!live.length) finish();
  }
  function stop() { settle = null; p.noLoop(); p.clear(); }
  function finish() { if (settle) { settle(); stop(); } }

  onResize(() => { finish(); p.resizeCanvas(view.width, view.height, true); });
  return {
    get canvas() { return p.drawingContext.canvas; },
    get busy() { return !!settle; },
    /** Spread `next` from a point, then call `done` to make it the ground. */
    flood(next, origin, done) {
      finish();
      cell = size();
      live = spread(p, cell, origin).cells;
      for (const spot of live) spot.at = (spot.far * 0.62 + spot.ragged * 0.5) * SECONDS;
      colour = next;
      settle = done;
      born = performance.now();
      p.loop();
    },
    /** Drop a flood without settling it, because the page it belongs to is gone. */
    halt() { if (settle) stop(); }
  };
}

/** The change from one page to the next. */
export async function makeWipe(host) {
  // The life of one cell, in seconds. The page behind it changes at TURN, while it is full.
  const GROW = 0.075, HOLD = 0.03, SHRINK = 0.125, TURN = GROW + HOLD / 2, LIFE = GROW + HOLD + SHRINK;
  // How long the ring takes to the farthest corner, and how ragged it is.
  const CROSS = 0.5, RAGGED = 0.15;
  let cells = [], cols = 0, rows = 0, cell = 36, clock = 0, last = 0, old = null, done = null;
  const p = await sheet(host, () => { if (done) step(); });

  function step() {
    const now = performance.now();
    // A slow frame holds the ring back for that frame. It never makes it jump.
    clock += Math.min(now - last, 50) / 1000;
    last = now;
    const ahead = [], behind = [];
    let left = '', busy = false;
    p.clear();
    p.fill('#000000');
    for (let row = 0, i = 0; row < rows; row++) {
      let from = -1;
      const keep = to => { if (from >= 0) left += `M${from * cell} ${row * cell}H${to * cell}V${(row + 1) * cell}H${from * cell}Z`; from = -1; };
      for (let col = 0; col < cols; col++, i++) {
        const spot = cells[i], age = clock - spot.at;
        if (age < TURN) { if (from < 0) from = col; } else keep(col);
        if (age >= LIFE) continue;
        busy = true;
        if (age <= 0) continue;
        const shrink = (age - GROW - HOLD) / SHRINK;
        const k = age < GROW ? out(age / GROW) : shrink > 0 ? 1 - shrink * shrink : 1;
        p.rect(spot.x, spot.y, cell * k + (k === 1 ? 1 : 0), cell * k + (k === 1 ? 1 : 0));
        if (shrink <= 0) ahead.push(spot); else if (shrink < 0.85) behind.push(spot);
      }
      keep(cols);
    }
    const c = p.drawingContext;
    write(c, '#ffffff', cell * 0.62, () => { for (const spot of ahead) c.fillText(spot.glyph, spot.x, spot.y + 1); });
    write(c, '#000000', cell * 0.62, () => { for (const spot of behind) c.fillText(spot.glyph, spot.x, spot.y + 1); });
    old.style.clipPath = left ? `path("${left}")` : 'inset(50%)';
    if (!busy) finish();
  }
  function finish() {
    if (!done) return;
    const end = done;
    done = old = null;
    p.noLoop();
    p.clear();
    host.hidden = true;
    end();
  }

  host.hidden = true;
  onResize(finish);
  return {
    /** Wipe `page` away, starting from a point in the window. */
    run(origin, page) {
      finish();
      host.hidden = false;
      if (p.width !== view.width || p.height !== view.height) p.resizeCanvas(view.width, view.height, true);
      cell = size();
      ({ cols, rows, cells } = spread(p, cell, origin));
      // Slightly under 1, so the ring speeds up on its way out of the window.
      for (const spot of cells) spot.at = Math.pow(spot.far, 0.82) * CROSS + spot.ragged * RAGGED;
      clock = 0;
      last = performance.now();
      old = page;
      return new Promise(end => { done = end; p.loop(); });
    },
    finish
  };
}

/*
 * Section edges come loose while the page scrolls and close again when it stops,
 * so an edge is never left broken up on screen. All of them share one clock.
 */
const CLOSE = 0.34;   // seconds to close after scrolling hard
const edges = new Set();
let push = 0, loose = 0, lastY = scrollY, lastTime = 0, running = false;

function loosen() {
  const now = performance.now(), dt = Math.min(now - lastTime, 50) / 1000;
  lastTime = now;
  push = Math.max(0, push - dt / CLOSE);
  loose += (push - loose) * (1 - Math.exp(-dt / 0.055));
  if (!push && loose < 0.03) loose = 0;
  for (const edge of edges) edge.draw();
  running = loose > 0 || push > 0;
  if (running) requestAnimationFrame(loosen);
}
addEventListener('scroll', () => {
  const moved = Math.abs(scrollY - lastY);
  lastY = scrollY;
  // Landing somewhere else on the page isn't scrolling.
  if (moved > innerHeight) return;
  push = Math.min(1, push + moved / 170);
  if (running || !push) return;
  running = true;
  lastTime = performance.now();
  requestAnimationFrame(loosen);
}, { passive: true });

/** Break up the edge of a section as it moves. `below` puts the seam underneath. */
export async function makeSeam(section, { below = false, quiet = () => false } = {}) {
  const host = document.createElement('div');
  host.className = below ? 'seam seam-below' : 'seam';
  host.setAttribute('aria-hidden', 'true');
  section.prepend(host);
  const colour = section.dataset.seam;
  let amount = 0, visible = false;
  const p = await mount(host, (p, ready) => {
    p.setup = () => { p.pixelDensity(density()); p.createCanvas(host.clientWidth, host.clientHeight); p.noStroke(); p.rectMode(p.CENTER); p.noLoop(); ready(); };
    p.draw = () => {
      p.clear();
      if (!amount) return;
      const cell = size() * 0.78, rows = Math.ceil(p.height / cell), cols = Math.ceil(p.width / cell) + 1;
      const c = p.drawingContext;
      const letters = [];
      p.fill(colour);
      for (let row = 0; row < rows; row++) {
        // Row 0 touches the section, and cells thin out away from it.
        const y = below ? (row + 0.5) * cell : p.height - (row + 0.5) * cell;
        for (let col = 0; col < cols; col++) {
          const n = p.noise(col * 0.21, row * 0.33, below ? 9 : 3) * 0.75 + p.noise(col * 1.7, row * 1.3) * 0.5;
          const reach = amount * 2.3 - 0.1 - (row + 0.5) / rows * 1.5 - n * 1.15;
          const k = clamp(reach * 2.4);
          const x = (col + 0.5) * cell;
          if (k > 0.06) p.rect(x, y, k >= 1 ? cell + 1 : cell * k, k >= 1 ? cell + 1 : cell * k);
          else if (reach > -0.4 && n < 0.62 && row < rows - 1) letters.push([GLYPHS[(col * 7 + row * 13) % GLYPHS.length], x, y]);
        }
      }
      write(c, colour, cell * 0.6, () => { for (const [glyph, x, y] of letters) c.fillText(glyph, x, y); });
    };
  });
  const edge = {
    draw() {
      const next = visible && !quiet() ? loose : 0;
      if (next === amount) return;
      amount = next;
      p.redraw();
    }
  };
  const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; edge.draw(); });
  watch.observe(host);
  edges.add(edge);
  const still = onResize(() => { p.resizeCanvas(host.clientWidth, host.clientHeight, true); amount = 0; });
  return () => { watch.disconnect(); edges.delete(edge); still(); p.remove(); };
}
