// ============ TOOL: CALENDAR ============
// Embeds the deadline calendar, which lives in its own repo
// (github.com/N-Herling-Mk1/_calendar_) and is served by GitHub Pages. This
// site only frames it, so updating the calendar is a push to THAT repo — no
// rebuild here. URLs are in CFG.tools (entry id 'calendar').
// Replaces the old data/schedule.json month grid (removed Nov 2026).
//
// The status line probes the calendar's data.json (GitHub Pages sends
// Access-Control-Allow-Origin: *), so a missing Pages deploy shows up as a
// clear error instead of a blank frame. The probe is informational only: the
// frame loads either way.
//
// mount(root) builds everything inside root and returns destroy().

import { h, statusBar } from './ui.js';
import { CFG } from '../config.js';

const TIMEOUT_MS = 12000;

function conf() {
  const t = (CFG.tools || []).find(x => x.id === 'calendar') || {};
  const url = t.url || 'https://n-herling-mk1.github.io/_calendar_/';
  return {
    url: url.endsWith('/') ? url : url + '/',
    repo: t.repo || 'https://github.com/N-Herling-Mk1/_calendar_',
  };
}

const pad = n => String(n).padStart(2, '0');
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

export function mount(root) {
  const { url, repo } = conf();
  const st = statusBar();
  let timer = null, dead = false;

  const frame = h('iframe.dl-frame', {
    title: 'End-of-term deadline calendar',
    src: 'about:blank',
    loading: 'eager',
    referrerpolicy: 'no-referrer',
  });

  const reload = () => {
    st.set('loading ' + url.replace(/^https?:\/\//, '') + ' …', 'info', 15);
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!dead) st.set('still loading after ' + TIMEOUT_MS / 1000 + ' s — is GitHub Pages enabled on the _calendar_ repo?', 'warn', 60);
    }, TIMEOUT_MS);
    frame.src = url + '?v=' + Date.now();          // bust the Pages CDN cache on reload
    probe();
  };

  frame.addEventListener('load', () => {
    if (dead || frame.src === 'about:blank') return;
    clearTimeout(timer);
    if (!st.el.dataset.kind || st.el.dataset.kind === 'info') st.set('calendar loaded', 'ok', 100);
  });

  async function probe() {
    let res;
    try { res = await fetch(url + 'data.json', { cache: 'no-store' }); }
    catch (e) { if (!dead) st.set('could not reach ' + url + ' (' + e.message + ') — frame may still load', 'warn', 40); return; }
    if (dead) return;
    if (res.status === 404) { st.set('404 at ' + url + ' — enable GitHub Pages on the _calendar_ repo (Settings → Pages → main / root)', 'err'); return; }
    if (!res.ok) { st.set(url + 'data.json: HTTP ' + res.status, 'warn', 40); return; }
    try {
      const d = await res.json();
      const items = Array.isArray(d.items) ? d.items : [];
      const open = items.filter(i => !i.done);
      const t = todayKey();
      const week = open.filter(i => i.date && i.date >= t && i.date <= addDaysKey(t, 7)).length;
      const next = open.filter(i => i.date && i.date >= t).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))[0];
      st.set(items.length + ' items · ' + open.length + ' open · ' + week + ' due in 7 days'
        + (next ? ' · next: ' + next.date.slice(5) + ' ' + (next.course || '') + ' ' + (next.title || '') : '')
        + ' — check-offs made in here stay in this browser; commit data.json to change it for real', 'ok', 100);
    } catch (e) { st.set('data.json is not valid JSON: ' + e.message, 'warn', 40); }
  }

  function addDaysKey(k, n) {
    const [y, m, d] = k.split('-').map(Number);
    const x = new Date(y, m - 1, d + n);
    return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  }

  const bar = h('div.app-bar', null,
    h('h3', { text: 'Fall 2026 — deadlines' }),
    h('div.app-actions', null,
      h('button.app-btn', { type: 'button', title: 'Reload the embedded calendar', onclick: reload }, 'Reload'),
      h('a.app-btn', { href: repo, target: '_blank', rel: 'noopener', title: repo }, 'Repo ↗'),
      h('a.app-btn.dl-open', { href: url, target: '_blank', rel: 'noopener', title: 'Open the calendar full-page in a new tab' }, 'Open in new tab ↗'),
    ),
  );

  const app = h('div.app.app-calframe', null, bar, h('div.app-statusrow', null, st.el), frame);
  root.replaceChildren(app);
  reload();

  return () => {
    dead = true;
    clearTimeout(timer);
    frame.src = 'about:blank';                       // stop the framed page's timers
    root.replaceChildren();
  };
}
