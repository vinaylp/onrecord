// Per-source facts for one year. Pure functions of the events: same files in, same numbers out.

import type { Ev, Source } from './types';
import { DAY, dayIndex, daysIn } from './time';

export interface Stat {
  src: Source;
  ev: Ev[];
  n: number;
  value: number;
  days: Float64Array;      // count per day of year
  vdays: Float64Array;     // value per day of year
  c0: number; c1: number;  // covered day indices, inclusive
  cdays: number;
  active: number;
  hours: number[];
  timed: number;
  wd: number[];
  night: number;           // share of timed events 21:00 to 04:59
  early: number;           // 05:00 to 08:59
  weekend: number;
  peakHour: number | null;
  own: { timed: number; night: number; early: number; late: Set<number> };  // only what the person did
  best: { i: number; n: number };
  months: number[];
  streak: { len: number; start: number };
  gap: { len: number; start: number };
  topWhat: [string, number][];
  topWho: [string, number][];
  weekly: number[];
  mine: number;
  p90: number;             // 90th percentile of active days, used to normalise
  mean: number;            // mean per covered day
}

const top = (m: Map<string, number>, k = 8) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, k);

export function percentile(xs: number[], p: number): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))));
  return s[i];
}
export const median = (xs: number[]) => percentile(xs, 0.5);

export function stat(src: Source, year: number, me?: string): Stat | null {
  const D = daysIn(year);
  const ev = src.events.filter(e => { const i = dayIndex(e.t, year); return i >= 0 && i < D; });
  if (!ev.length) return null;
  const days = new Float64Array(D), vdays = new Float64Array(D);
  const hours = new Array(24).fill(0), wd = new Array(7).fill(0), months = new Array(12).fill(0);
  const what = new Map<string, number>(), who = new Map<string, number>();
  let timed = 0, night = 0, early = 0, value = 0, mine = 0;
  const own = { timed: 0, night: 0, early: 0, late: new Set<number>() };
  const ownAll = src.kind !== 'whatsapp';
  for (const e of ev) {
    const i = dayIndex(e.t, year);
    const d = new Date(e.t);
    days[i]++; vdays[i] += e.v; value += e.v;
    wd[d.getUTCDay()]++;
    months[d.getUTCMonth()]++;
    if (!e.nt) {
      const h = d.getUTCHours();
      hours[h]++; timed++;
      if (h >= 21 || h < 5) night++;
      else if (h < 9) early++;
      if (ownAll || e.mine) {
        own.timed++;
        if (h >= 21 || h < 5) own.night++;
        else if (h < 9) own.early++;
        if (h >= 1 && h < 5) own.late.add(i);
      }
    }
    if (e.what) what.set(e.what, (what.get(e.what) ?? 0) + 1);
    for (const w of e.who ?? []) if (w !== me) who.set(w, (who.get(w) ?? 0) + 1);
    if (e.mine) mine++;
  }
  const c0 = Math.max(0, dayIndex(src.coverage.start || ev[0].t, year));
  const c1 = Math.min(D - 1, dayIndex(src.coverage.end || ev[ev.length - 1].t, year));
  let active = 0, run = 0, best = { len: 0, start: 0 }, gap = { len: 0, start: 0 }, g = 0;
  let bi = { i: 0, n: 0 };
  for (let i = c0; i <= c1; i++) {
    if (days[i] > 0) {
      active++; run++; g = 0;
      if (run > best.len) best = { len: run, start: i - run + 1 };
      if (days[i] > bi.n) bi = { i, n: days[i] };
    } else {
      run = 0; g++;
      if (g > gap.len) gap = { len: g, start: i - g + 1 };
    }
  }
  const weekly: number[] = [];
  for (let i = 0; i < D; i++) weekly[Math.floor(i / 7)] = (weekly[Math.floor(i / 7)] ?? 0) + days[i];
  const activeVals: number[] = [];
  for (let i = c0; i <= c1; i++) if (days[i] > 0) activeVals.push(days[i]);
  const cdays = c1 - c0 + 1;
  return {
    src, ev, n: ev.length, value, days, vdays, c0, c1, cdays, active, hours, timed, wd,
    night: timed ? night / timed : 0, early: timed ? early / timed : 0,
    weekend: (wd[0] + wd[6]) / ev.length,
    peakHour: timed ? hours.indexOf(Math.max(...hours)) : null,
    own,
    best: bi, months, streak: best, gap,
    topWhat: top(what), topWho: top(who), weekly, mine,
    p90: Math.max(1, percentile(activeVals, 0.9)),
    mean: ev.length / Math.max(1, cdays),
  };
}

export interface Era {
  st: Stat;
  type: 'label' | 'season';
  label: string;
  start: number;           // day index
  end: number;
  n: number;
  share: number;
  ratio: number;
  ended: boolean;
  strength: number;
}

/** A label (a show, an artist, a meeting kind, a sender) that filled a stretch of the year and then stopped, or started late. */
export function labelEras(st: Stat, me?: string): Era[] {
  const k = st.src.kind;
  if (k === 'chatgpt' || k === 'claude') return [];          // conversation titles stay private
  if (k === 'whatsapp' && !st.src.meta.group) return [];
  const dim: 'what' | 'who' = k === 'whatsapp' ? 'who' : 'what';
  const by = new Map<string, number[]>();
  for (const e of st.ev) {
    const labels = dim === 'what' ? (e.what ? [e.what] : []) : (e.who ?? []).filter(w => w !== me);
    const i = Math.floor((e.t - Date.UTC(new Date(e.t).getUTCFullYear(), 0, 1)) / DAY);
    for (const l of labels) { if (!by.has(l)) by.set(l, []); by.get(l)!.push(i); }
  }
  const minN = Math.max(4, Math.round(st.n * 0.012));
  const out: Era[] = [];
  for (const [label, idx] of by) {
    if (idx.length < minN) continue;
    const a = Math.min(...idx), b = Math.max(...idx), span = b - a + 1;
    if (span < 3 || span > 0.45 * st.cdays) continue;
    const ended = b <= st.c1 - 14, began = a >= st.c0 + 21;
    if (!ended && !began) continue;
    let inSpan = 0;
    for (let i = a; i <= b; i++) inSpan += st.days[i];
    const share = idx.length / Math.max(1, inSpan);
    if (share < 0.12) continue;
    out.push({ st, type: 'label', label, start: a, end: b, n: idx.length, share, ratio: 0, ended, strength: share * Math.sqrt(idx.length) * (ended ? 1.2 : 1) });
  }
  return out.sort((x, y) => y.strength - x.strength);
}

/** Stretches of 3+ weeks when a source ran at more than double its usual weekly pace. */
export function seasons(st: Stat): Era[] {
  const w0 = Math.floor(st.c0 / 7), w1 = Math.floor(st.c1 / 7);
  const ws: number[] = [];
  for (let w = w0; w <= w1; w++) ws.push(st.weekly[w] ?? 0);
  if (ws.length < 8) return [];
  const med = median(ws), mean = ws.reduce((a, b) => a + b, 0) / ws.length;
  const base = Math.max(med, mean * 0.6, 1);
  const thr = Math.max(2 * base, mean * 1.6);
  const out: Era[] = [];
  let w = 0;
  while (w < ws.length) {
    if (ws[w] < thr) { w++; continue; }
    let e = w;
    while (e + 1 < ws.length && (ws[e + 1] >= thr || (e + 2 < ws.length && ws[e + 2] >= thr && ws[e + 1] >= base))) e++;
    const weeks = e - w + 1;
    if (weeks >= 3) {
      let a = (w0 + w) * 7, b = Math.min(st.c1, (w0 + e) * 7 + 6);
      while (a < b && !st.days[a]) a++;
      while (b > a && !st.days[b]) b--;
      let n = 0;
      for (let i = a; i <= b; i++) n += st.days[i];
      const ratio = (n / weeks) / base;
      out.push({ st, type: 'season', label: st.src.name, start: a, end: b, n, share: 1, ratio, ended: b <= st.c1 - 14, strength: ratio * Math.sqrt(weeks) * 0.8 });
    }
    w = e + 1;
  }
  return out.sort((x, y) => y.strength - x.strength);
}
