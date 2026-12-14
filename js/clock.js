// ============ FRAME CLOCK ============
// The splash and the desk were stepped per FRAME: particle ages (++age), spark
// velocity / gravity / drag, deck spin and friction, the orb, the gauges, the
// easing toward targets, and the per-frame odds of spawning a spark or an arc.
// All of it was tuned at one display rate. So the same page ran at half speed
// whenever the browser dropped to 30 fps (Chrome Energy Saver on battery, a
// throttled long-running tab, a hot GPU) and ~2.4x fast on a 144 Hz monitor.
// That is the "lags / runs too fast after it has been up a while" symptom —
// not a cache.
//
// Now every module scales its per-frame steps by clock.k = "how many reference
// frames this frame is worth", so motion is tied to wall time, not frame count.
// main.js calls tick(now) once at the top of every rAF frame.
//
//   x += v              ->  x += v * kStep()
//   ++a.age >= a.life   ->  (a.age += kStep()) >= a.life
//   v *= 0.94           ->  v *= kDecay(0.94)
//   x += (t - x) * 0.12 ->  x += (t - x) * kEase(0.12)
//   rand() < p          ->  rand() < kOdds(p)
//   spawn n per frame   ->  spawn kCount(n)
//
// The reference rate is CFG.clock.refHz — the display rate the animation was
// tuned on. If everything now looks uniformly slower or faster than you are
// used to, that number is the only thing to change.

import { CFG } from './config.js';

const REF_MS = 1000 / ((CFG.clock && CFG.clock.refHz) || 60);
const MAX_K  = 4;     // one frame never counts for more than 4 reference frames
const GAP_MS = 250;   // longer than this = tab was hidden / machine slept: no catch-up jump

let last = 0;
export const clock = { k: 1, dt: REF_MS, fps: 1000 / REF_MS };

export function tick(now) {
  if (!last || now - last > GAP_MS || now < last) {
    clock.k = 1; clock.dt = REF_MS;
  } else {
    clock.dt = now - last;
    clock.k = Math.min(MAX_K, clock.dt / REF_MS);
  }
  last = now;
  clock.fps += (1000 / Math.max(1, clock.dt) - clock.fps) * 0.05;   // smoothed, for the readout
}

export const kStep  = () => clock.k;
export const kDecay = f => Math.pow(f, clock.k);
export const kEase  = r => (r >= 1 ? 1 : 1 - Math.pow(1 - r, clock.k));
export const kOdds  = p => (p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.pow(1 - p, clock.k));
/* integer spawn count with the right expectation: n per reference frame */
export function kCount(n) {
  const x = n * clock.k, w = Math.floor(x);
  return w + (Math.random() < x - w ? 1 : 0);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { last = 0; });
}
