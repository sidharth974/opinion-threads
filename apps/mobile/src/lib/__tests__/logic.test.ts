import { avatarGradient, dayLabel, formatDuration, shortHandle } from '@/lib/format';
import { buildShareSeries } from '@/lib/insights';
import { buildPollOptions, percentages, slugify } from '@/lib/polls';
import { seriesTimes } from '@/lib/schedule';
import { buildThreadTree, flattenTree } from '@/lib/threads';
import { errorMessage } from '@/lib/errors';
import type { ThreadRow } from '@/types/db';

const row = (id: string, parent: string | null, ts: string, up = 0, depth = 0): ThreadRow => ({
  id, prompt_id: 'p', parent_id: parent, depth, state: 'visible', is_hidden: false, content: id,
  stance_option: null, upvotes_count: up, created_at: ts, edited_at: null, author_label: 'A', author_avatar: null,
  author_is_owner: false, is_mine: false, my_upvote: false, author_id: null, media: [],
  reactions: {}, my_reaction: null, author_emoji: null, author_avatar_color: null,
});

describe('polls', () => {
  it('slugifies to server-valid ids', () => {
    expect(slugify('Remote-first!')).toBe('remote-first');
    expect(slugify('日本語')).toBe('option');
    expect(slugify('x'.repeat(50)).length).toBeLessThanOrEqual(20);
  });
  it('dedupes ids', () => {
    const o = buildPollOptions(['Yes', 'yes', 'YES!']);
    expect(new Set(o.map((x) => x.id)).size).toBe(3);
    o.forEach((x) => expect(x.id).toMatch(/^[a-z0-9_-]{1,24}$/));
  });
  it('percentages always sum to 100', () => {
    expect(percentages([1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100);
    expect(percentages([0, 0])).toEqual([0, 0]);
    expect(percentages([46, 38, 16])).toEqual([46, 38, 16]);
  });
});

describe('schedule', () => {
  it('creates N times, daily steps keep wall-clock time', () => {
    const start = new Date(2026, 2, 7, 9, 0, 0); // spans a US DST change
    const t = seriesTimes(start, 'day', 5);
    expect(t).toHaveLength(5);
    t.forEach((d) => expect(d.getHours()).toBe(9));
  });
  it('clamps count to 60', () => expect(seriesTimes(new Date(), 'hour', 500)).toHaveLength(60));
  it('hour steps are 1h', () => {
    const s = new Date(2026, 0, 1, 0, 0);
    const [a, b] = seriesTimes(s, 'hour', 2);
    expect(b.getTime() - a.getTime()).toBe(3_600_000);
  });
});

describe('threads', () => {
  it('sorts roots by upvotes and replies by age, flattens depth-first', () => {
    const rows = [
      row('a', null, '2026-01-01T00:00:01Z', 1),
      row('b', null, '2026-01-01T00:00:02Z', 9),
      row('a2', 'a', '2026-01-01T00:00:05Z', 0, 1),
      row('a1', 'a', '2026-01-01T00:00:03Z', 5, 1),
    ];
    expect(flattenTree(buildThreadTree(rows)).map((f) => f.node.id)).toEqual(['b', 'a', 'a1', 'a2']);
  });
  it('promotes orphans to roots', () => {
    expect(buildThreadTree([row('x', 'missing', '2026-01-01T00:00:00Z', 0, 1)])).toHaveLength(1);
  });
});

describe('insights', () => {
  it('accumulates deltas into shares and trims to the last N', () => {
    const d = [
      { bucket: '2026-01-01T00:00:00Z', option_id: 'a', delta: 2 },
      { bucket: '2026-01-01T00:00:00Z', option_id: 'b', delta: 2 },
      { bucket: '2026-01-01T01:00:00Z', option_id: 'a', delta: -1 },
      { bucket: '2026-01-01T01:00:00Z', option_id: 'b', delta: 1 },
    ];
    const s = buildShareSeries(d, ['a', 'b']);
    expect(s).toHaveLength(2);
    expect(s[0].shares).toEqual([0.5, 0.5]);
    expect(s[1].shares[0]).toBeCloseTo(1 / 4);
    expect(buildShareSeries(d, ['a', 'b'], 1)).toHaveLength(1);
    expect(buildShareSeries([], ['a'])).toEqual([]);
  });
});

describe('format + errors', () => {
  it('shortens handles', () => {
    expect(shortHandle('Quiet Falcon 4821')).toBe('Quiet Falcon');
    expect(shortHandle('Amy R.')).toBe('Amy R.');
  });
  it('avatar gradient is deterministic', () => {
    expect(avatarGradient('Quiet Falcon 4821')).toEqual(avatarGradient('Quiet Falcon 4821'));
  });
  it('labels days', () => {
    const now = new Date(2026, 5, 10, 12);
    expect(dayLabel(new Date(2026, 5, 9, 23), now)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 5, 10, 1), now)).toBe('Today');
    expect(formatDuration(24_000)).toBe('0:24');
  });
  it('maps server error codes', () => {
    expect(errorMessage(new Error('vote_required'))).toMatch(/vote first/i);
    expect(errorMessage({ message: 'invalid_transition: draft -> archived' })).toMatch(/not allowed/);
    expect(errorMessage(new Error('Network request failed'))).toMatch(/connection/i);
    expect(errorMessage(null)).toMatch(/something went wrong/i);
  });
});
