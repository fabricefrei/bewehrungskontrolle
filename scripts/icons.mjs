// Erzeugt src/styles/icons.css mit genau den Phosphor-Icons, die im Code vorkommen (ph-…).
// Statt der ganzen Icon-Schrift (mehrere MB) nur einige kB CSS mit SVG-Masken.
// Aufruf: npm run icons (läuft auch vor jedem Build). Mit --check: Fehler, wenn die Datei veraltet ist.

import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');
const SVG = join(ROOT, 'node_modules/@phosphor-icons/core/assets/regular');
const OUT = join(SRC, 'styles/icons.css');

const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|css)$/.test(f) && p !== OUT) files.push(p);
  }
};
walk(SRC);

const names = new Set();
for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/\bph-([a-z0-9-]+)/g)) if (existsSync(join(SVG, m[1] + '.svg'))) names.add(m[1]);

const enc = (svg) => "url(\"data:image/svg+xml," + svg.replace(/"/g, "'").replace(/[<>#%{}]/g, (c) => encodeURIComponent(c)) + '")';
let css = `/* Generiert von scripts/icons.mjs – nicht von Hand ändern. Phosphor Icons (MIT), Stil «regular». */
.ph {
  display: inline-block;
  flex: none;
  width: 1em;
  height: 1em;
  line-height: 1;
  vertical-align: -0.125em;
  background-color: currentColor;
  -webkit-mask: var(--ph) center / contain no-repeat;
  mask: var(--ph) center / contain no-repeat;
}
`;
for (const n of [...names].sort()) css += `.ph-${n} {\n  --ph: ${enc(readFileSync(join(SVG, n + '.svg'), 'utf8').trim())};\n}\n`;

if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== css) {
    console.error('src/styles/icons.css ist veraltet – npm run icons ausführen');
    process.exit(1);
  }
} else {
  writeFileSync(OUT, css);
  console.log(`icons.css: ${names.size} Icons, ${(css.length / 1024).toFixed(1)} kB`);
}
