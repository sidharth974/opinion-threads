import type { PollOption } from '@/types/db';

export function slugify(label: string): string {
  const s = label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  return s || 'option';
}

/** Turn labels into `{id,label}` options with unique slug ids (server requires ^[a-z0-9_-]{1,24}$). */
export function buildPollOptions(labels: string[]): PollOption[] {
  const used = new Set<string>();
  return labels.map((raw) => {
    const label = raw.trim().slice(0, 60);
    const base = slugify(label);
    let id = base;
    for (let i = 2; used.has(id); i++) id = `${base}-${i}`.slice(0, 24);
    used.add(id);
    return { id, label };
  });
}

export function optionIndex(options: PollOption[], id: string | null | undefined): number {
  if (!id) return -1;
  return options.findIndex((o) => o.id === id);
}

/** Percentages that always sum to 100 (largest-remainder). */
export function percentages(votes: number[]): number[] {
  const total = votes.reduce((a, b) => a + b, 0);
  if (total === 0) return votes.map(() => 0);
  const raw = votes.map((v) => (v / total) * 100);
  const floors = raw.map(Math.floor);
  let rest = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - floors[i] })).sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (rest <= 0) break;
    floors[i] += 1;
    rest -= 1;
  }
  return floors;
}
