/*
 * Everything here is an extra. Without JavaScript the site is plain HTML, and
 * without WebGL it is the same pages with a picture of the console.
 */
import { home } from './home.js';
import * as guides from './guide.js';
import { startRouter } from './router.js';

const root = document.documentElement;
const $ = selector => document.querySelector(selector);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
root.classList.add('js');

const pages = { home, ...guides };
const ENTER = [3.46, 0.4, 2.05];
const colourOf = state => getComputedStyle(root).getPropertyValue(`--${state}`).trim();

export const app = {
  still: calm.matches,
  stage: null,
  layer: null,
  curtain: null,
  page: null,
  ground: 'pending',
  /** Colour the page by the state of the run. */
  setState(state) {
    const next = state === 'running' ? 'pending' : state;
    app.page?.state?.(state);
    if (next === app.ground) return;
    app.ground = next;
    const colour = colourOf(next);
    const settle = () => {
      root.style.setProperty('--ground', colour);
      root.style.setProperty('--stand', colour);
      $('meta[name="theme-color"]').content = colour;
    };
    if (!app.layer || app.still || root.classList.contains('changing')) { settle(); return; }
    app.layer.flood(colour, app.stage?.spot(...ENTER) || { x: innerWidth / 2, y: innerHeight }, settle);
    setTimeout(() => root.style.setProperty('--stand', colour), 280);
  },
  announce(text) {
    const live = $('#announce');
    live.textContent = '';
    requestAnimationFrame(() => { live.textContent = text; });
  },
  closePage() {
    app.page?.leave?.();
    app.page = null;
    for (const seam of seams.splice(0)) seam.then(remove => remove());
  }
};
const seams = [];

/* Header: the menu on small screens, and readable text over any section */
const bar = $('.bar'), links = $('#links'), menu = $('.menu');
function toggleMenu(open, refocus) {
  menu.setAttribute('aria-expanded', String(open));
  menu.textContent = open ? 'Close' : 'Menu';
  links.classList.toggle('open', open);
  bar.classList.toggle('open', open);
  for (const part of [$('#main'), $('.foot')]) part.inert = open;
  if (open) links.querySelector('a').focus();
  else if (refocus) menu.focus();
}
menu.addEventListener('click', () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true', true));
links.addEventListener('click', event => { if (event.target.closest('a')) toggleMenu(false); });
addEventListener('keydown', event => { if (event.key === 'Escape' && links.classList.contains('open')) toggleMenu(false, true); });
matchMedia('(max-width: 860px)').addEventListener('change', () => toggleMenu(false));

let lastY = scrollY;
function tone() {
  const y = bar.offsetHeight / 2;
  let behind = null;
  for (const section of document.querySelectorAll('[data-tone]:not(.bar)')) {
    const box = section.getBoundingClientRect();
    if (box.top <= y && box.bottom > y) behind = section;
  }
  bar.dataset.tone = behind?.dataset.tone || 'light';
  // Out of the way going down, back again going up.
  const down = scrollY > lastY + 4, up = scrollY < lastY - 4;
  if (down || up) lastY = scrollY;
  if (scrollY < 80) bar.classList.remove('away');
  else if (down) bar.classList.add('away');
  else if (up) bar.classList.remove('away');
  const solid = behind?.classList.contains('solid');
  bar.style.setProperty('--behind', scrollY < 80 ? 'transparent' : solid ? getComputedStyle(behind).backgroundColor : 'var(--ground)');
}
addEventListener('scroll', tone, { passive: true });

/* Copy buttons */
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-copy]');
  if (!button) return;
  const source = document.getElementById(button.dataset.copy);
  try {
    await navigator.clipboard.writeText(source.textContent.trim());
    button.textContent = 'Copied';
    app.announce('Copied to the clipboard.');
  } catch {
    const range = document.createRange();
    range.selectNodeContents(source);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    button.textContent = 'Selected';
    app.announce('Your browser blocked copying, so the commands are selected. Press Control C.');
  }
  setTimeout(() => { button.textContent = 'Copy'; }, 2500);
});

/* Motion preference */
const pause = $('[data-motion]');
function setStill(still) {
  app.still = still;
  root.classList.toggle('still', still);
  if (app.stage) { app.stage.still = still; app.stage.player.still = still; app.stage.dirty = true; }
  pause.textContent = still ? 'Resume motion' : 'Pause motion';
  pause.setAttribute('aria-pressed', String(still));
}
pause.addEventListener('click', () => setStill(!app.still));
calm.addEventListener('change', () => setStill(calm.matches));

/* The console listens to the visitor's keyboard and to taps on its keys. */
addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || !app.stage?.shown || !app.page?.press) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === 'Enter' && event.target.closest?.('a, button, summary, [tabindex="0"]')) return;
  if ('cfast'.includes(key) && key.length === 1) app.page.press(key);
  else if (key === 'Enter') { event.preventDefault(); app.page.press('Enter'); }
});
document.addEventListener('pointerdown', event => {
  if (!app.stage || !app.page?.press || !event.target.closest?.('.stand')) return;
  const key = app.stage.keyAt(event.clientX, event.clientY);
  if (key) { event.preventDefault(); app.page.press(key); }
});
document.addEventListener('pointermove', event => {
  const stand = event.target.closest?.('.stand');
  if (!stand || event.pointerType === 'touch') return;
  stand.style.cursor = app.stage?.keyAt(event.clientX, event.clientY) ? 'pointer' : '';
}, { passive: true });

/* Pages */
function dressSeams() {
  if (!app.makeSeam) return;
  for (const section of document.querySelectorAll('[data-seam]')) {
    seams.push(app.makeSeam(section));
    if ('seamBelow' in section.dataset) seams.push(app.makeSeam(section, { below: true }));
  }
}
function openPage() {
  const main = $('#main');
  if (app.ground !== 'pending') {
    app.ground = 'pending';
    root.style.setProperty('--ground', colourOf('pending'));
    root.style.setProperty('--stand', colourOf('pending'));
  }
  for (const link of links.querySelectorAll('a')) {
    const same = new URL(link.href).pathname === location.pathname && !new URL(link.href).hash;
    link.toggleAttribute('aria-current', same);
    if (same) link.setAttribute('aria-current', 'page');
  }
  app.page = pages[main.dataset.page]?.(main, app) || null;
  if (root.classList.contains('flat')) flatten();
  dressSeams();
  if (app.stage) { app.stage.setPage(document); app.page?.start?.(); }
  tone();
}

/** No 3D here, so show the picture of the console that each stand carries. */
function flatten() {
  root.classList.add('flat');
  for (const stand of document.querySelectorAll('[data-stand]')) {
    const spare = stand.querySelector('noscript');
    if (spare) stand.innerHTML = spare.children.length ? spare.innerHTML : spare.textContent;
  }
}

async function startStage() {
  try {
    const [{ Stage }] = await Promise.all([
      import('./stage/stage.js'),
      import('../vendor/three-r188.min.js'),
      ...['40px "Special Gothic Expanded One"', '600 40px "Special Gothic"', '400 40px "Special Gothic"', '500 40px "Terminal"'].map(font => document.fonts.load(font))
    ]);
    const stage = new Stage($('#stage'), {
      still: app.still,
      onShot: name => app.page?.shot?.(name),
      onState: state => app.setState(state)
    });
    stage.player.still = app.still;
    app.stage = stage;
    stage.arrive();
    stage.setPage(document);
    const tick = now => { app.page?.frame?.(now); stage.frame(now); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    root.classList.add('live');
    app.page?.start?.();
  } catch (error) {
    flatten();
    console.info('The 3D console is unavailable:', error.message);
  }
}

/** The p5 layer waits until the page and console are up. */
async function startCells() {
  try {
    const cells = await import('./cells.js');
    [app.layer, app.curtain] = await Promise.all([cells.makeGround($('#ground')), cells.makeCurtain($('#cells'))]);
    app.makeSeam = cells.makeSeam;
    dressSeams();
  } catch (error) {
    console.info('Page transitions are unavailable:', error.message);
  }
}

setStill(app.still);
openPage();
startRouter(app, openPage);
startStage().then(startCells);
