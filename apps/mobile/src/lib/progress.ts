import type { MyStats } from '@/types/db';

/** Experience: every action counts a little, being persuasive counts a lot. */
export function xpOf(s: MyStats): number {
  return s.votes * 2 + s.comments * 5 + s.likes_received * 2 + s.popular_comments * 10 + s.minds_changed * 15 + s.predictions_correct * 5 + s.streak * 3;
}

const LEVELS = [
  { name: 'Newcomer', at: 0 },
  { name: 'Regular', at: 40 },
  { name: 'Debater', at: 140 },
  { name: 'Contender', at: 360 },
  { name: 'Voice', at: 800 },
  { name: 'Orator', at: 1600 },
  { name: 'Legend', at: 3200 },
] as const;

export function levelOf(xp: number) {
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (xp >= LEVELS[k].at) i = k;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1] ?? null;
  return { index: i + 1, name: cur.name, xp, from: cur.at, to: next?.at ?? null, nextName: next?.name ?? null, pct: next ? (xp - cur.at) / (next.at - cur.at) : 1 };
}

export type Badge = { id: string; emoji: string; title: string; hint: string; earned: boolean };

export function badgesOf(s: MyStats): Badge[] {
  const acc = s.predictions ? s.predictions_correct / s.predictions : 0;
  return [
    { id: 'first-vote', emoji: '🗳️', title: 'First vote', hint: 'Cast your first vote', earned: s.votes >= 1 },
    { id: 'voter-25', emoji: '📊', title: 'Opinionated', hint: 'Vote on 25 prompts', earned: s.votes >= 25 },
    { id: 'talker', emoji: '💬', title: 'Talkative', hint: 'Post 10 comments', earned: s.comments >= 10 },
    { id: 'popular', emoji: '⭐', title: 'Crowd favourite', hint: 'Get a comment to 5 likes', earned: s.popular_comments >= 1 },
    { id: 'mind', emoji: '🧠', title: 'Mind changer', hint: 'Change someone’s mind', earned: s.minds_changed >= 1 },
    { id: 'mind-10', emoji: '🔮', title: 'Persuader', hint: 'Change 10 minds', earned: s.minds_changed >= 10 },
    { id: 'streak-7', emoji: '🔥', title: 'On fire', hint: '7-day streak', earned: s.streak >= 7 },
    { id: 'oracle', emoji: '🎯', title: 'Oracle', hint: 'Call 5 winners at 60%+', earned: s.predictions >= 5 && acc >= 0.6 },
  ];
}
