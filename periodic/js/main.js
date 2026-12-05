// Entry point: boot sequence, selection state, URL hash (#Fe) deep links.

import { loadData, validate } from './data.js';
import { buildTable } from './table.js';
import { renderReadout } from './readout.js';
import { Scan } from './scan.js';
import { runBoot } from './boot.js';

const DATA_URL = 'data/elements.json';
const DEFAULT_SYMBOL = 'Fe';

let data = null, table = null, current = null;
const byZ = new Map(), bySym = new Map();
const readoutEl = document.getElementById('readout');

function select(Z) {
  const e = byZ.get(Z);
  if (!e || e === current) return;
  current = e;
  table.setSelected(e);
  renderReadout(readoutEl, e, data.categories[e.cat]);
  Scan.show(e);
  history.replaceState(null, '', '#' + e.sym);
}

const fromHash = () => bySym.get(decodeURIComponent(location.hash.slice(1)).toLowerCase());

const ok = await runBoot([
  { label: 'FETCHING ELEMENT DATA', fatal: true, run: async () => {
      data = await loadData(DATA_URL);
      data.elements.forEach(e => { byZ.set(e.Z, e); bySym.set(e.sym.toLowerCase(), e); });
      return `${data.elements.length} elements`;
  } },
  { label: 'VALIDATING SHELLS / GRID', run: () => {
      const bad = validate(data);
      bad.forEach(b => console.warn('[ptable] data check:', b));
      if (bad.length) throw new Error(`${bad.length} data issue(s), see console`);
      return 'all checks pass';
  } },
  { label: 'BUILDING TABLE', fatal: true, run: () => {
      table = buildTable({
        tableEl: document.getElementById('ptable'),
        legendEl: document.getElementById('legend'),
        data, onSelect: select,
      });
      return `${table.count} tiles`;
  } },
  { label: 'INITIALIZING SCAN ENGINE', onFail: () => Scan.offline(), run: () => { Scan.init(); return 'WebGL online'; } },
]);

if (ok) {
  select((fromHash() || bySym.get(DEFAULT_SYMBOL.toLowerCase())).Z);
  window.addEventListener('hashchange', () => { const e = fromHash(); if (e) select(e.Z); });
}
