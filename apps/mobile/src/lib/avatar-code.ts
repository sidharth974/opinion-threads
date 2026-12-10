/**
 * Avatars are stored in `profiles.avatar_emoji` (max 16 chars) as `db:<style>:<seed>`.
 * Anything else is a legacy emoji and still renders as before.
 */
export const AVATAR_STYLE_CODES = ['lo', 'ln', 'no', 'nn', 'ad', 'mi', 'bs', 'fe', 'av', 'bo', 'op', 'px', 'mn', 'cr', 'th', 'sh'] as const;
export type AvatarStyleCode = (typeof AVATAR_STYLE_CODES)[number];

export const encodeAvatar = (style: AvatarStyleCode, seed: string) => `db:${style}:${seed.slice(0, 10)}`;

export function parseAvatar(v: string | null | undefined): { style: AvatarStyleCode; seed: string } | null {
  if (!v || !v.startsWith('db:')) return null;
  const [, style, ...rest] = v.split(':');
  const seed = rest.join(':');
  if (!seed || !(AVATAR_STYLE_CODES as readonly string[]).includes(style)) return null;
  return { style: style as AvatarStyleCode, seed };
}

export const isLegacyEmoji = (v: string | null | undefined) => !!v && !v.startsWith('db:');

export const randomAvatarSeed = () => Math.random().toString(36).slice(2, 10);

/** Fixed starter seeds shown in the picker for each style. */
export const STARTER_SEEDS = ['sunny', 'mochi', 'pixel', 'orbit', 'ember', 'luna', 'koda', 'zephyr', 'maple', 'nova', 'river', 'tango'] as const;

const PASTELS = ['b6e3f4', 'c0aede', 'd1d4f9', 'ffd5dc', 'ffdfbf', 'c7f0d8', 'fff3b0'] as const;
export function pastelForSeed(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  return PASTELS[h % PASTELS.length];
}
