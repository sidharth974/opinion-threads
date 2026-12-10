/** Pure formatting helpers (unit-tested). */

/** Deterministic avatar gradient from a seed string — same algorithm as the mockup. */
export function avatarGradient(seed: string): [string, string] {
  let h = 2166136261;
  for (const ch of seed) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const h1 = h % 360;
  const h2 = (h1 + 40 + ((h >>> 9) % 80)) % 360;
  return [`hsl(${h1}, 85%, 62%)`, `hsl(${h2}, 85%, 55%)`];
}

/** "Quiet Falcon 4821" -> "Quiet Falcon" (comments show the handle without its number). */
export function shortHandle(label: string): string {
  return label.replace(/\s+\d{3,6}$/, '');
}

export function compactNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayLabel(date: Date, now = new Date()): string {
  const diff = Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : null),
  });
}

export function timeLabel(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** "Today · 3:00 PM" */
export function dayTimeLabel(date: Date, now = new Date()): string {
  return `${dayLabel(date, now)} · ${timeLabel(date)}`;
}

/** "Dec 10 · 9:00 AM (IST)" */
export function startsLabel(date: Date): string {
  const md = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${md} · ${timeLabel(date)} (${timeZoneShort(date)})`;
}

export function timeZoneShort(date: Date): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' })
      .formatToParts(date)
      .find((p) => p.type === 'timeZoneName');
    return part?.value ?? 'local';
  } catch {
    return 'local';
  }
}

export function relativeTime(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}d ago` : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(n < 100 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function timeLeft(iso: string, now = Date.now()): string {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return 'expired';
  const h = Math.floor(ms / 3_600_000);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h left`;
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}
