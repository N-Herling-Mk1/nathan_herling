// Data readout under the scan screen: slide-style element tile, A/Z notation with key, stats, details.

import { SHELL_NAMES, phaseOf, radioactive } from './data.js';

const ARROW_DOWN = `<svg viewBox="0 0 28 22" aria-hidden="true"><path d="M2 3 C 14 3, 22 8, 25 19" fill="none" stroke="#ffb547" stroke-width="1.4"/><path d="M21 15 L25.5 20 L27 13.5" fill="none" stroke="#ffb547" stroke-width="1.4"/></svg>`;
const ARROW_UP   = `<svg viewBox="0 0 28 22" aria-hidden="true"><path d="M2 19 C 14 19, 22 14, 25 3" fill="none" stroke="#ff3d1f" stroke-width="1.4"/><path d="M21 7 L25.5 2 L27 8.5" fill="none" stroke="#ff3d1f" stroke-width="1.4"/></svg>`;

const supCfg = cfg => cfg.replace(/([spdf])(\d+)/g, '$1<sup>$2</sup>');

// Elements that exist as diatomic molecules at STP -> molecular formula
const DIATOMIC = { 1: 'H₂', 7: 'N₂', 8: 'O₂', 9: 'F₂', 17: 'Cl₂', 35: 'Br₂', 53: 'I₂' };

// Molar mass block. For an element, molar mass (g/mol) = standard atomic weight.
// Diatomic elements also get the molecular (X2) value, kept at the atomic weight's precision.
function molarBlock(e) {
  const bracketed = e.mass.startsWith('[');
  let extra = '';
  if (bracketed) {
    extra = '<div class="d">no std. weight;<br> ref. isotope A</div>';
  } else if (DIATOMIC[e.Z]) {
    const dp = (e.mass.split('.')[1] || '').length;
    extra = `<div class="d">as ${DIATOMIC[e.Z]}:<br> <span>${(2 * parseFloat(e.mass)).toFixed(dp)}</span> g/mol</div>`;
  }
  return `<div class="mw" title="Molar mass of the element = standard atomic weight, in g/mol">
      <div class="k">MOLAR MASS</div>
      <div class="v">${e.mass}</div>
      <div class="u">g/mol</div>${extra}
    </div>`;
}

function notesFor(e) {
  const notes = [];
  if (radioactive(e.Z)) notes.push(`No stable isotopes — neutron count is for the reference isotope ${e.sym}-${e.A}.`);
  else notes.push(`Neutron count is for the most abundant isotope, ${e.sym}-${e.A}.`);
  if (e.Z >= 104) notes.push('Electron configuration is predicted, not measured.');
  if (e.Z >= 103) notes.push('Reference isotope for superheavy elements differs between sources.');
  return notes;
}

// Stack the molar mass block under the tile when it can't sit beside the notation.
function fitHead(el) {
  const head = el.querySelector('.ro-head'); if (!head) return;
  head.classList.remove('stacked');
  const mw = head.querySelector('.mw'), tile = head.querySelector('.etile');
  if (mw.getBoundingClientRect().top > tile.getBoundingClientRect().top + tile.offsetHeight / 2) head.classList.add('stacked');
}
let observed = null;

export function renderReadout(el, e, cat) {
  const massNote = e.mass.startsWith('[') ? '(mass number of reference isotope)' : '(weighted avg. of isotopes, ≠ A)';
  el.style.setProperty('--c', cat.color);
  el.innerHTML = `
    <div class="ro-head">
      <div class="etile" title="Atomic number (circled) · atomic mass (top right)">
        <span class="ez${e.Z >= 100 ? ' s' : ''}">${e.Z}</span>
        <span class="em">${e.mass}</span>
        <span class="es">${e.sym}</span>
        <span class="en">${e.name}</span>
      </div>
      <div class="nuc">
        <div class="nkey a"><b>MASS NUMBER (A)</b>protons + neutrons<br>${e.Z} + ${e.N} = ${e.A}${ARROW_DOWN}</div>
        <div class="nota"><span class="stack"><span class="A">${e.A}</span><span class="Z">${e.Z}</span></span><span class="nsym">${e.sym}</span></div>
        <div class="nkey z"><b>ATOMIC NUMBER (Z)</b>number of protons<br>= ${e.Z}${ARROW_UP}</div>
        <div class="nname">${e.name}</div>
      </div>
      ${molarBlock(e)}
    </div>
    <div class="ro-cat">${cat.name}</div>
    <div class="stats">
      <div class="stat p"><div class="k">PROTONS</div><div class="v">${e.Z}</div></div>
      <div class="stat n"><div class="k">NEUTRONS (A−Z)</div><div class="v">${e.N}</div></div>
      <div class="stat e"><div class="k">ELECTRONS</div><div class="v">${e.Z}</div></div>
    </div>
    <dl class="kv">
      <dt>ATOMIC MASS</dt><dd>${e.mass} u <span style="color:var(--dim);font-size:11px">${massNote}</span></dd>
      <dt>PERIOD / GROUP</dt><dd>${e.period} / ${e.group ?? '— (f-block)'}</dd>
      <dt>PHASE @ STP</dt><dd>${phaseOf(e.Z)}</dd>
      <dt>CONFIGURATION</dt><dd>${supCfg(e.cfg)}</dd>
    </dl>
    <div class="shells">${e.shells.map((n, i) => `<div class="shell"><div class="k">${SHELL_NAMES[i]}</div><div class="v">${n}</div></div>`).join('')}</div>
    <div class="notes">${notesFor(e).map(n => `<div>${n}</div>`).join('')}</div>`;
  fitHead(el);
  if (observed !== el) { observed = el; new ResizeObserver(() => fitHead(el)).observe(el); }
}
