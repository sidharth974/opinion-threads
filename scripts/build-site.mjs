#!/usr/bin/env node
// Builds docs/*.html from docs/src/*.html: replaces {{icon:name}} with inline Lucide SVG
// (same icon set as the app, read from apps/mobile/node_modules/lucide-react-native) and {{logo}} with the brand mark.
// Usage: node scripts/build-site.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const iconDir = join(root, 'apps/mobile/node_modules/lucide-react-native/dist/esm/icons');
const logoBubbles = ['M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z', 'M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1'];

function icon(name) {
  let src = readFileSync(join(iconDir, `${name}.mjs`), 'utf8');
  const alias = src.match(/export \{ default \} from '\.\/([a-z0-9-]+)\.mjs'/);
  if (alias) src = readFileSync(join(iconDir, `${alias[1]}.mjs`), 'utf8');
  const m = src.match(/node:\s*(\[[\s\S]*?\n  \])(?:,\n  aliases:[^\n]*)?\n\};/);
  if (!m) throw new Error(`cannot parse icon ${name}`);
  const nodes = new Function(`return ${m[1]}`)();
  const body = nodes
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
    .join('');
  return `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
const logo = `<svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#D1FE17"/><g transform="translate(6 6) scale(0.5)" fill="none" stroke="#101010" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${logoBubbles.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`;

for (const f of readdirSync(join(root, 'docs/src')).filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(join(root, 'docs/src', f), 'utf8')
    .replace(/\{\{icon:([a-z0-9-]+)\}\}/g, (_, n) => icon(n))
    .replace(/\{\{logo\}\}/g, logo);
  writeFileSync(join(root, 'docs', f), html);
  console.log('built docs/' + f);
}
