// Element data loading + derived physics fields (shells, grid position, phase).

const CORES = {
  He: '1s2', Ne: '[He] 2s2 2p6', Ar: '[Ne] 3s2 3p6',
  Kr: '[Ar] 3d10 4s2 4p6', Xe: '[Kr] 4d10 5s2 5p6', Rn: '[Xe] 4f14 5d10 6s2 6p6',
};
export const SHELL_NAMES = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];
const GASES = new Set([1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86]);
const LIQUIDS = new Set([35, 80]);
const PSTART = [1, 3, 11, 19, 37, 55, 87];
const PEND = [2, 10, 18, 36, 54, 86, 118];

export const expand = cfg => cfg.replace(/\[(\w+)\]/g, (_, s) => expand(CORES[s]));

export function shellsOf(cfg) {
  const sh = [0, 0, 0, 0, 0, 0, 0];
  for (const m of expand(cfg).matchAll(/(\d)([spdf])(\d+)/g)) sh[+m[1] - 1] += +m[3];
  while (sh.length && !sh[sh.length - 1]) sh.pop();
  return sh;
}

// Grid placement. Rows: 1 = group labels, 2..8 = periods 1..7, 9 = spacer, 10/11 = f-block.
// Columns: 1 = period labels, group g -> column g+1. La/Ac sit in the f-block rows.
export function place(Z) {
  let p = 0; while (Z > PEND[p]) p++;
  const period = p + 1, idx = Z - PSTART[p];
  let group;
  if (period === 1) group = Z === 1 ? 1 : 18;
  else if (period <= 3) group = idx < 2 ? idx + 1 : idx + 11;
  else if (period <= 5) group = idx + 1;
  else if (idx < 2) group = idx + 1;
  else if (idx <= 16) return { period, group: null, row: period === 6 ? 10 : 11, col: idx + 2 };
  else group = idx - 13;
  return { period, group, row: period + 1, col: group + 1 };
}

export function phaseOf(Z) {
  if (Z >= 100) return 'Unknown';
  if (GASES.has(Z)) return 'Gas';
  if (LIQUIDS.has(Z)) return 'Liquid';
  return 'Solid';
}

export const radioactive = Z => Z === 43 || Z === 61 || Z >= 84;

export async function loadData(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const json = await res.json();
  const elements = json.elements.map(e => ({
    Z: e.Z, sym: e.symbol, name: e.name, mass: e.mass, cat: e.category,
    A: e.A, cfg: e.config, N: e.A - e.Z, shells: shellsOf(e.config), ...place(e.Z),
  }));
  return { meta: json.meta, categories: json.categories, elements };
}

// Integrity checks on the loaded data. Returns a list of problems (empty = clean).
export function validate({ elements, categories }) {
  const bad = [], cells = new Set();
  elements.forEach((e, i) => {
    const s = e.shells.reduce((a, b) => a + b, 0);
    if (e.Z !== i + 1) bad.push(`row ${i + 1}: Z=${e.Z} out of order`);
    if (s !== e.Z) bad.push(`${e.sym}: shells sum ${s} != Z ${e.Z}`);
    if (e.N < 0) bad.push(`${e.sym}: negative neutron count`);
    if (!categories[e.cat]) bad.push(`${e.sym}: unknown category '${e.cat}'`);
    cells.add(e.row + ',' + e.col);
  });
  if (elements.length !== 118) bad.push(`expected 118 elements, got ${elements.length}`);
  if (cells.size !== elements.length) bad.push(`grid collision: ${cells.size}/${elements.length} unique cells`);
  return bad;
}
