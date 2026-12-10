import { badgesOf, levelOf, xpOf } from '@/lib/progress';
import type { MyStats } from '@/types/db';

const base: MyStats = { votes: 0, comments: 0, minds_changed: 0, likes_received: 0, popular_comments: 0, predictions: 0, predictions_correct: 0, streak: 0 };

describe('progress', () => {
  it('starts as Newcomer with no badges', () => {
    const lv = levelOf(xpOf(base));
    expect(lv.name).toBe('Newcomer');
    expect(lv.pct).toBe(0);
    expect(badgesOf(base).some((b) => b.earned)).toBe(false);
  });
  it('rewards persuasion most and levels up', () => {
    const s = { ...base, votes: 10, comments: 10, minds_changed: 4, streak: 5 };
    expect(xpOf(s)).toBe(20 + 50 + 60 + 15);
    expect(levelOf(xpOf(s)).name).toBe('Debater');
    expect(badgesOf(s).find((b) => b.id === 'mind')?.earned).toBe(true);
  });
  it('Oracle needs 5 predictions at 60%+', () => {
    expect(badgesOf({ ...base, predictions: 5, predictions_correct: 2 }).find((b) => b.id === 'oracle')?.earned).toBe(false);
    expect(badgesOf({ ...base, predictions: 5, predictions_correct: 3 }).find((b) => b.id === 'oracle')?.earned).toBe(true);
  });
});
