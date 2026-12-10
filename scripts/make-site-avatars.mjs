#!/usr/bin/env node
// Generates the DiceBear avatars used on the marketing site into docs/avatars (self-hosted, same styles as the app).
// Usage: node scripts/make-site-avatars.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'docs/avatars');
mkdirSync(out, { recursive: true });
const nm = join(root, 'apps/mobile/node_modules/@dicebear');
const { createAvatar } = await import(join(nm, 'core/lib/index.js'));
const style = async (n) => import(join(nm, n, 'lib/index.js'));

const jobs = [
  // [file, style, seed, background hex]
  ['falcon', 'lorelei', 'Quiet Falcon 4821', 'c0aede'],
  ['otter', 'lorelei', 'Brave Otter 1093', 'b6e3f4'],
  ['owl', 'lorelei', 'Calm Owl 2207', 'ffdfbf'],
  ['hero', 'lorelei', 'sunny', 'd1d4f9'],
  ['p-adventurer', 'adventurer', 'mochi', 'ffd5dc'],
  ['p-sketch', 'notionists', 'pixel', 'c7f0d8'],
  ['p-micah', 'micah', 'orbit', 'fff3b0'],
  ['p-smile', 'big-smile', 'ember', 'b6e3f4'],
  ['p-fun', 'fun-emoji', 'luna', 'ffdfbf'],
  ['p-cartoon', 'avataaars', 'koda', 'c0aede'],
  ['p-peeps', 'open-peeps', 'zephyr', 'd1d4f9'],
  ['p-robot', 'bottts', 'maple', 'c7f0d8'],
  ['p-pixel', 'pixel-art', 'nova', 'ffd5dc'],
  ['p-mini', 'miniavs', 'river', 'fff3b0'],
  ['p-doodle', 'croodles', 'tango', 'b6e3f4'],
  ['p-critter', 'thumbs', 'sunny', 'ffdfbf'],
];
for (const [file, st, seed, bg] of jobs) {
  const svg = createAvatar(await style(st), { seed, backgroundColor: [bg] }).toString().replace(/<metadata>[\s\S]*?<\/metadata>/, '');
  writeFileSync(join(out, `${file}.svg`), svg);
}
console.log(`wrote ${jobs.length} avatars to docs/avatars`);
