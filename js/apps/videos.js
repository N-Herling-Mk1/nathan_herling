// ============ APP: VIDEOS ============
// Deck face 06 — a list of videos, played in place.
//
// The list is data/videos.json, in display order:
//   { url, title, channel?, channelUrl?, note?, thumb? }
// Over http(s) it is fetched fresh, so edit -> commit -> push is the whole update
// path, no rebuild. The same file is also compiled into js/site.js at build time:
// that copy is what shows when the page is opened off disk (file://), where the
// browser refuses the fetch, or if the fetch fails.
//
// Nothing is requested from YouTube until this panel is opened (thumbnails), and
// no player loads until play is pressed. The player is the youtube-nocookie embed.
// From file:// YouTube rejects embeds (no referrer), so play opens a new tab there.
//
// mount(root) builds everything inside root and returns destroy().

import { h, statusBar, loadJSON } from './ui.js';
import BUILT from '../../data/videos.json';

const SRC = 'data/videos.json';
const OFF_DISK = location.protocol === 'file:';

/* any YouTube address shape -> the 11-character video id, or null */
export function videoId(url) {
  let u;
  try { u = new URL(url); } catch (e) { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v')
      || (/^\/(?:embed|shorts|live|v)\/([^/?]+)/.exec(u.pathname) || [])[1];
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

const pad = n => String(n + 1).padStart(2, '0');
const web = u => /^https?:\/\//i.test(u || '') ? u : null;

/* Thumbnail with fallbacks: committed `thumb`, then YouTube's 1280 px frame, then
   the 480 px one that always exists. A missing size answers with a 120 px grey
   stand-in rather than an error, hence the width check. */
function thumb(v, big) {
  const box = h('span.vd-thumb', { 'aria-hidden': 'true' });
  const yt = 'https://i.ytimg.com/vi/' + v.id + '/';
  const tries = [v.thumb, big && yt + 'maxresdefault.jpg', yt + 'hqdefault.jpg'].filter(Boolean);
  const next = () => {
    const src = tries.shift();
    if (!src) { box.dataset.state = 'none'; return; }
    const img = h('img', { alt: '', decoding: 'async' });
    img.addEventListener('load', () => {
      if (img.naturalWidth <= 120 && tries.length) { next(); return; }
      box.replaceChildren(img); box.dataset.state = 'ok';
    });
    img.addEventListener('error', next);
    img.src = src;
  };
  next();
  return box;
}

export function mount(root) {
  const st = statusBar();
  const screen = h('div.vd-screen');
  const meta = h('div.vd-meta');
  const list = h('ol.vd-list', { 'aria-label': 'Videos' });
  const wrap = h('div.vd-wrap', { hidden: true }, h('div.vd-main', null, screen, meta), list);
  const empty = h('p.vd-empty', { hidden: true, text: 'No videos listed yet — add one to ' + SRC + '.' });
  root.replaceChildren(h('div.app.app-videos', null, h('div.app-statusrow', null, st.el), wrap, empty));

  let dead = false, videos = [], rows = [], ready = '', readyKind = 'ok';

  function play(v) {
    if (OFF_DISK) { window.open(v.url, '_blank', 'noopener'); return; }
    const frame = h('iframe', {
      src: 'https://www.youtube-nocookie.com/embed/' + v.id + '?autoplay=1&rel=0',
      title: v.title,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',   // YouTube refuses embeds without one
    });
    st.set('loading player …', 'info', 60);
    frame.addEventListener('load', () => { if (!dead && frame.isConnected) st.set('player loaded — ' + v.title, 'ok', 100); });
    screen.replaceChildren(frame);
    frame.focus();
  }

  /* show a video on the screen, stopped: replacing the children unloads whatever
     was playing */
  function select(i) {
    const v = videos[i];
    rows.forEach((r, k) => r.setAttribute('aria-current', k === i ? 'true' : 'false'));
    screen.replaceChildren(
      h('button.vd-play', { type: 'button', onclick: () => play(v),
        'aria-label': 'Play ' + v.title + (OFF_DISK ? ' (opens YouTube in a new tab)' : '') },
        thumb(v, true), h('span.vd-tri', { 'aria-hidden': 'true' })));

    const copy = h('button.app-btn', { type: 'button', title: 'Copy the address' }, 'Copy link');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(v.url); copy.textContent = 'Copied'; }
      catch (e) { copy.textContent = 'Copy failed'; }
      setTimeout(() => { if (!dead) copy.textContent = 'Copy link'; }, 1400);
    });
    const ch = web(v.channelUrl);
    meta.replaceChildren(
      h('div.vd-text', null,
        h('h3', { text: v.title }),
        v.channel ? (ch ? h('a.vd-ch', { href: ch, target: '_blank', rel: 'noopener', text: v.channel })
                        : h('span.vd-ch', { text: v.channel })) : null,
        v.note ? h('p.vd-note', { text: v.note }) : null),
      h('div.app-actions', null, copy,
        h('a.app-btn', { href: v.url, target: '_blank', rel: 'noopener' }, 'YouTube ↗')));
    st.set(ready, readyKind, 100);
  }

  function build(data, note) {
    const raw = data && Array.isArray(data.videos) ? data.videos : [];
    const bad = [];
    videos = raw.map((v, i) => {
      const id = v && videoId(v.url);
      if (!id) { bad.push(i + 1); return null; }
      return { ...v, id, title: v.title || v.url };
    }).filter(Boolean);

    rows = videos.map((v, i) => h('button.vd-row', { type: 'button', onclick: () => select(i) },
      h('span.vd-n', { text: pad(i) }),
      thumb(v, false),
      h('span.vd-rt', null, h('span.vd-t', { text: v.title }), v.channel ? h('span.vd-c', { text: v.channel }) : null)));
    list.replaceChildren(...rows.map(r => h('li', null, r)));

    wrap.hidden = !videos.length; empty.hidden = !!videos.length;
    const extra = [note, bad.length ? 'skipped entry ' + bad.join(', ') + ': not a YouTube address' : ''].filter(Boolean);
    readyKind = extra.length ? 'warn' : 'ok';
    ready = [videos.length + (videos.length === 1 ? ' video' : ' videos')].concat(extra).join(' · ');
    if (videos.length) select(0); else st.set(ready, readyKind, 100);
  }

  (async () => {
    if (OFF_DISK) { build(BUILT, 'opened from disk, so play opens YouTube in a new tab'); return; }
    st.set('reading ' + SRC + ' …', 'info', 20);
    const r = await loadJSON(SRC);
    if (dead) return;
    if (r.data) build(r.data);
    else { console.warn('[nh videos]', r.error || SRC + ' missing'); build(BUILT, 'could not read ' + SRC + ', showing the built-in copy'); }
  })();

  return () => { dead = true; root.replaceChildren(); };
}
