// ============ SPLASH — URL PLATE ============
// The website name, rendered to a canvas so it can be sheared per scanline.
//
// The CSS version of this used two clip-path bands stepping sideways. At the
// size the name is drawn, a clip band is dozens of pixels tall, so the tear
// moved in big rectangular chunks — the "clumsy pixelation". Real horizontal
// shear displaces EVERY scanline by its own amount, which needs pixel access.
//
// So: draw the text once into an offscreen at device resolution, then blit it
// back one row-band at a time with a per-band horizontal offset. Bands are
// 1-2 device pixels, so the displacement reads as a continuous distortion of
// the glyph edges rather than as blocks moving.

import { CFG } from './config.js';
import { kStep, kDecay } from './clock.js';

let host = null, cv = null, ctx = null, off = null, octx = null;
let W = 0, H = 0, DPR = 1, ready = false, t0 = 0;

const TEXT = () => CFG.domain;
/* Explicit, not read off the element: the h1 is painted transparent so the
   canvas is the only visible layer, which makes its computed colour useless. */
const INK = '#ff4a3d';

/* Value noise: smooth between integer stops, so a band's offset is related to
   its neighbours'. White noise per row would just look like static; this is
   what makes it read as a signal wobbling rather than sand. */
function hash(n) {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}
function vnoise(x) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
}

export function init(el) {
  host = el;
  if (!host) return;
  cv = document.createElement('canvas');
  cv.className = 'name-plate';
  cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  ctx = cv.getContext('2d');
  off = document.createElement('canvas');
  octx = off.getContext('2d');
  t0 = performance.now();
  measure();
}

/* Redraw the source plate. Called on resize and once fonts settle — a canvas
   drawn before the webfont loads bakes in the fallback face. */
export function measure() {
  if (!host || !cv) return;
  const r = host.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) { ready = false; return; }
  DPR = Math.min(window.devicePixelRatio || 1, 2);

  // room either side for the shear to throw into without clipping
  const padX = Math.round(r.height * 0.5);
  W = Math.round(r.width) + padX * 2;
  H = Math.round(r.height * 1.5);

  cv.width = W * DPR; cv.height = H * DPR;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  cv.style.left = -padX + 'px';
  cv.style.top = Math.round((r.height - H) / 2) + 'px';
  off.width = cv.width; off.height = cv.height;

  const cs = getComputedStyle(host);
  font = { f: cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily, ls: cs.letterSpacing };
  fontPx = parseFloat(cs.fontSize) || 60;
  heats.length = 0;
  paintSource();
  buildMask();
  ready = true;
}

let font = { f: '', ls: '' }, fontPx = 60;

/* The source plate the shear samples from: the name in flat ink, plus any heat
   painted ONTO the glyphs (source-atop, so nothing lands off the letters). */
function paintSource() {
  const g = octx;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, W, H);
  g.font = font.f;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = font.ls;               // ignored where unsupported

  /* Crisp. The previous version drew the text twice through shadowBlur at 22%
     and 55% of the plate height — that was not a glow, it was the blur, baked
     into the source before a single row had moved. Shearing a blurred plate
     just smears it further. One flat pass, no shadow. */
  g.shadowBlur = 0;
  g.fillStyle = INK;
  g.fillText(TEXT(), W / 2, H / 2);

  if (heats.length) {
    const HT = heatCfg();
    g.globalCompositeOperation = 'source-atop';
    for (const q of heats) {
      const h = Math.min(1, q.h);
      const r = fontPx * HT.radius * (1 + (HT.spread - 1) * Math.min(1, q.age / 90));
      const core = q.h > 1 ? '255,248,226' : '255,212,118';     // past 1: white-hot
      g.save();
      g.translate(q.x, q.y);
      g.scale(1, 1.7);                     // heat climbs: the spot is tall, rooted at the contact
      const cy = -r * 0.2;
      const grd = g.createRadialGradient(0, cy, 0, 0, cy, r);
      grd.addColorStop(0,    `rgba(${core},${Math.min(1, h * 1.05).toFixed(3)})`);
      grd.addColorStop(0.35, `rgba(255,168,58,${(h * 0.85).toFixed(3)})`);
      grd.addColorStop(0.7,  `rgba(255,112,36,${(h * 0.45).toFixed(3)})`);
      grd.addColorStop(1,    'rgba(255,90,40,0)');
      g.fillStyle = grd;
      g.beginPath(); g.arc(0, cy, r, 0, 6.2832); g.fill();
      g.restore();
    }
    g.globalCompositeOperation = 'source-over';
  }
}

/* ---- glyph queries + heat, for the splash seekers ----
   mask: plate alpha at CSS-px resolution (from the flat-ink pass); under: the
   lowest ink pixel of every few columns — the undersides the leaders climb to. */
let mask = null, under = [];
const heats = [];
const heatCfg = () => (CFG.splash.seek && CFG.splash.seek.heat) || { amount: 0.6, max: 1.5, decay: 0.988, radius: 0.5, spread: 1.6 };

function buildMask() {
  mask = new Uint8Array(W * H); under = [];
  let img;
  try { img = octx.getImageData(0, 0, off.width, off.height).data; } catch (e) { mask = null; return; }
  for (let y = 0; y < H; y++) {
    const dy = Math.min(off.height - 1, Math.round(y * DPR));
    for (let x = 0; x < W; x++) {
      const dx = Math.min(off.width - 1, Math.round(x * DPR));
      mask[y * W + x] = img[(dy * off.width + dx) * 4 + 3];
    }
  }
  for (let x = 0; x < W; x += 3) {
    for (let y = H - 1; y >= 0; y--) if (mask[y * W + x] > 140) { under.push([x, y]); break; }
  }
}

function origin() {
  const r = cv.getBoundingClientRect();
  return { x: r.left, y: r.top, s: r.width / W || 1 };
}

/* a random glyph underside, in viewport px — where a leader aims */
export function target() {
  if (!ready || !under.length) return null;
  const o = origin(), p = under[(Math.random() * under.length) | 0];
  return { x: o.x + p[0] * o.s, y: o.y + p[1] * o.s };
}

/* is there ink under this viewport point? */
export function inkAt(vx, vy) {
  if (!ready || !mask) return false;
  const o = origin();
  const x = Math.round((vx - o.x) / o.s), y = Math.round((vy - o.y) / o.s);
  if (x < 0 || y < 0 || x >= W || y >= H) return false;
  return mask[y * W + x] > 110;
}

/* a strike: heat the glyph from this viewport point up. Nearby spots stack. */
export function heatAt(vx, vy, amt) {
  if (!ready) return;
  const HT = heatCfg(), o = origin();
  const x = (vx - o.x) / o.s, y = (vy - o.y) / o.s;
  const a = amt == null ? HT.amount : amt;
  const near = heats.find(q => Math.hypot(q.x - x, q.y - y) < fontPx * 0.22);
  if (near) { near.h = Math.min(HT.max, near.h + a); near.age *= 0.5; }
  else heats.push({ x, y, h: Math.min(HT.max, a), age: 0 });
}

/* back to flat ink (splash reset) */
export function cool() {
  if (!heats.length) return;
  heats.length = 0;
  if (ready) paintSource();
}

function stepHeat() {
  if (!heats.length) return;
  const d = kDecay(heatCfg().decay), k = kStep();
  for (let i = heats.length - 1; i >= 0; i--) {
    const q = heats[i];
    q.h *= d; q.age += k;
    if (q.h < 0.02) heats.splice(i, 1);
  }
  paintSource();      // also runs once after the last spot dies, restoring flat ink
}

/* Aperiodic gate. Bursts arrive at irregular intervals and last a short,
   irregular time — a periodic wobble stops reading as a fault within about two
   cycles, which is what the travelling sine wave did. Between bursts the plate
   is completely still and completely sharp. */
let burstUntil = 0, nextBurst = 0, burstAmp = 0, burstSeed = 0;

function gate(t) {
  if (t > burstUntil) {
    if (t > nextBurst) {
      burstUntil = t + 0.06 + Math.random() * 0.22;   // 60-280ms of activity
      nextBurst  = burstUntil + 0.14 + Math.random() * 1.5;
      burstAmp   = 0.55 + Math.random() * 0.85;
      burstSeed  = Math.random() * 1000;
    }
    return 0;
  }
  return burstAmp;
}

export function frame(now) {
  if (!ready) return;
  stepHeat();
  const t = (now - t0) / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);

  const band = Math.max(1, Math.round(DPR));
  const rows = Math.ceil(cv.height / band);
  const px = DPR;
  const amp = gate(t);

  // during a burst, a slab of rows is affected rather than the whole plate
  const slabTop = amp > 0 ? (vnoise(burstSeed) * 0.5 + 0.5) * cv.height : 0;
  const slabH   = amp > 0 ? cv.height * (0.16 + 0.62 * Math.abs(vnoise(burstSeed + 7))) : 0;

  for (let i = 0; i < rows; i++) {
    const y = i * band;
    let dx = 0;

    if (amp > 0 && y >= slabTop && y < slabTop + slabH) {
      // static: adjacent rows uncorrelated, so it reads as noise on the line
      // rather than as the plate leaning
      dx = hash(y * 0.37 + burstSeed + Math.floor(t * 110)) * amp * 5.4 * px;
      // one or two rows per burst throw much further
      if (hash(y + burstSeed * 3) > 0.90) dx += hash(y - burstSeed) * amp * 22 * px;
    }

    // very sparse idle twitch, so the plate is never quite dead
    if (dx === 0 && hash(y * 0.91 + Math.floor(t * 10)) > 0.995) dx = px * 2 * (hash(y + t) > 0 ? 1 : -1);

    if (dx === 0) ctx.drawImage(off, 0, y, cv.width, band, 0, y, cv.width, band);
    else          ctx.drawImage(off, 0, y, cv.width, band, dx, y, cv.width, band);
  }

  /* Cathode comb, CUT OUT of the glyphs rather than painted over them.
     `multiply` against a transparent backdrop still lays down ink, so the comb
     was drawing black lines across the whole canvas rectangle — a faintly
     darker box sitting on the page background, which is why the element read as
     slightly off-colour. `destination-out` removes alpha instead of adding
     colour: the lines appear only where there is ink to cut, and everywhere
     else the canvas stays perfectly transparent. */
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0,0,0,.62)';
  const step = Math.max(2, Math.round(3 * DPR));
  for (let y = 0; y < cv.height; y += step) ctx.fillRect(0, y, cv.width, 1);
  ctx.globalCompositeOperation = 'source-over';
}
