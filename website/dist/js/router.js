/*
 * Moves between pages without reloading, so the console can stay on screen and
 * glide to its next position. Every link still works as an ordinary link: if
 * anything here fails, the browser simply loads the page.
 *
 * The next page is in place, painted and working before the change starts to
 * show, so nothing can hold the wipe up once it is moving.
 */
import { lift } from './leaving.js';

const key = url => { const u = new URL(url, location.href); return u.pathname.replace(/\/index\.html$/, '/'); };
/** Does this link lead to another page of the site? */
export const leavesPage = link => link.origin === location.origin && key(link.href) !== key(location.href);
const painted = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));

export function startRouter(app, openPage) {
  const root = document.documentElement;
  const $ = selector => document.querySelector(selector);
  const pages = new Map();
  let here = key(location.href);
  let turn = 0;             // counts the changes asked for, so the latest one wins
  let moving = false;       // from asking for a page until it is in place
  let tidy = () => {};      // ends a change that is still on screen
  history.scrollRestoration = 'manual';
  if (!history.state) history.replaceState({ y: scrollY }, '');

  const load = path => {
    if (!pages.has(path)) {
      pages.set(path, fetch(path).then(response => {
        if (!response.ok) throw new Error(String(response.status));
        return response.text();
      }).catch(error => { pages.delete(path); throw error; }));
    }
    return pages.get(path);
  };

  /** The page a link leads to, if it is one of ours. */
  const ours = link => {
    if (!link || link.target || link.hasAttribute('download')) return null;
    const url = new URL(link.href);
    return url.origin === location.origin && /(\/|\.html)$/.test(url.pathname) ? url : null;
  };
  const fetchAhead = link => { const url = ours(link); if (url && key(url) !== here) load(url.pathname).catch(() => {}); };

  const peek = event => fetchAhead(event.target.closest?.('a[href]'));
  document.addEventListener('pointerover', peek, { passive: true });
  document.addEventListener('focusin', peek);

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const url = ours(event.target.closest('a[href]'));
    if (!url) return;
    if (key(url) === here) {
      if (!url.hash) {
        event.preventDefault();
        scrollTo({ top: 0, behavior: app.still ? 'auto' : 'smooth' });
      } else if (url.pathname !== location.pathname) {
        // "/" and "/index.html" are one page, but the browser would load it again.
        event.preventDefault();
        location.hash = url.hash;
      }
      return;
    }
    event.preventDefault();
    // A click from the keyboard has no position, so start at the link itself.
    const box = event.target.closest('a').getBoundingClientRect();
    const origin = event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    go(url, { origin });
  });

  addEventListener('popstate', event => {
    const url = new URL(location.href);
    if (key(url) === here) { turn++; moving = false; if (event.state?.y != null) scrollTo(0, event.state.y); return; }
    // A swipe back already comes with the browser's own animation.
    go(url, { back: true, plain: event.hasUAVisualTransition, y: event.state?.y || 0, origin: { x: innerWidth / 2, y: 0 } });
  });
  let saving;
  addEventListener('scroll', () => {
    clearTimeout(saving);
    saving = setTimeout(() => { if (!moving) history.replaceState({ ...history.state, y: scrollY }, ''); }, 120);
  }, { passive: true });

  /** The console is in view, and no solid section or open menu lies over it. */
  const exposed = () => !!app.stage?.aim() && !$('.bar.open') && [...$('main').querySelectorAll('.solid'), $('.foot')].every(part => {
    const box = part.getBoundingClientRect();
    return box.top >= innerHeight || box.bottom <= 0;
  });

  async function go(url, { origin, back = false, plain = false, y = 0 }) {
    const mine = ++turn;
    moving = true;
    try {
      const html = await load(url.pathname);
      if (mine !== turn) return;
      const next = new DOMParser().parseFromString(html, 'text/html');
      const main = next.querySelector('main');
      if (!main) throw new Error('not a page');

      tidy();
      const { stage, wipe } = app;
      const show = wipe && !app.still && !plain && !document.hidden;
      root.classList.add('changing');
      if (!back) history.replaceState({ ...history.state, y: scrollY }, '');
      const clear = show && stage?.shown && !stage.narrow && exposed();
      const old = show && lift(app);
      if (!back) history.pushState({ y: 0 }, '', url);
      here = key(url);
      moving = false;

      const sweep = app.closePage();
      document.title = next.title;
      // Pictures for visitors without 3D would download even while hidden.
      if (stage) main.querySelectorAll('noscript').forEach(spare => spare.remove());
      document.adoptNode(main);
      if (old) $('.foot').before(main); else $('main').replaceWith(main);
      const target = url.hash && document.getElementById(url.hash.slice(1));
      if (target) target.scrollIntoView({ block: 'start' });
      else scrollTo(0, y);
      stage?.arrive();
      openPage();
      main.focus({ preventScroll: true });
      app.announce(document.title);
      if (!show) { sweep(); root.classList.remove('changing'); return; }

      // The console glides from page to page in front of it all. If something
      // lies over it on either one, the old page keeps a picture of it instead.
      // So it does on a small screen, where the way across leads over the text.
      if (clear && exposed()) { root.classList.add('raised'); old.querySelector('.was-stage').remove(); }
      const end = tidy = () => {
        tidy = () => {};
        wipe.finish();
        old.remove();
        sweep();
        root.classList.remove('changing', 'raised');
      };
      await painted();
      if (tidy === end) await wipe.run(origin, old);
      if (tidy === end) end();
    } catch (error) {
      console.info('Loading the page the ordinary way:', error.message);
      if (location.href === url.href) location.reload(); else location.assign(url);
    }
  }

  /** Have the pages in the header and footer ready before they are asked for. */
  return function prepare() {
    if (navigator.connection?.saveData) return;
    const fetchAll = () => document.querySelectorAll('.bar a[href], .foot a[href]').forEach(fetchAhead);
    if (window.requestIdleCallback) requestIdleCallback(fetchAll, { timeout: 3000 }); else setTimeout(fetchAll, 600);
  };
}
