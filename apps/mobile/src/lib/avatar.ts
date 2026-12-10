import { createAvatar } from '@dicebear/core';
import * as lorelei from '@dicebear/lorelei';
import * as notionists from '@dicebear/notionists';
import * as shapes from '@dicebear/shapes';
import * as thumbs from '@dicebear/thumbs';

import { pastelForSeed, type AvatarStyleCode } from '@/lib/avatar-code';

/** DiceBear styles offered to members (all CC0 / public domain, so no attribution is required). */
export const AVATAR_STYLES: { code: AvatarStyleCode; label: string; style: Parameters<typeof createAvatar>[0] }[] = [
  { code: 'lo', label: 'Portrait', style: lorelei as never },
  { code: 'no', label: 'Sketch', style: notionists as never },
  { code: 'th', label: 'Critter', style: thumbs as never },
  { code: 'sh', label: 'Shapes', style: shapes as never },
];

const cache = new Map<string, string>();

/** SVG markup for an avatar; `bg` is a `#RRGGBB` colour or null for a seeded pastel. */
export function avatarSvg(code: AvatarStyleCode, seed: string, bg?: string | null): string {
  const key = `${code}|${seed}|${bg ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const def = AVATAR_STYLES.find((s) => s.code === code) ?? AVATAR_STYLES[0];
  const bgHex = (bg ? bg.replace('#', '') : pastelForSeed(seed)).toLowerCase();
  const svg = createAvatar(def.style, { seed, backgroundColor: [bgHex] }).toString();
  if (cache.size > 300) cache.clear();
  cache.set(key, svg);
  return svg;
}
