/*
 * The size to draw at. On phones the address bar slides away while scrolling,
 * which changes the window height again and again. Canvases use the height with
 * the bar gone, and only a real change, such as turning the phone, resizes them.
 */
const touch = matchMedia('(hover: none) and (pointer: coarse)');

function tallest() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;height:100vh;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const height = probe.offsetHeight;
  probe.remove();
  return Math.max(height, innerHeight);
}

export const view = { width: 0, height: 0 };

function measure() {
  const width = document.documentElement.clientWidth;
  if (touch.matches && width === view.width) return false;
  view.width = width;
  view.height = touch.matches ? tallest() : innerHeight;
  return true;
}
measure();

const listeners = new Set();
addEventListener('resize', () => { if (measure()) for (const listener of listeners) listener(view); });

/** Call back after a real change of size. Returns a function that stops it. */
export function onResize(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
