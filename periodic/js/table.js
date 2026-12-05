// Main periodic-table grid, category legend, and arrow-key navigation.

export function buildTable({ tableEl, legendEl, data, onSelect }) {
  const { elements, categories } = data;
  const tiles = new Map(), posMap = new Map();
  const frag = document.createDocumentFragment();
  const add = (el, r, c) => { el.style.gridRow = r; el.style.gridColumn = c; frag.appendChild(el); };
  const div = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; return d; };

  for (let g = 1; g <= 18; g++) add(div('lbl g', g), 1, g + 1);
  for (let p = 1; p <= 7; p++) add(div('lbl', p), p + 1, 1);
  add(div('spacer', ''), 9, 1);
  add(div('ph', '57–71'), 7, 4);
  add(div('ph', '89–103'), 8, 4);
  [['La–Lu', 10], ['Ac–Lr', 11]].forEach(([t, r]) => {
    const d = div('lbl', t);
    d.style.justifyContent = 'flex-end'; d.style.paddingRight = '6px';
    add(d, r, '1 / span 3');
  });

  elements.forEach(e => {
    const b = document.createElement('button');
    b.className = 'el'; b.type = 'button';
    b.style.setProperty('--c', categories[e.cat].color);
    b.dataset.z = e.Z; b.dataset.cat = e.cat;
    b.setAttribute('aria-label', `${e.name}, atomic number ${e.Z}`);
    b.innerHTML = `<span class="z">${e.Z}</span><span class="sym">${e.sym}</span><span class="nm">${e.name}</span><span class="ms">${e.mass}</span>`;
    add(b, e.row, e.col);
    tiles.set(e.Z, b);
    posMap.set(e.row + ',' + e.col, e.Z);
  });
  tableEl.appendChild(frag);

  tableEl.addEventListener('click', ev => {
    const b = ev.target.closest('.el'); if (b) onSelect(+b.dataset.z);
  });

  // legend: hover/focus a category to dim everything else
  Object.entries(categories).forEach(([k, v]) => {
    const c = document.createElement('button');
    c.className = 'chip'; c.type = 'button';
    c.style.setProperty('--c', v.color);
    c.innerHTML = `<i></i>${v.name}`;
    const on = () => { tableEl.classList.add('dimmed'); tiles.forEach(t => t.classList.toggle('hl', t.dataset.cat === k)); };
    const off = () => tableEl.classList.remove('dimmed');
    c.addEventListener('mouseenter', on); c.addEventListener('mouseleave', off);
    c.addEventListener('focus', on); c.addEventListener('blur', off);
    legendEl.appendChild(c);
  });

  let selected = null;
  function setSelected(e) {
    if (selected) tiles.get(selected.Z).classList.remove('sel');
    selected = e;
    tiles.get(e.Z).classList.add('sel');
  }

  // spatial arrow-key navigation (skips empty cells, stops at edges)
  document.addEventListener('keydown', ev => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[ev.key];
    if (!d || !selected || /input|textarea|select/i.test(ev.target.tagName)) return;
    let r = selected.row, c = selected.col;
    for (let i = 0; i < 20; i++) {
      r += d[0]; c += d[1];
      if (r < 2 || r > 11 || c < 2 || c > 19) return;
      const z = posMap.get(r + ',' + c);
      if (z) { ev.preventDefault(); onSelect(z); tiles.get(z).focus({ preventScroll: true }); return; }
    }
  });

  return { setSelected, count: tiles.size };
}
