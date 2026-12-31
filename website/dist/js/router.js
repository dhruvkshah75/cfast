/*
 * Moves between pages without reloading, so the console can stay on screen and
 * glide to its next position. Every link still works as an ordinary link: if
 * anything here fails, the browser simply loads the page.
 */
const key = url => { const u = new URL(url, location.href); return u.pathname.replace(/\/index\.html$/, '/'); };

export function startRouter(app, openPage) {
  const pages = new Map();
  let here = key(location.href);
  let busy = false;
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

  const peek = event => { const url = ours(event.target.closest?.('a[href]')); if (url && key(url) !== here) load(url.pathname).catch(() => {}); };
  document.addEventListener('pointerover', peek, { passive: true });
  document.addEventListener('focusin', peek);

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const url = ours(event.target.closest('a[href]'));
    if (!url) return;
    if (key(url) === here) {
      if (url.hash) return;
      event.preventDefault();
      scrollTo({ top: 0, behavior: app.still ? 'auto' : 'smooth' });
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
    if (key(url) === here) { if (event.state?.y != null) scrollTo(0, event.state.y); return; }
    go(url, { back: true, y: event.state?.y || 0, origin: { x: innerWidth / 2, y: 0 } });
  });
  let saving;
  addEventListener('scroll', () => {
    clearTimeout(saving);
    saving = setTimeout(() => { if (!busy) history.replaceState({ ...history.state, y: scrollY }, ''); }, 120);
  }, { passive: true });

  async function go(url, { origin, back = false, y = 0 } = {}) {
    if (busy) return;
    busy = true;
    const root = document.documentElement;
    const { curtain, stage } = app;
    const show = curtain && !app.still;
    try {
      if (!back) history.replaceState({ ...history.state, y: scrollY }, '');
      const page = load(url.pathname);
      if (show) root.classList.add('changing');
      const [html] = await Promise.all([page, show ? curtain.cover(origin) : null]);
      const next = new DOMParser().parseFromString(html, 'text/html');
      if (!next.querySelector('main')) throw new Error('not a page');

      if (!back) history.pushState({ y: 0 }, '', url);
      here = key(url);
      app.closePage();
      document.title = next.title;
      const main = next.querySelector('main');
      // Pictures for visitors without 3D would download even while hidden.
      if (stage) main.querySelectorAll('noscript').forEach(spare => spare.remove());
      document.adoptNode(main);
      document.querySelector('main').replaceWith(main);
      root.classList.add('changing');
      const target = url.hash && document.getElementById(url.hash.slice(1));
      if (target) target.scrollIntoView({ block: 'start' });
      else scrollTo(0, y);
      stage?.arrive();
      openPage();
      main.focus({ preventScroll: true });
      app.announce(document.title);

      if (show) {
        const heading = main.querySelector('h1');
        const seen = !target && y < 40;
        if (seen) await curtain.title(heading);
        const box = seen ? heading.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, height: 0 };
        await curtain.open({ x: box.left, y: box.top + box.height / 2 });
      }
      root.classList.remove('changing');
      busy = false;
      if (key(location.href) !== here) go(new URL(location.href), { back: true, y: history.state?.y || 0, origin: { x: innerWidth / 2, y: 0 } });
    } catch {
      location.href = url;
    }
  }
}
