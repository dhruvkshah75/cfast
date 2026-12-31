/* Reading terminal output that still has its colour codes in it. */
const CODE = /(\x1b\[[0-9;]*m)/;
const colour = bit => /^\x1b\[([0-9;]*)m$/.exec(bit)?.[1];

/** Lines of [style, text] runs, for the console's screen. */
export function parse(output) {
  return output.replace(/\n$/, '').split('\n').map(line => {
    const runs = [];
    let style = '';
    for (const bit of line.split(CODE)) {
      const code = colour(bit);
      if (code !== undefined) style = code === '0' ? '' : code;
      else if (bit) runs.push([style, bit]);
    }
    return runs;
  });
}

const CLASSES = { '1;32': 'ok', '1;31': 'bad', '31': 'bad', '33': 'dbg', '36': 'tag' };

/** The same output as DOM nodes, coloured the way the terminal colours it. */
export function transcript(output) {
  const out = document.createDocumentFragment();
  parse(output).forEach((line, i) => {
    if (i) out.append('\n');
    for (const [style, text] of line) {
      if (!CLASSES[style]) { out.append(text); continue; }
      const span = document.createElement('span');
      span.className = CLASSES[style];
      span.textContent = text;
      out.append(span);
    }
  });
  return out;
}

export const plain = output => output.replace(/\x1b\[[0-9;]*m/g, '');
export const summary = output => plain(output).split('\n').pop();
