/** Google Noto animated emoji (served by Google's CDN) with the plain Unicode emoji as fallback. */
export function emojiCodepoints(emoji: string): string {
  return Array.from(emoji)
    .map((c) => c.codePointAt(0)!.toString(16))
    .join('_');
}

export const notoAnimatedUrl = (emoji: string) =>
  `https://fonts.gstatic.com/s/e/notoemoji/latest/${emojiCodepoints(emoji)}/512.webp`;

/** Avatars members can pick from (every member also gets a deterministic one from their handle). */
export const AVATAR_EMOJIS = [
  '😎', '🤓', '🥳', '😺', '🦊', '🐼', '🦄', '🐙', '🐸', '🦁', '🐯', '🐵',
  '🚀', '🌈', '👾', '🤖', '👻', '🔥', '⚡', '🍕', '🎧', '🎮', '🌵', '🍉',
] as const;

export const AVATAR_COLORS = ['#D1FE17', '#7C8CFF', '#FF9F6B', '#5CE1E6', '#FF7AC6', '#B58CFF', '#3DDC97', '#FFD166'] as const;

export function emojiForSeed(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0;
  return AVATAR_EMOJIS[h % AVATAR_EMOJIS.length];
}

/** Comment reactions. Likes are upvotes; "dislike" is the thumbs-down. Keys match the DB check constraint. */
export const REACTIONS = [
  { id: 'love', emoji: '❤️', label: 'Love' },
  { id: 'laugh', emoji: '😂', label: 'Haha' },
  { id: 'wow', emoji: '😮', label: 'Wow' },
  { id: 'sad', emoji: '😢', label: 'Sad' },
  { id: 'fire', emoji: '🔥', label: 'Fire' },
  { id: 'party', emoji: '🎉', label: 'Celebrate' },
  { id: 'idea', emoji: '💡', label: 'Insightful' },
  { id: 'think', emoji: '🤔', label: 'Thinking' },
  { id: 'mind', emoji: '🧠', label: 'Changed my mind' },
  { id: 'clap', emoji: '👏', label: 'Applause' },
  { id: 'dislike', emoji: '👎', label: 'Dislike' },
] as const;
export type ReactionId = (typeof REACTIONS)[number]['id'];
export const reactionEmoji = (id: string) => REACTIONS.find((r) => r.id === id)?.emoji ?? '👍';
