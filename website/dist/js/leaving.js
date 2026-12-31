/*
 * The page being left. When a page changes, the old one is lifted into a layer
 * above the new one, exactly where it was in the window, and stays until the
 * cells have wiped it away. By then it is only a picture: nothing in it can be
 * pressed, focused or read out. The layer itself still catches the pointer, so a
 * second click can't land on a part of the new page that nobody can see yet.
 */
const $ = selector => document.querySelector(selector);

function copy(canvas, name) {
  const picture = document.createElement('canvas');
  picture.width = canvas.width;
  picture.height = canvas.height;
  picture.getContext('2d').drawImage(canvas, 0, 0);
  picture.style.cssText = canvas.style.cssText;
  picture.className = name;
  return picture;
}

export function lift({ stage, layer: ground }) {
  const root = document.documentElement;
  const main = $('main'), bar = $('.bar'), foot = $('.foot');
  const y = scrollY, top = main.getBoundingClientRect().top;
  const layer = document.createElement('div');
  layer.className = 'leaving';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.width = `${root.clientWidth}px`;
  const colours = getComputedStyle(root);
  for (const name of ['--ground', '--stand']) layer.style.setProperty(name, colours.getPropertyValue(name));

  if (ground?.busy) layer.append(copy(ground.canvas, 'was-ground'));
  if (stage?.shown) { stage.shoot(); layer.append(copy(stage.canvas, 'was-stage')); }

  // Moving an element forgets how far its code blocks were scrolled sideways.
  const slid = [...main.querySelectorAll('pre')].filter(pre => pre.scrollLeft).map(pre => [pre, pre.scrollLeft]);
  const header = bar.cloneNode(true);
  if (bar.matches(':focus-within')) header.classList.remove('away');
  const parts = [main, foot.cloneNode(true), header];
  for (const part of parts) part.inert = true;
  layer.append(...parts);
  document.body.append(layer);
  layer.scrollTop = y;
  layer.scrollTop += main.getBoundingClientRect().top - top;
  for (const [pre, x] of slid) pre.scrollLeft = x;
  return layer;
}
