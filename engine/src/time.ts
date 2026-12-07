// Time helpers. Offline: Intl carries the tz database, so no network and no library.

export const DAY = 864e5;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const fmtCache = new Map<string, Intl.DateTimeFormat>();
const offCache = new Map<string, number>();

function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

/** Offset of `tz` from UTC at instant `utc`, in ms (PST = -8h). Cached per 15 minutes. */
export function offsetAt(utc: number, tz: string): number {
  const key = tz + '|' + Math.floor(utc / 9e5);
  const hit = offCache.get(key);
  if (hit !== undefined) return hit;
  const p: Record<string, number> = {};
  for (const x of fmt(tz).formatToParts(new Date(utc))) if (x.type !== 'literal') p[x.type] = +x.value;
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour === 24 ? 0 : p.hour, p.minute, p.second);
  const off = wall - Math.floor(utc / 1000) * 1000;
  offCache.set(key, off);
  return off;
}

/** A UTC instant to a local wall clock (UTC-encoded). */
export const toLocal = (utc: number, tz: string): number => utc + offsetAt(utc, tz);

/** A wall clock in `tz` (UTC-encoded) to the UTC instant. */
export function wallToUtc(wall: number, tz: string): number {
  const guess = wall - offsetAt(wall, tz);
  return wall - offsetAt(guess, tz);
}

export function localZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

export const midnight = (t: number): number => Math.floor(t / DAY) * DAY;
export const iso = (t: number): string => new Date(t).toISOString().slice(0, 10);
export const parseIso = (s: string): number => Date.parse(s.slice(0, 10) + 'T00:00:00Z');
export const yearStart = (y: number): number => Date.UTC(y, 0, 1);
export const daysIn = (y: number): number => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365);
export const dayIndex = (t: number, y: number): number => Math.floor((t - yearStart(y)) / DAY);
export const fromIndex = (i: number, y: number): number => yearStart(y) + i * DAY;

export function fmtDay(t: number): string {
  const d = new Date(t);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function fmtRange(a: number, b: number): string {
  if (midnight(a) === midnight(b)) return fmtDay(a);
  return `${fmtDay(a)} to ${fmtDay(b)}`;
}

export function fmtHour(h: number): string {
  const hh = h % 12 || 12;
  return `${hh} ${h < 12 ? 'AM' : 'PM'}`;
}

export function fmtClock(t: number): string {
  const d = new Date(t);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Days between two midnights, inclusive. */
export const spanDays = (a: number, b: number): number => Math.round((midnight(b) - midnight(a)) / DAY) + 1;
