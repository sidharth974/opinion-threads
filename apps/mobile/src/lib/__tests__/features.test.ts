import { readMinutes } from '../article';
import { categoriesForInterests, localizePrompt } from '../localize-core';
import { wrapText } from '../wrap-text';
import type { FeedPrompt } from '@/types/db';

const base = {
  id: 'p1', title: 'Is tea better than coffee?', body: 'ctx', category: 'Food', poll_options: [{ id: 'a', label: 'Tea' }, { id: 'b', label: 'Coffee' }],
  article: 'English article', i18n: { hi: { title: 'क्या चाय कॉफी से बेहतर है?', body: null, options: ['चाय', 'कॉफी'], article: 'हिंदी लेख' } },
} as unknown as FeedPrompt;

describe('localizePrompt', () => {
  it('keeps English by default', () => expect(localizePrompt(base, 'en')).toBe(base));
  it('swaps in Hindi when chosen', () => {
    const p = localizePrompt(base, 'hi');
    expect(p.title).toBe('क्या चाय कॉफी से बेहतर है?');
    expect(p.body).toBeNull();
    expect(p.poll_options.map((o) => o.label)).toEqual(['चाय', 'कॉफी']);
    expect(p.poll_options.map((o) => o.id)).toEqual(['a', 'b']);
    expect(p.article).toBe('हिंदी लेख');
  });
  it('falls back when a post has no Hindi version', () => {
    const plain = { ...base, i18n: null } as FeedPrompt;
    expect(localizePrompt(plain, 'hi')).toBe(plain);
  });
});

describe('categoriesForInterests', () => {
  it('maps and de-duplicates', () => expect(categoriesForInterests(['Tech', 'Gaming', 'Health', 'Travel'])).toEqual(['Tech', 'Entertainment', 'Lifestyle']));
  it('handles empty', () => expect(categoriesForInterests(null)).toEqual([]));
});

describe('wrapText', () => {
  it('wraps on word boundaries', () => expect(wrapText('one two three four', 9, 5)).toEqual(['one two', 'three', 'four']));
  it('truncates with an ellipsis past the line limit', () => {
    const out = wrapText('alpha beta gamma delta epsilon zeta', 10, 2);
    expect(out).toHaveLength(2);
    expect(out[1].endsWith('…')).toBe(true);
  });
});

describe('readMinutes', () => {
  it('is at least one minute', () => expect(readMinutes('short')).toBe(1));
  it('scales with length', () => expect(readMinutes('word '.repeat(600))).toBe(3));
});
