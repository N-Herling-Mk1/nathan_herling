# Drop — Periodic table (T5)

Added the periodic table mini-site at `periodic/` and a fifth tool tile that opens
it in its own browser tab.

Changed
- `js/config.js` — `CFG.tools` gains `periodic` (`newTab: true`, `url: periodic/index.html`).
- `js/deck.js` — `newTab` tiles open their url with `window.open(..., '_blank', 'noopener')`
  instead of docking + mounting; new `atom` glyph and the small ↗ mark.
- `css/apps.css` — ↗ mark style; at ≤1600px the top-row cards trim padding and title
  letter-spacing so nine tiles fit (1366px: same clipping as before the fifth tile).
- `js/site.js` — rebuilt (esbuild, same command as `tools/build.sh`). Rebuilding the
  previous sources reproduced the committed bundle byte-for-byte first, so the diff is
  only this change. The rest of build.sh (CV pages, VO envelopes, fonts) was not re-run;
  nothing it reads changed.
- `docs/apps.md`, `docs/tools.csv`, `README.md` — T5 documented.

Added
- `periodic/` — index.html, css/, js/ (ES modules), data/elements.json,
  assets/icons/ (He mark), vendor/three/ (three.js r128 + MIT licence), README.md.
  Uses `../css/fonts.css`, so it makes no external requests.

Known
- `periodic/` needs HTTP (modules + JSON fetch). Off `file://` its boot screen says so.
