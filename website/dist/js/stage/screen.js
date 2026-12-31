/*
 * The console's screen: a small terminal drawn on a canvas. It understands the
 * colour codes cfast really prints, and wraps long lines like a terminal does.
 */
import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from '../../vendor/three-r188.min.js';

const INKS = {
  '': '#f1f3ee',
  '1;32': '#5fe08d',
  '1;31': '#ff7c6b',
  '31': '#ff7c6b',
  '33': '#ffd34d',
  '36': '#7fdcf0',
  dim: '#8d938f'
};

export class Screen {
  constructor({ width = 2016, height = 1056, columns = 57, rows = 14, pad = 70, ticker = false } = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.columns = columns;
    this.rows = rows;
    this.pad = pad;
    this.cell = (width - pad * 2) / columns;
    this.leading = (height - pad * 1.5) / rows;
    this.context = this.canvas.getContext('2d');
    this.lines = [];
    this.cursor = true;
    this.ticker = ticker;
    this.slide = 0;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.anisotropy = 8;
    this.draw();
  }
  /** Break one parsed line at the edge of the screen. */
  wrap(runs) {
    const out = [[]];
    let used = 0;
    for (const [style, text] of runs) {
      let rest = text;
      while (rest) {
        const take = rest.slice(0, this.columns - used);
        out[out.length - 1].push([style, take]);
        rest = rest.slice(take.length);
        used += take.length;
        if (rest) { out.push([]); used = 0; }
      }
    }
    return out;
  }
  /** Characters that don't fit on a ticker. */
  overflow() {
    const last = this.lines[this.lines.length - 1] || [];
    return Math.max(0, last.reduce((sum, [, text]) => sum + text.length, 0) - this.columns);
  }
  clear() { this.lines = []; this.draw(); }
  print(runs) { this.lines.push(runs); this.draw(); }
  replaceLast(runs) { this.lines[this.lines.length - 1] = runs; this.draw(); }
  show(lines, cursor = false) { this.lines = lines.slice(); this.cursor = cursor; this.draw(); }
  blink(on) { if (on !== this.cursor) { this.cursor = on; this.draw(); } }
  draw() {
    const { context: c, canvas, pad, cell, leading } = this;
    c.fillStyle = '#07090a';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.font = `500 ${(cell / 0.6).toFixed(1)}px "Terminal", monospace`;
    c.textBaseline = 'middle';
    // A ticker shows one long line that slides sideways instead of wrapping.
    const wrapped = this.ticker ? this.lines.slice(-1) : this.lines.flatMap(line => this.wrap(line));
    const view = wrapped.slice(-this.rows);
    const shift = this.ticker ? this.slide * cell : 0;
    view.forEach((runs, row) => {
      let column = 0;
      const y = pad * 0.75 + (row + 0.5) * leading;
      for (const [style, text] of runs) {
        c.fillStyle = INKS[style] || INKS[''];
        for (const letter of text) {
          if (letter !== ' ') c.fillText(letter, pad + column * cell - shift, y);
          column++;
        }
      }
      if (this.cursor && row === view.length - 1) {
        c.fillStyle = INKS[''];
        c.fillRect(pad + column * cell + cell * 0.12, y - leading * 0.36, cell * 0.72, leading * 0.72);
      }
    });
    this.texture.needsUpdate = true;
  }
}
