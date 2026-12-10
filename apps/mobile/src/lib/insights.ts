import type { VoteDelta } from '@/types/db';

export type SharePoint = { t: number; shares: number[] };

/**
 * Turns per-bucket vote deltas into vote *share* over time (what the "Opinion shift" chart plots).
 * Deltas are accumulated from the very first bucket so the last N points are correct, then trimmed.
 */
export function buildShareSeries(deltas: VoteDelta[], optionIds: string[], maxPoints = 24): SharePoint[] {
  if (deltas.length === 0) return [];
  const idx = new Map(optionIds.map((id, i) => [id, i]));
  const byBucket = new Map<number, number[]>();
  for (const d of deltas) {
    const i = idx.get(d.option_id);
    if (i === undefined) continue;
    const t = new Date(d.bucket).getTime();
    const row = byBucket.get(t) ?? new Array(optionIds.length).fill(0);
    row[i] += d.delta;
    byBucket.set(t, row);
  }
  const times = [...byBucket.keys()].sort((a, b) => a - b);
  const running = new Array(optionIds.length).fill(0) as number[];
  const out: SharePoint[] = [];
  for (const t of times) {
    const row = byBucket.get(t)!;
    row.forEach((v, i) => (running[i] += v));
    const total = running.reduce((a, b) => a + Math.max(0, b), 0);
    out.push({ t, shares: running.map((v) => (total > 0 ? Math.max(0, v) / total : 0)) });
  }
  return out.slice(-maxPoints);
}
