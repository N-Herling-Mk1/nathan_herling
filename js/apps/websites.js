// ============ APP: WEBSITES ============
// Deck face 05 — links to websites I've designed. One card per site, led by the
// site's own social card (og:image); a card opens the site in a new tab.
//
// The list is `sites` on the Websites entry in CFG.panels (js/config.js),
// compiled into js/site.js, so it also works off disk (file://).
//   { id, name, url, og?, tag?, blurb?, repo?, icon? }
//
// Social card, in order:
//   1. `og` — a local copy in assets/sites/, written by tools/fetch_og.py
//   2. og:image / twitter:image read off the live page (only possible when the
//      site sends CORS headers — GitHub Pages does)
//   3. no banner; the monogram / favicon head carries the card
//
// Status: each site is probed with a CORS fetch first (real HTTP status, and the
// page text for step 2), then a no-cors fetch (proves the host answered, nothing
// more). Only if both fail is the site marked down.
//
// mount(root) builds everything inside root and returns destroy().

import { h, statusBar } from './ui.js';
import { CFG } from '../config.js';

const PING_MS = 8000;

const host = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch (e) { return u; } };
const shown = u => u.replace(/^https?:\/\//, '').replace(/#.*$/, '').replace(/\/$/, '');

function sites() {
  const p = (CFG.panels || []).find(x => x.app === 'websites')
         || (CFG.tools || []).find(x => x.id === 'websites') || {};
  return (p.sites || []).filter(s => s && s.url);
}

function icon(s) {
  const mono = h('span.ph', { text: (s.name || host(s.url)).trim().charAt(0).toUpperCase() });
  const box = h('span.ws-icon', null, mono);
  let src;
  try { src = s.icon || (new URL(s.url).origin + '/favicon.ico'); } catch (e) { return box; }
  const img = h('img', { alt: '', src, referrerpolicy: 'no-referrer' });
  img.addEventListener('load', () => { if (img.naturalWidth > 1) box.replaceChildren(img); });
  return box;
}

/* og:image (or twitter:image) out of a page's html, resolved against the page */
function ogFrom(html, base) {
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const m = doc.querySelector('meta[property="og:image"], meta[name="og:image"], '
                              + 'meta[name="twitter:image"], meta[property="twitter:image"]');
    const v = m && m.getAttribute('content');
    return v ? new URL(v.trim(), base).href : null;
  } catch (e) { return null; }
}

export function mount(root) {
  const list = sites();
  const st = statusBar();
  let dead = false;

  const cards = list.map((s, i) => {
    const dot = h('span.ws-dot', { title: 'not checked yet' });
    const shot = h('img', { alt: s.name + ' social card', referrerpolicy: 'no-referrer', loading: 'lazy' });
    const banner = h('div.ws-banner', { 'data-state': 'none', 'data-mono': (s.name || '').slice(0, 1).toUpperCase() }, shot);
    const c = { s, dot, banner, shot, tried: new Set() };

    // try sources in order; a failed one is never retried
    c.show = src => {
      if (!src || c.tried.has(src) || banner.dataset.state === 'ok') return;
      c.tried.add(src);
      banner.dataset.state = 'loading';
      shot.src = src;
    };
    shot.addEventListener('load', () => { if (shot.naturalWidth > 1) banner.dataset.state = 'ok'; });
    shot.addEventListener('error', () => {
      banner.dataset.state = 'none';
      if (c.liveOg) c.show(c.liveOg);          // local copy missing -> live og:image
    });

    const copy = h('button.app-btn', { type: 'button', title: 'Copy the address' }, 'Copy link');
    copy.addEventListener('click', async ev => {
      ev.stopPropagation();
      try { await navigator.clipboard.writeText(s.url); copy.textContent = 'Copied'; }
      catch (e) { copy.textContent = 'Copy failed'; }
      setTimeout(() => { if (!dead) copy.textContent = 'Copy link'; }, 1400);
    });
    c.card = h('li.ws-card', { '--i': i },
      h('a.ws-hit', { href: s.url, target: '_blank', rel: 'noopener', 'aria-label': 'Open ' + s.name + ' in a new tab' }),
      banner,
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
        s.repo ? h('a.app-btn', { href: s.repo, target: '_blank', rel: 'noopener', title: s.repo }, 'Repo ↗') : null,
        h('a.app-btn.ws-open', { href: s.url, target: '_blank', rel: 'noopener' }, 'Open ↗'),
      ),
    );
    if (s.og) c.show(s.og);
    return c;
  });

  const bar = h('div.app-bar', null,
    h('h3', { text: 'Sites I\'ve designed' }),
    h('div.app-actions', null,
      h('button.app-btn', { type: 'button', title: 'Check every site again', onclick: () => pingAll() }, 'Recheck'),
    ),
  );
  const grid = h('ul.ws-grid', null, cards.map(c => c.card));
  const empty = h('p.ws-empty', { text: 'No sites listed — add them to the Websites entry in CFG.panels (js/config.js).' });
  root.replaceChildren(h('div.app.app-websites', null, bar, h('div.app-statusrow', null, st.el), list.length ? grid : empty));

  async function timed(url, mode) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), PING_MS);
    try { return await fetch(url, { mode, cache: 'no-store', signal: ctl.signal }); }
    finally { clearTimeout(t); }
  }

  /* -> { up, note } ; also hands any og:image it finds to the card */
  async function probe(c) {
    c.dot.dataset.state = 'probing'; c.dot.title = 'checking…';
    try {
      const res = await timed(c.s.url, 'cors');
      if (res.ok) {
        const og = ogFrom(await res.text(), res.url || c.s.url);
        if (og) { c.liveOg = og; if (c.banner.dataset.state !== 'ok' && c.banner.dataset.state !== 'loading') c.show(og); }
        return { up: true, note: 'HTTP ' + res.status };
      }
      return { up: false, note: 'HTTP ' + res.status };
    } catch (e) { /* no CORS headers, or unreachable: fall through */ }
    try {
      await timed(c.s.url, 'no-cors');
      return { up: true, note: 'host answered' };
    } catch (e) {
      return { up: false, note: e.name === 'AbortError' ? 'no answer in ' + PING_MS / 1000 + ' s' : 'unreachable' };
    }
  }

  async function pingAll() {
    if (!list.length) { st.set('no sites configured', 'warn', 100); return; }
    let done = 0;
    st.set('checking ' + list.length + ' site' + (list.length > 1 ? 's' : '') + ' …', 'info', 5);
    const results = await Promise.all(cards.map(async c => {
      const r = await probe(c);
      if (dead) return r;
      c.dot.dataset.state = r.up ? 'up' : 'down'; c.dot.title = r.note;
      done++;
      st.set('checked ' + done + ' / ' + list.length + ' — ' + host(c.s.url) + ': ' + r.note, 'info', 5 + 95 * done / list.length);
      return r;
    }));
    if (dead) return;
    const down = cards.map((c, i) => results[i].up ? null : c.s.name + ' (' + results[i].note + ')').filter(Boolean);
    if (down.length) st.set((list.length - down.length) + ' of ' + list.length + ' answering — ' + down.join(', '), 'warn', 100);
    else st.set(list.length + ' sites · all answering — click a card to open it in a new tab', 'ok', 100);
  }

  pingAll();

  return () => { dead = true; root.replaceChildren(); };
}
