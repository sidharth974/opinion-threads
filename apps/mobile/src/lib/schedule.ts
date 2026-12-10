export type RepeatUnit = 'hour' | 'day' | 'week';

const STEP_MS: Record<RepeatUnit, number> = {
  hour: 3_600_000,
  day: 86_400_000,
  week: 7 * 86_400_000,
};

export const MAX_SERIES = 60;

/**
 * Start times for a repeating series. Days/weeks are added on the calendar (not 24h * n) so a series
 * keeps its wall-clock time across daylight-saving changes.
 */
export function seriesTimes(start: Date, unit: RepeatUnit, count: number, every = 1): Date[] {
  const n = Math.max(1, Math.min(MAX_SERIES, Math.floor(count)));
  const step = Math.max(1, Math.floor(every));
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(start.getTime());
    if (unit === 'hour') return new Date(start.getTime() + i * step * STEP_MS.hour);
    d.setDate(d.getDate() + i * step * (unit === 'week' ? 7 : 1));
    return d;
  });
}
