// Boot overlay: progress bar + step log. Each step reports when it actually finishes.

const fill = document.getElementById('bootFill');
const logEl = document.getElementById('bootLog');
const overlay = document.getElementById('boot');
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

function line(text, cls) {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  d.textContent = text;
  logEl.appendChild(d);
  while (logEl.children.length > 4) logEl.firstChild.remove();
  return d;
}

// steps: [{ label, run: async () => resultText, fatal?: bool, onFail?: fn }]
export async function runBoot(steps) {
  logEl.textContent = '';
  for (let i = 0; i < steps.length; i++) {
    const { label, run, fatal, onFail } = steps[i];
    const d = line(label + ' …');
    await nextFrame();
    try {
      const r = await run();
      d.textContent = `${label} — ${r}`; d.className = 'ok';
    } catch (err) {
      d.textContent = `${label} — ${err.message}`; d.className = 'warn';
      console.warn('[ptable]', label, err);
      if (onFail) onFail(err);
      if (fatal) { line('BOOT HALTED', 'warn'); return false; }
    }
    fill.style.width = ((i + 1) / steps.length * 100).toFixed(0) + '%';
    await nextFrame();
  }
  line('READY', 'ok');
  setTimeout(() => overlay.classList.add('done'), 350);
  return true;
}
