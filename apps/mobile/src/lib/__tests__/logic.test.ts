import { encodeAvatar, isAnimatedStyle, parseAvatar } from '@/lib/avatar-code';
import { avatarGradient, dayLabel, formatBytes, formatDuration, shortHandle, timeLeft } from '@/lib/format';
import { buildShareSeries } from '@/lib/insights';
import { buildPollOptions, percentages, slugify } from '@/lib/polls';
import { seriesTimes } from '@/lib/schedule';
import { buildThreadTree, flattenTree } from '@/lib/threads';
import { errorMessage } from '@/lib/errors';
import type { ThreadRow } from '@/types/db';
import { emojiCodepoints, emojiForSeed, notoAnimatedUrl, reactionEmoji, REACTIONS } from '@/lib/emoji';
import { fileMime } from '@/lib/file-types';
import { withAccent, palettes } from '@/theme/tokens';
import { isNewerVersion } from '@/lib/version';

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


describe('emoji + avatars', () => {
  it('builds Noto animated URLs from code points', () => {
    expect(emojiCodepoints('🔥')).toBe('1f525');
    expect(emojiCodepoints('❤️')).toBe('2764_fe0f');
    expect(notoAnimatedUrl('👍')).toBe('https://fonts.gstatic.com/s/e/notoemoji/latest/1f44d/512.webp');
  });
  it('gives every handle a stable avatar', () => {
    expect(emojiForSeed('Quiet Falcon 4821')).toBe(emojiForSeed('Quiet Falcon 4821'));
  });
  it('maps reaction ids to emoji', () => {
    expect(REACTIONS).toHaveLength(11);
    expect(reactionEmoji('dislike')).toBe('👎');
  });
});

describe('attachments + formatting', () => {
  it('accepts only allow-listed file types', () => {
    expect(fileMime('Report.PDF')).toBe('application/pdf');
    expect(fileMime('data.csv')).toBe('text/csv');
    expect(fileMime('malware.exe')).toBeNull();
    expect(fileMime('page.html')).toBeNull();
  });
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(25 * 1024 * 1024)).toBe('25.0 MB');
  });
  it('formats Spotlight time left', () => {
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(timeLeft('2026-01-01T03:30:00Z', now)).toBe('3h 30m left');
    expect(timeLeft('2026-01-03T05:00:00Z', now)).toBe('2d 5h left');
    expect(timeLeft('2025-12-31T00:00:00Z', now)).toBe('expired');
  });
});

describe('apk update check', () => {
  it('compares versions numerically', () => {
    expect(isNewerVersion('v1.2.3', '1.2.2')).toBe(true);
    expect(isNewerVersion('1.10.0', '1.9.9')).toBe(true);
    expect(isNewerVersion('v1.2.2', '1.2.2')).toBe(false);
    expect(isNewerVersion('1.2', '1.2.1')).toBe(false);
  });
});

describe('accent themes', () => {
  it('keeps the default palette untouched and recolours others', () => {
    expect(withAccent(palettes.dark, 'dark', 'neon')).toBe(palettes.dark);
    const ocean = withAccent(palettes.dark, 'dark', 'ocean');
    expect(ocean.accent).toBe('#4CC9F0');
    expect(ocean.stance[0]).toBe('#4CC9F0');
    expect(ocean.bg).toBe(palettes.dark.bg);
  });
});

describe('avatar code', () => {
  it('round-trips and fits the 16-char column', () => {
    const v = encodeAvatar('no', 'abcdefghijklmnop');
    expect(v.length).toBeLessThanOrEqual(16);
    expect(parseAvatar(v)).toEqual({ style: 'no', seed: 'abcdefghij' });
  });
  it('treats emoji and junk as legacy', () => {
    expect(parseAvatar('😎')).toBeNull();
    expect(parseAvatar('db:zz:abc')).toBeNull();
  });
});

describe('animated avatar codes', () => {
  it('round-trips an animated style and flags it as animated', () => {
    const v = encodeAvatar('ma', 'abc123');
    expect(parseAvatar(v)).toEqual({ style: 'ma', seed: 'abc123' });
    expect(isAnimatedStyle('ma')).toBe(true);
    expect(isAnimatedStyle('lo')).toBe(false);
    expect(v.length).toBeLessThanOrEqual(16);
  });
});
