// iCalendar (.ics) exports from Google Calendar, Apple Calendar and Outlook.
// Recurring meetings are expanded by their RRULE in the meeting's own zone, so daylight saving is respected.

import type { Ev, Source } from '../types';
import { DAY, midnight, toLocal, wallToUtc } from '../time';

interface Prop { name: string; params: Record<string, string>; value: string }
interface VEvent { props: Prop[] }

const WIN_TZ: Record<string, string> = {
  'Pacific Standard Time': 'America/Los_Angeles', 'Mountain Standard Time': 'America/Denver',
  'Central Standard Time': 'America/Chicago', 'Eastern Standard Time': 'America/New_York',
  'GMT Standard Time': 'Europe/London', 'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris', 'India Standard Time': 'Asia/Kolkata',
  'Singapore Standard Time': 'Asia/Singapore', 'Tokyo Standard Time': 'Asia/Tokyo',
  'AUS Eastern Standard Time': 'Australia/Sydney', 'UTC': 'UTC',
};
const DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export const looksLikeICS = (text: string): boolean => /BEGIN:VCALENDAR/i.test(text.slice(0, 2000));

function unfold(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length) out[out.length - 1] += line.slice(1);
    else if (line) out.push(line);
  }
  return out;
}

function parseProp(line: string): Prop | null {
  let i = 0, inQ = false;
  for (; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (c === ':' && !inQ) break;
  }
  if (i >= line.length) return null;
  const head = line.slice(0, i), value = line.slice(i + 1);
  const parts = head.split(';');
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const k = p.indexOf('=');
    if (k > 0) params[p.slice(0, k).toUpperCase()] = p.slice(k + 1).replace(/^"|"$/g, '');
  }
  return { name: parts[0].toUpperCase(), params, value };
}

const unescape = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

/** Returns a wall clock (UTC-encoded) plus the zone it is in ('Z' for UTC, '' for floating). */
function readTime(p: Prop): { wall: number; zone: string; allDay: boolean } | null {
  const v = p.value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
  if (!m) return null;
  const allDay = p.params.VALUE === 'DATE' || !m[4];
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  const tzid = p.params.TZID ? (WIN_TZ[p.params.TZID] ?? p.params.TZID.replace(/^\/.*?\//, '')) : '';
  return { wall, zone: m[7] ? 'Z' : tzid, allDay };
}

function duration(s: string): number {
  const m = /^(-)?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s.trim());
  if (!m) return 0;
  return (((+(m[2] ?? 0) * 7 + +(m[3] ?? 0)) * 24 + +(m[4] ?? 0)) * 60 + +(m[5] ?? 0)) * 60000 + +(m[6] ?? 0) * 1000;
}

/** Normalize a meeting title into its kind: "Investor intro: Northgate" → "Investor intro", "1:1 Leo / Ari" → "1:1". */
export function meetingKind(title: string): string {
  let t = title.replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, '').replace(/\[.*?\]|\(.*?\)/g, '').trim();
  if (/^(1[:\-]?1|one[- ]on[- ]one)\b/i.test(t) || /\b1[:\-]1$/i.test(t)) return '1:1';
  t = t.split(/\s[-–|\/]\s|:\s/)[0];
  t = t.replace(/\s(with|w\/|<>|x|and|&|\+)\s.+$/i, '').trim();
  return t.length > 2 ? t : title.trim();
}

const nameOf = (p: Prop) => (p.params.CN || p.value.replace(/^mailto:/i, '').split('@')[0]).trim();

export function parseICS(text: string, tz: string, year: number): Source {
  const lines = unfold(text);
  const events: VEvent[] = [];
  let cur: VEvent | null = null;
  let owner = '';
  let depth = 0;
  for (const line of lines) {
    const p = parseProp(line);
    if (!p) continue;
    if (p.name === 'BEGIN') { if (p.value === 'VEVENT') cur = { props: [] }; else if (cur) depth++; continue; }
    if (p.name === 'END') { if (p.value === 'VEVENT' && cur) { events.push(cur); cur = null; } else if (cur) depth--; continue; }
    if (cur && depth === 0) cur.props.push(p);
    else if (!cur && p.name === 'X-WR-CALNAME' && p.value.includes('@')) owner = p.value.trim().toLowerCase();
  }

  const winStart = Date.UTC(year, 0, 1) - 2 * DAY, winEnd = Date.UTC(year + 1, 0, 1) + 2 * DAY;
  const toLoc = (wall: number, zone: string) => {
    if (zone === 'Z') return toLocal(wall, tz);
    if (!zone || zone === tz) return wall;
    try { return toLocal(wallToUtc(wall, zone), tz); } catch { return wall; }
  };

  // Overrides of single instances, keyed by UID + original start.
  const overrides = new Map<string, VEvent>();
  for (const e of events) {
    const rid = e.props.find(p => p.name === 'RECURRENCE-ID');
    const uid = e.props.find(p => p.name === 'UID')?.value;
    if (rid && uid) { const t = readTime(rid); if (t) overrides.set(uid + '|' + t.wall, e); }
  }

  const out: Ev[] = [];
  const allDay: { title: string; start: number; end: number }[] = [];
  let declined = 0, cancelled = 0, series = 0;

  const instance = (e: VEvent, wall: number, zone: string, dur: number) => {
    const get = (n: string) => e.props.find(p => p.name === n);
    if ((get('STATUS')?.value || '').toUpperCase() === 'CANCELLED') { cancelled++; return; }
    const atts = e.props.filter(p => p.name === 'ATTENDEE');
    if (owner) {
      const me = atts.find(a => a.value.toLowerCase().replace(/^mailto:/, '') === owner);
      if (me && (me.params.PARTSTAT || '').toUpperCase() === 'DECLINED') { declined++; return; }
    }
    const title = unescape(get('SUMMARY')?.value || 'Busy');
    const t = toLoc(wall, zone);
    const who = atts.filter(a => a.value.toLowerCase().replace(/^mailto:/, '') !== owner).map(nameOf).filter(Boolean);
    const hours = Math.min(24, Math.max(0, dur / 3.6e6));
    if (hours > 10) return;
    out.push({ t, v: hours || 0.5, what: meetingKind(title), who: who.length ? who : undefined, tag: who.length ? 'with' : 'solo' });
  };

  for (const e of events) {
    const get = (n: string) => e.props.find(p => p.name === n);
    if (get('RECURRENCE-ID')) continue;
    const ds = get('DTSTART');
    if (!ds) continue;
    const st = readTime(ds);
    if (!st) continue;
    const de = get('DTEND'), du = get('DURATION');
    const en = de ? readTime(de) : null;
    const dur = en ? Math.max(0, en.wall - st.wall) : du ? duration(du.value) : (st.allDay ? DAY : 3.6e6);
    const uid = get('UID')?.value || '';
    const title = unescape(get('SUMMARY')?.value || '');

    if (st.allDay) {
      if ((get('STATUS')?.value || '').toUpperCase() === 'CANCELLED') continue;
      if (st.wall < winEnd && st.wall + dur > winStart) allDay.push({ title, start: st.wall, end: st.wall + Math.max(dur, DAY) - DAY });
      continue;
    }

    const rr = get('RRULE');
    if (!rr) {
      if (st.wall >= winStart && st.wall < winEnd) instance(e, st.wall, st.zone, dur);
      continue;
    }
    series++;
    const exdates = new Set<number>();
    for (const x of e.props.filter(p => p.name === 'EXDATE')) {
      for (const v of x.value.split(',')) { const t = readTime({ ...x, value: v }); if (t) exdates.add(t.wall); }
    }
    for (const wall of expand(rr.value, st.wall, winEnd)) {
      if (wall < winStart || exdates.has(wall)) continue;
      const ov = overrides.get(uid + '|' + wall);
      if (ov) {
        const os = ov.props.find(p => p.name === 'DTSTART');
        const ot = os ? readTime(os) : null;
        const oe = ov.props.find(p => p.name === 'DTEND');
        const oen = oe ? readTime(oe) : null;
        if (ot) instance(ov, ot.wall, ot.zone, oen ? oen.wall - ot.wall : dur);
        overrides.delete(uid + '|' + wall);
      } else instance(e, wall, st.zone, dur);
    }
  }
  // Moved instances whose original slot fell outside the expansion still happened.
  for (const ov of overrides.values()) {
    const os = ov.props.find(p => p.name === 'DTSTART');
    const ot = os ? readTime(os) : null;
    const oe = ov.props.find(p => p.name === 'DTEND');
    const oen = oe ? readTime(oe) : null;
    if (ot && !ot.allDay && ot.wall >= winStart && ot.wall < winEnd) instance(ov, ot.wall, ot.zone, oen ? oen.wall - ot.wall : 3.6e6);
  }

  out.sort((a, b) => a.t - b.t);
  const notes: string[] = [];
  if (series) notes.push(`${series} repeating meetings were expanded into their single dates.`);
  if (declined) notes.push(`${declined} ${declined === 1 ? 'meeting' : 'meetings'} you declined ${declined === 1 ? 'is' : 'are'} left out.`);
  return {
    id: 'calendar', kind: 'calendar', name: 'Calendar', unit: 'meetings', valueUnit: 'hours', events: out,
    coverage: {
      start: out.length ? midnight(out[0].t) : 0,
      end: out.length ? midnight(out[out.length - 1].t) : 0,
      notes,
    },
    meta: { owner, declined, cancelled, series, allDay },
  };
}

/** Expand an RRULE from a wall-clock start. Supports DAILY, WEEKLY, MONTHLY, YEARLY with INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY, BYMONTH. */
export function expand(rule: string, start: number, stop: number): number[] {
  const r: Record<string, string> = {};
  for (const kv of rule.split(';')) { const [k, v] = kv.split('='); if (k && v) r[k.toUpperCase()] = v; }
  const freq = r.FREQ, every = Math.max(1, +(r.INTERVAL || 1));
  const count = r.COUNT ? +r.COUNT : Infinity;
  let until = Infinity;
  if (r.UNTIL) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?/.exec(r.UNTIL);
    if (m) until = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 23), +(m[5] ?? 59), +(m[6] ?? 59));
  }
  const end = Math.min(stop, until);
  const tod = start - Math.floor(start / DAY) * DAY;
  const d0 = new Date(start);
  const byday = (r.BYDAY || '').split(',').filter(Boolean).map(s => {
    const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(s.toUpperCase());
    return m ? { n: m[1] ? +m[1] : 0, d: DOW.indexOf(m[2]) } : null;
  }).filter(Boolean) as { n: number; d: number }[];
  const bymd = (r.BYMONTHDAY || '').split(',').filter(Boolean).map(Number);
  const bymonth = (r.BYMONTH || '').split(',').filter(Boolean).map(Number);
  const out: number[] = [];
  let n = 0;
  const push = (t: number) => {
    if (t < start) return true;
    if (t > end || n >= count) return false;
    n++; out.push(t); return out.length < 5000;
  };

  if (freq === 'DAILY') {
    for (let t = start; ; t += every * DAY) {
      const wd = new Date(t).getUTCDay();
      if (byday.length && !byday.some(b => b.d === wd)) { if (t > end) break; continue; }
      if (bymonth.length && !bymonth.includes(new Date(t).getUTCMonth() + 1)) { if (t > end) break; continue; }
      if (!push(t)) break;
    }
  } else if (freq === 'WEEKLY') {
    const days = byday.length ? byday.map(b => b.d) : [d0.getUTCDay()];
    const wkst = DOW.indexOf((r.WKST || 'MO').toUpperCase());
    const startDay = Math.floor(start / DAY);
    const weekStart = startDay - ((new Date(start).getUTCDay() - wkst + 7) % 7);
    outer: for (let w = weekStart; w * DAY <= end; w += 7 * every) {
      const order = [...days].sort((a, b) => ((a - wkst + 7) % 7) - ((b - wkst + 7) % 7));
      for (const d of order) {
        const t = (w + ((d - wkst + 7) % 7)) * DAY + tod;
        if (!push(t)) break outer;
      }
    }
  } else if (freq === 'MONTHLY' || freq === 'YEARLY') {
    const step = freq === 'MONTHLY' ? every : every * 12;
    outer: for (let k = 0; k < 1200; k += step) {
      const y = d0.getUTCFullYear() + Math.floor((d0.getUTCMonth() + k) / 12);
      const mo = (d0.getUTCMonth() + k) % 12;
      if (Date.UTC(y, mo, 1) > end) break;
      if (bymonth.length && !bymonth.includes(mo + 1)) continue;
      const dim = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
      let dates: number[] = [];
      if (byday.length) {
        for (const b of byday) {
          const all: number[] = [];
          for (let d = 1; d <= dim; d++) if (new Date(Date.UTC(y, mo, d)).getUTCDay() === b.d) all.push(d);
          if (b.n === 0) dates.push(...all);
          else { const pick = b.n > 0 ? all[b.n - 1] : all[all.length + b.n]; if (pick) dates.push(pick); }
        }
      } else if (bymd.length) dates = bymd.map(d => (d < 0 ? dim + d + 1 : d)).filter(d => d >= 1 && d <= dim);
      else if (d0.getUTCDate() <= dim) dates = [d0.getUTCDate()];
      dates.sort((a, b) => a - b);
      for (const d of dates) if (!push(Date.UTC(y, mo, d) + tod)) break outer;
    }
  }
  return out;
}
