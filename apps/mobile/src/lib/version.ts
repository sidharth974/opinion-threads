/** True when `remote` (e.g. "v1.2.3" or "1.3") is a higher version than `local`. Non-numeric parts are ignored. */
export function isNewerVersion(remote: string, local: string): boolean {
  const parse = (v: string) => v.replace(/^v/i, '').split('.').map((p) => parseInt(p, 10) || 0);
  const a = parse(remote);
  const b = parse(local);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}
