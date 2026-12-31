/*
 * Everything that changes the page happens in terminal cells, drawn with p5.js:
 *
 *   flood   the ground takes the colour of a finished run, spreading from Enter
 *   change  one page is wiped away and the next one printed
 *   seams   the edge of a section breaks up into cells as it scrolls in
 */
import p5 from '../vendor/p5-2.4.0.min.js';

const GLYPHS = '0123456789{}()<>+-*/=;:&|%_$#';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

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
  draw();
  c.restore();
}

/** A field of cells, each switching over as a wave from `origin` reaches it. */
class Field {
  constructor(p, cell) { this.p = p; this.cell = cell; }

  start({ origin, seconds, fill, ink, clear = false }) {
    const { p, cell } = this;
    this.cols = Math.ceil(p.width / cell);
    this.rows = Math.ceil(p.height / cell);
    this.fill = fill; this.ink = ink; this.clear = clear;
    this.born = performance.now();
    const far = Math.max(...[[0, 0], [p.width, 0], [0, p.height], [p.width, p.height]].map(([x, y]) => p.dist(origin.x, origin.y, x, y)));
    const seed = p.random(100);
    this.live = [];
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const x = (col + 0.5) * cell, y = (row + 0.5) * cell;
        const ragged = p.noise(col * 0.17, row * 0.17, seed) * 0.42 + p.random(0.12);
        this.live.push({ x, y, at: (p.dist(origin.x, origin.y, x, y) / far * 0.62 + ragged * 0.5) * seconds, glyph: GLYPHS[Math.floor(p.random(GLYPHS.length))] });
      }
    }
    this.span = seconds * 0.34;
    p.noStroke();
    p.rectMode(p.CENTER);
  }

  /** Draw only the cells that are changing. Returns true once all are done. */
  step() {
    const { p, cell, clear } = this;
    const time = (performance.now() - this.born) / 1000;
    const c = p.drawingContext;
    const letters = [];
    p.fill(this.fill);
    this.live = this.live.filter(spot => {
      const k = (time - spot.at) / this.span;
      if (k <= 0) return true;
      const done = k >= 1;
      if (clear) c.clearRect(spot.x - cell / 2 - 0.5, spot.y - cell / 2 - 0.5, cell + 1, cell + 1);
      const grown = 1 - Math.pow(1 - clamp(k), 3);
      const size = cell * (clear ? 1 - grown : grown) + (done && !clear ? 1 : 0);
      if (size > 0.5) p.rect(spot.x, spot.y, size, size);
      if (!done && (clear ? k < 0.8 : k < 0.72)) letters.push(spot);
      return !done;
    });
    write(c, this.ink, cell * 0.62, () => { for (const spot of letters) c.fillText(spot.glyph, spot.x, spot.y + 1); });
    return !this.live.length;
  }
}

const size = () => (innerWidth <= 860 ? 26 : 36);
const density = () => Math.min(devicePixelRatio || 1, 1.5);

/** The coloured ground behind the console. */
export async function makeGround(host) {
  let field, finish = null;
  const p = await mount(host, (p, ready) => {
    p.setup = () => {
      p.pixelDensity(density());
      p.createCanvas(document.documentElement.clientWidth, innerHeight);
      field = new Field(p, size());
      p.noLoop();
      ready();
    };
    p.draw = () => { if (finish && field.step()) { const end = finish; finish = null; p.noLoop(); end(); p.clear(); } };
  });
  addEventListener('resize', () => { if (!finish) p.resizeCanvas(document.documentElement.clientWidth, innerHeight, true); });
  return {
    /** Spread `colour` from a point, then call `settle` to make it the ground. */
    flood(colour, origin, settle) {
      if (finish) { finish(); finish = null; p.clear(); }
      field.cell = size();
      field.start({ origin, seconds: 0.75, fill: colour, ink: '#000000' });
      finish = settle;
      p.loop();
    }
  };
}

/** The curtain between two pages. */
export async function makeCurtain(host) {
  let field, job = null;
  const p = await mount(host, (p, ready) => {
    p.setup = () => {
      p.pixelDensity(density());
      p.createCanvas(document.documentElement.clientWidth, innerHeight);
      field = new Field(p, size());
      p.noLoop();
      ready();
    };
    p.draw = () => { if (job && job.step()) { const { end } = job; job = null; p.noLoop(); end(); } };
  });
  const play = step => new Promise(end => { job = { step, end }; p.loop(); });
  host.hidden = true;
  return {
    cover(origin) {
      host.hidden = false;
      p.resizeCanvas(document.documentElement.clientWidth, innerHeight, true);
      field.cell = size();
      field.start({ origin, seconds: 0.36, fill: '#000000', ink: '#ffffff' });
      return play(() => field.step());
    },
    /** Type a heading exactly where the page will show it. */
    title(heading) {
      const letters = measure(heading);
      const born = performance.now(), pace = Math.min(14, 200 / Math.max(1, letters.length));
      let drawn = 0;
      const c = p.drawingContext;
      return play(() => {
        const due = Math.min(letters.length, Math.floor((performance.now() - born) / pace) + 1);
        c.save();
        c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#ffffff';
        for (; drawn < due; drawn++) { const l = letters[drawn]; c.font = l.font; c.fillText(l.char, l.x, l.y); }
        c.restore();
        return drawn >= letters.length;
      });
    },
    async open(origin) {
      field.start({ origin, seconds: 0.44, fill: '#000000', ink: '#000000', clear: true });
      await play(() => field.step());
      p.clear();
      host.hidden = true;
    }
  };
}

/** Where each letter of a heading sits in the window, as canvas coordinates. */
function measure(heading) {
  if (!heading) return [];
  const letters = [], range = document.createRange();
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const probe = document.createElement('canvas').getContext('2d');
  const style = getComputedStyle(heading);
  const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  probe.font = font;
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = probe.measureText('x');
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (let i = 0; i < node.length; i++) {
      if (/\s/.test(node.data[i])) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const box = range.getBoundingClientRect();
      letters.push({ char: node.data[i], x: box.left, y: box.top + (box.height - up - down) / 2 + up, font });
    }
  }
  return letters;
}

/** Break the edge of a section into cells. `below` puts the seam underneath. */
export async function makeSeam(section, { below = false } = {}) {
  const host = document.createElement('div');
  host.className = below ? 'seam seam-below' : 'seam';
  host.setAttribute('aria-hidden', 'true');
  section.prepend(host);
  const colour = section.dataset.seam;
  let progress = 0;
  const p = await mount(host, (p, ready) => {
    p.setup = () => { p.pixelDensity(density()); p.createCanvas(host.clientWidth, host.clientHeight); p.noStroke(); p.rectMode(p.CENTER); p.noLoop(); ready(); };
    p.draw = () => {
      p.clear();
      const cell = size() * 0.78, rows = Math.ceil(p.height / cell), cols = Math.ceil(p.width / cell) + 1;
      const c = p.drawingContext;
      const letters = [];
      p.fill(colour);
      for (let row = 0; row < rows; row++) {
        // Row 0 touches the section, and cells thin out away from it.
        const y = below ? (row + 0.5) * cell : p.height - (row + 0.5) * cell;
        for (let col = 0; col < cols; col++) {
          const n = p.noise(col * 0.21, row * 0.33, below ? 9 : 3) * 0.75 + p.noise(col * 1.7, row * 1.3) * 0.5;
          const k = clamp((1.25 - (row + 0.5) / rows * 1.5 + progress * 0.95 - n * 1.15) * 2.4);
          const x = (col + 0.5) * cell;
          if (k > 0.06) p.rect(x, y, k >= 1 ? cell + 1 : cell * k, k >= 1 ? cell + 1 : cell * k);
          else if (n < 0.62 && row < rows - 1) letters.push([GLYPHS[(col * 7 + row * 13) % GLYPHS.length], x, y]);
        }
      }
      write(c, colour, cell * 0.6, () => { for (const [glyph, x, y] of letters) c.fillText(glyph, x, y); });
    };
  });
  let visible = false;
  const update = () => {
    if (!visible) return;
    const box = host.getBoundingClientRect();
    const next = clamp((innerHeight - box.top) / (innerHeight * 0.85));
    if (Math.abs(next - progress) < 0.004) return;
    progress = next;
    p.redraw();
  };
  const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
  watch.observe(host);
  const resize = () => { p.resizeCanvas(host.clientWidth, host.clientHeight, true); progress = -1; visible ? update() : p.redraw(); };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', resize);
  p.redraw();
  return () => { watch.disconnect(); removeEventListener('scroll', update); removeEventListener('resize', resize); p.remove(); };
}
