const pad = (n: number) => String(n).padStart(2, '0');

/** ISO-Datum (YYYY-MM-DD) → 08.10.2026 */
export function fmtDatum(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function clock(d = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtTimestamp(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${clock(d)}`;
}
