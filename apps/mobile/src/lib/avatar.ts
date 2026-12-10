import { createAvatar } from '@dicebear/core';
import * as adventurer from '@dicebear/adventurer';
import * as avataaars from '@dicebear/avataaars';
import * as bigSmile from '@dicebear/big-smile';
import * as bottts from '@dicebear/bottts';
import * as croodles from '@dicebear/croodles';
import * as funEmoji from '@dicebear/fun-emoji';
import * as lorelei from '@dicebear/lorelei';
import * as loreleiNeutral from '@dicebear/lorelei-neutral';
import * as micah from '@dicebear/micah';
import * as miniavs from '@dicebear/miniavs';
import * as notionists from '@dicebear/notionists';
import * as notionistsNeutral from '@dicebear/notionists-neutral';
import * as openPeeps from '@dicebear/open-peeps';
import * as pixelArt from '@dicebear/pixel-art';
import * as shapes from '@dicebear/shapes';
import * as thumbs from '@dicebear/thumbs';

import { Avatar as AnimatedAvatar, Style as AnimatedStyle } from 'dicebear-core11/lite';
import blobs from '@dicebear/styles/blobs.json';
import cats from '@dicebear/styles/cats.json';
import critters from '@dicebear/styles/critters.json';
import dogs from '@dicebear/styles/dogs.json';
import gaze from '@dicebear/styles/gaze.json';
import moods from '@dicebear/styles/moods.json';
import pixelbot from '@dicebear/styles/pixelbot.json';
import sprouts from '@dicebear/styles/sprouts.json';
import thumbsAnimated from '@dicebear/styles/thumbs.json';

import { isAnimatedStyle, pastelForSeed, type AvatarStyleCode } from '@/lib/avatar-code';

// DiceBear 11 (animated styles) is built on structuredClone; Hermes may not ship it, and our data is plain JSON.
if (typeof (globalThis as { structuredClone?: unknown }).structuredClone !== 'function') {
  (globalThis as { structuredClone?: (v: unknown) => unknown }).structuredClone = (v) => JSON.parse(JSON.stringify(v));
}

/** Animated styles (all CC0). They render static everywhere except the few spots that opt in to motion. */
const ANIMATED_STYLES: { code: AvatarStyleCode; label: string; def: object }[] = [
  { code: 'ma', label: 'Critters', def: critters },
  { code: 'mt', label: 'Thumbs', def: thumbsAnimated },
  { code: 'ms', label: 'Sprouts', def: sprouts },
  { code: 'mm', label: 'Moods', def: moods },
  { code: 'mp', label: 'Pixelbot', def: pixelbot },
  { code: 'mg', label: 'Gaze', def: gaze },
  { code: 'mb', label: 'Blobs', def: blobs },
  { code: 'mc', label: 'Cats', def: cats },
  { code: 'md', label: 'Dogs', def: dogs },
];
const animatedStyleObjects = new Map<string, InstanceType<typeof AnimatedStyle>>();
const animatedStyleOf = (code: string) => {
  let st = animatedStyleObjects.get(code);
  if (!st) {
    const def = ANIMATED_STYLES.find((a) => a.code === code)!.def;
    st = new AnimatedStyle(def as never);
    animatedStyleObjects.set(code, st);
  }
  return st;
};

/** DiceBear styles offered to members. CC BY styles are credited in `AVATAR_CREDITS`. */
export const AVATAR_STYLES: { code: AvatarStyleCode; label: string; style: Parameters<typeof createAvatar>[0] }[] = [
  { code: 'lo', label: 'Portrait', style: lorelei as never },
  { code: 'ad', label: 'Adventurer', style: adventurer as never },
  { code: 'no', label: 'Sketch', style: notionists as never },
  { code: 'mi', label: 'Micah', style: micah as never },
  { code: 'bs', label: 'Big smile', style: bigSmile as never },
  { code: 'fe', label: 'Fun emoji', style: funEmoji as never },
  { code: 'av', label: 'Cartoon', style: avataaars as never },
  { code: 'op', label: 'Peeps', style: openPeeps as never },
  { code: 'bo', label: 'Robots', style: bottts as never },
  { code: 'px', label: 'Pixel', style: pixelArt as never },
  { code: 'mn', label: 'Minis', style: miniavs as never },
  { code: 'cr', label: 'Doodle', style: croodles as never },
  { code: 'ln', label: 'Soft', style: loreleiNeutral as never },
  { code: 'nn', label: 'Ink', style: notionistsNeutral as never },
  { code: 'th', label: 'Critter', style: thumbs as never },
  { code: 'sh', label: 'Shapes', style: shapes as never },
];

/** Picker entries for the animated styles. */
export const ANIMATED_AVATAR_STYLES = ANIMATED_STYLES.map((a) => ({ code: a.code, label: a.label }));

export const AVATAR_CREDITS =
  'Avatars by DiceBear. Adventurer by Lisa Wischofsky, Micah by Micah Lanier, Big Smile by Ashley Seo, Fun Emoji by Davis Uche, Minis by Webpixels, Doodle by vijay verma (CC BY 4.0); Cartoon and Robots by Pablo Stanley.';

const cache = new Map<string, string>();

/** SVG markup for an avatar; `bg` is a `#RRGGBB` colour or null for a seeded pastel. */
export function avatarSvg(code: AvatarStyleCode, seed: string, bg?: string | null, animated = false): string {
  const key = `${code}|${seed}|${bg ?? ''}|${animated ? 'a' : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (isAnimatedStyle(code)) {
    const hex = (bg ? bg.replace('#', '') : pastelForSeed(seed)).toLowerCase();
    const out = new AnimatedAvatar(animatedStyleOf(code), { seed, backgroundColor: [hex], animation: animated } as never).toString().replace(/<metadata>[\s\S]*?<\/metadata>/, '');
    if (cache.size > 300) cache.clear();
    cache.set(key, out);
    return out;
  }
  const def = AVATAR_STYLES.find((s) => s.code === code) ?? AVATAR_STYLES[0];
  const bgHex = (bg ? bg.replace('#', '') : pastelForSeed(seed)).toLowerCase();
  const svg = createAvatar(def.style, { seed, backgroundColor: [bgHex] }).toString().replace(/<metadata>[\s\S]*?<\/metadata>/, '');
  if (cache.size > 300) cache.clear();
  cache.set(key, svg);
  return svg;
}
