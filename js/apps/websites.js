// ============ TOOL: WEBSITES ============
// T6 — links to websites I've designed. One card per site; a card opens the
// site in a new tab. The list lives on the 'websites' entry in CFG.tools
// (js/config.js -> sites), compiled into js/site.js, so the tile works off
// disk (file://) as well as on Pages. Adding a site = one object in that list,
// then tools/build.sh.
//
// Each card tries the site's own favicon and falls back to a monogram. The
// status line pings every site (no-cors HEAD: it proves the host answers, not
// what it served) so a site that is down shows up here first.
//
// mount(root) builds everything inside root and returns destroy().

import { h, statusBar } from './ui.js';
import { CFG } from '../config.js';

const PING_MS = 8000;

const host = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch (e) { return u; } };
const shown = u => u.replace(/^https?:\/\//, '').replace(/\/$/, '');

function sites() {
  const t = (CFG.tools || []).find(x => x.id === 'websites') || {};
  return (t.sites || []).filter(s => s && s.url);
}

function icon(s) {
  const mono = h('span.ph', { text: (s.name || host(s.url)).trim().charAt(0).toUpperCase() });
  const box = h('span.ws-icon', null, mono);
  const src = s.icon || (new URL(s.url).origin + '/favicon.ico');
  const img = h('img', { alt: '', src, referrerpolicy: 'no-referrer' });
  img.addEventListener('load', () => { if (img.naturalWidth > 1) box.replaceChildren(img); });
  return box;
}

export function mount(root) {
  const list = sites();
  const st = statusBar();
  let dead = false;

  const cards = list.map((s, i) => {
    const dot = h('span.ws-dot', { title: 'not checked yet' });
    const copy = h('button.app-btn', { type: 'button', title: 'Copy the address' }, 'Copy link');
    copy.addEventListener('click', async ev => {
      ev.stopPropagation();
      try { await navigator.clipboard.writeText(s.url); copy.textContent = 'Copied'; }
      catch (e) { copy.textContent = 'Copy failed'; }
      setTimeout(() => { if (!dead) copy.textContent = 'Copy link'; }, 1400);
    });
    const card = h('li.ws-card', { '--i': i },
      h('a.ws-hit', { href: s.url, target: '_blank', rel: 'noopener', 'aria-label': 'Open ' + s.name + ' in a new tab' }),
      h('div.ws-head', null,
        icon(s),
        h('div.ws-text', null,
          h('div.ws-name', null, h('span', { text: s.name }), s.tag ? h('span.ws-tag', { text: s.tag }) : null),
          h('div.ws-url', null, dot, h('span', { text: shown(s.url) })),
        ),
      ),
      s.blurb ? h('p.ws-blurb', { text: s.blurb }) : null,
      h('div.ws-actions', null,
        copy,
        s.repo ? h('a.app-btn', { href: s.repo, target: '_blank', rel: 'noopener', title: s.repo, onclick: e => e.stopPropagation() }, 'Repo ↗') : null,
        h('a.app-btn.ws-open', { href: s.url, target: '_blank', rel: 'noopener' }, 'Open ↗'),
      ),
    );
    return { s, card, dot };
  });

  const bar = h('div.app-bar', null,
    h('h3', { text: 'Sites I\'ve designed' }),
    h('div.app-actions', null,
      h('button.app-btn', { type: 'button', title: 'Check every site again', onclick: () => pingAll() }, 'Recheck'),
    ),
  );
  const grid = h('ul.ws-grid', null, cards.map(c => c.card));
  const empty = h('p.ws-empty', { text: 'No sites listed — add them to the websites entry in CFG.tools (js/config.js).' });
  root.replaceChildren(h('div.app.app-websites', null, bar, h('div.app-statusrow', null, st.el), list.length ? grid : empty));

  async function ping(c) {
    c.dot.dataset.state = 'probing'; c.dot.title = 'checking…';
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), PING_MS);
    try {
      await fetch(c.s.url, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal });
      c.dot.dataset.state = 'up'; c.dot.title = 'host answered';
      return true;
    } catch (e) {
      c.dot.dataset.state = 'down';
      c.dot.title = ctl.signal.aborted ? 'no answer in ' + PING_MS / 1000 + ' s' : 'unreachable (' + e.message + ')';
      return false;
    } finally { clearTimeout(t); }
  }

  async function pingAll() {
    if (!list.length) { st.set('no sites configured', 'warn', 100); return; }
    let done = 0, up = 0;
    st.set('checking ' + list.length + ' site' + (list.length > 1 ? 's' : '') + ' …', 'info', 5);
    await Promise.all(cards.map(async c => {
      const ok = await ping(c);
      if (dead) return;
      done++; if (ok) up++;
      st.set('checked ' + done + ' / ' + list.length + ' — ' + host(c.s.url) + (ok ? ' answered' : ' did not answer'), 'info', 5 + 95 * done / list.length);
    }));
    if (dead) return;
    const down = cards.filter(c => c.dot.dataset.state === 'down').map(c => host(c.s.url));
    if (down.length) st.set(up + ' of ' + list.length + ' answering — no answer from ' + down.join(', '), 'warn', 100);
    else st.set(list.length + ' sites · all answering — click a card to open it in a new tab', 'ok', 100);
  }

  pingAll();

  return () => { dead = true; root.replaceChildren(); };
}
