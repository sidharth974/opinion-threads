#!/usr/bin/env node
// Builds docs/*.html from docs/src/*.html: replaces {{icon:name}} with inline Lucide SVG
// (same icon set as the app, read from apps/mobile/node_modules/lucide-react-native) and {{logo}} with the brand mark.
// Usage: node scripts/build-site.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const iconDir = join(root, 'apps/mobile/node_modules/lucide-react-native/dist/esm/icons');
const logoPath = 'M287 216 H738 A72 72 0 0 1 810 288 V606 A72 72 0 0 1 738 678 H345 L215 808 V288 A72 72 0 0 1 287 216 Z M288 289 H585 L413 461 V605 H288 Z M737 289 V605 H421 Z';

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
const logo = `<svg class="logo" viewBox="215 216 595 592" aria-hidden="true"><path fill="#D1FE17" fill-rule="evenodd" d="${logoPath}"/></svg>`;

for (const f of readdirSync(join(root, 'docs/src')).filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(join(root, 'docs/src', f), 'utf8')
    .replace(/\{\{icon:([a-z0-9-]+)\}\}/g, (_, n) => icon(n))
    .replace(/\{\{logo\}\}/g, logo);
  writeFileSync(join(root, 'docs', f), html);
  console.log('built docs/' + f);
}
