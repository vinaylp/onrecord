// Assembles one year from every source: tracks, cross-source findings, people, the year's type, liner notes.
// Rules only. Every sentence below is a template filled with counted numbers.

import type { Ev, Inputs, Milestone, Place, Recall, Typed } from './types';
import { type Era, type Stat, labelEras, median, seasons, stat } from './derive';
import { guessMe, markMine } from './parsers/whatsapp';
import { subscriptions } from './parsers/bank';
import { DAY, MONTHS_LONG, dayIndex, daysIn, fmtDay, fmtRange, fromIndex, parseIso, spanDays } from './time';

export type TrackKind = 'era' | 'season' | 'place' | 'single' | 'quiet' | 'milestone' | 'switch' | 'recalled';
export interface Track { n: number; side: 'A' | 'B'; title: string; start: number; end: number; days: number; detail: string; kind: TrackKind; lane?: string; outline?: boolean }
export interface Insight { key: string; text: string; short: string; score: number; lanes: string[] }
export interface Person { name: string; score: number; where: string[] }
export interface Trait { key: string; title: string; line: string; score: number }
export interface Lane { id: string; kind: string; name: string; unit: string; color: string; n: number; c0: number; c1: number; norm: Float64Array; days: Float64Array; capped: boolean }
export interface Palette { sleeve: string; ink: string; label: string; sticker: string; stickerInk: string; paper: string; rings: string[] }
export interface Rec {
  name: string; year: number; tz: string; sample: boolean; D: number;
  me?: string;
  lanes: Lane[]; stats: Stat[];
  tracks: Track[]; insights: Insight[]; sticker: string;
  people: Person[]; partner?: Person;
  arche: Trait; traits: Trait[]; palette: Palette;
  numbers: { big: string; label: string }[];
  liner: string[]; credits: string;
  catalog: string;
  composite: Float64Array; covered: Uint8Array;
  places: Place[]; milestones: Milestone[]; typed: Typed[]; recall?: Recall;
  subs: { name: string; amount: number; n: number }[];
  lateNights: number;
}

export const LANE_COLORS = ['#FF5B2E', '#3D7BFF', '#F7D046', '#45C48B', '#E58BFF', '#9AD7FF', '#FF9DBF', '#F2F2F2'];
export const PALETTES: Record<string, Palette> = {
  night: { sleeve: '#1E2A6E', ink: '#EEEBFF', label: '#C9BFFF', sticker: '#FFE14D', stickerInk: '#14110A', paper: '#F4F3F8', rings: ['#C9BFFF', '#FFE14D', '#FFFFFF', '#8FB4FF'] },
  early: { sleeve: '#FFB547', ink: '#1C1306', label: '#FFF0D2', sticker: '#2B48FF', stickerInk: '#FFFFFF', paper: '#FBF6EE', rings: ['#FFF0D2', '#8A9BFF', '#FFFFFF', '#FFB547'] },
  away: { sleeve: '#E2462E', ink: '#FFF4EF', label: '#FFD6CB', sticker: '#FFE14D', stickerInk: '#14110A', paper: '#FAF4F2', rings: ['#FFD6CB', '#FFE14D', '#FFFFFF', '#FF8A73'] },
  sprint: { sleeve: '#D3EE4A', ink: '#121405', label: '#F3FFC4', sticker: '#FF5B2E', stickerInk: '#FFFFFF', paper: '#F6F8EC', rings: ['#F3FFC4', '#FF7A4D', '#FFFFFF', '#D3EE4A'] },
  steady: { sleeve: '#2D55F5', ink: '#F3F6FF', label: '#C8D4FF', sticker: '#FFE14D', stickerInk: '#14110A', paper: '#F2F4FA', rings: ['#C8D4FF', '#FFE14D', '#FFFFFF', '#7FA0FF'] },
  weekend: { sleeve: '#FF9DBF', ink: '#1C0A13', label: '#FFE2EC', sticker: '#2D55F5', stickerInk: '#FFFFFF', paper: '#FBF3F6', rings: ['#FFE2EC', '#7E95FF', '#FFFFFF', '#FF9DBF'] },
  memory: { sleeve: '#2E3D52', ink: '#F1F4F8', label: '#DCE3EC', sticker: '#FF8A5B', stickerInk: '#1A0E08', paper: '#F2F4F7', rings: ['#DCE3EC', '#FF8A5B', '#FFFFFF', '#9DB4CF'] },
  day: { sleeve: '#C3C9D0', ink: '#111317', label: '#EEF1F4', sticker: '#FF5B2E', stickerInk: '#FFFFFF', paper: '#F3F4F5', rings: ['#EEF1F4', '#FF7A4D', '#FFFFFF', '#AEB7C2'] },
};

const N = (x: number) => Math.round(x).toLocaleString('en-US');
const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, one: string, many = one + 's') => `${N(n)} ${n === 1 ? one : many}`;
const times = (x: number) => (x >= 10 ? `${Math.round(x)}×` : `${x.toFixed(1).replace(/\.0$/, '')}×`);
const first = (name: string) => name.replace(/[^\p{L}\p{N}\s'.-]/gu, '').trim().split(/\s+/)[0] || name;
const KIND_NOUN: Record<string, [string, string]> = {
  whatsapp: ['message', 'messages'], chatgpt: ['prompt', 'prompts'], claude: ['prompt', 'prompts'],
  calendar: ['meeting', 'meetings'], netflix: ['episode', 'episodes'], spotify: ['play', 'plays'], bank: ['purchase', 'purchases'],
};
const noun = (kind: string, n: number) => { const [o, m] = KIND_NOUN[kind] ?? ['thing', 'things']; return plural(n, o, m); };

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
}

export function buildRecord(inp: Inputs): Rec {
  const year = inp.year, D = daysIn(year);
  const chats = inp.sources.filter(s => s.kind === 'whatsapp');
  const me = inp.me ?? guessMe(chats);
  markMine(chats, me);

  const cut = inp.asOf ? Math.floor(inp.asOf / DAY) * DAY + DAY : Infinity;
  const capped = inp.sources.map(s => {
    if (!isFinite(cut) || !s.events.length || s.events[s.events.length - 1].t < cut) return s;
    const events = s.events.filter(e => e.t < cut);
    const end = events.length ? Math.floor(events[events.length - 1].t / DAY) * DAY : s.coverage.start;
    return { ...s, events, coverage: { ...s.coverage, end: Math.min(s.coverage.end, end) } };
  });
  const stats = capped.map(s => stat(s, year, me)).filter(Boolean) as Stat[];
  stats.sort((a, b) => b.n - a.n);
  const lanes: Lane[] = stats.slice(0, 8).map((st, i) => {
    const norm = new Float64Array(D);
    for (let d = 0; d < D; d++) norm[d] = Math.min(1, st.days[d] / st.p90);
    return { id: st.src.id, kind: st.src.kind, name: st.src.name, unit: st.src.unit, color: LANE_COLORS[i], n: st.n, c0: st.c0, c1: st.c1, norm, days: st.days, capped: !!st.src.coverage.capped };
  });
  const byId = new Map(stats.map(s => [s.src.id, s]));

  const composite = new Float64Array(D), covered = new Uint8Array(D);
  for (const l of lanes) for (let d = l.c0; d <= l.c1; d++) { composite[d] += l.norm[d]; covered[d]++; }

  const places = [...inp.places].filter(p => p.name && p.start).sort((a, b) => a.start.localeCompare(b.start));
  const milestones = [...inp.milestones, ...(inp.recall?.milestones ?? [])].filter(m => m.label && m.date).sort((a, b) => a.date.localeCompare(b.date));
  const recalledMs = new Set((inp.recall?.milestones ?? []).map(m => m.date + m.label));

  // ---------- tracks ----------
  const cand: (Omit<Track, 'n' | 'side'> & { pri: number })[] = [];
  const idx = (iso: string) => Math.max(0, Math.min(D - 1, dayIndex(parseIso(iso), year)));

  for (const p of places) {
    const a = idx(p.start), b = idx(p.end || p.start);
    cand.push({ kind: 'place', title: p.name, start: a, end: b, days: b - a + 1, detail: placeDetail(a, b, stats, p.name), pri: 100 });
  }
  for (const m of milestones) {
    const a = idx(m.date);
    const rec = recalledMs.has(m.date + m.label);
    cand.push({ kind: rec ? 'recalled' : 'milestone', title: m.label, start: a, end: a, days: 1, detail: rec ? 'Recalled by your AI, not counted.' : dayDetail(a, stats, 'That day: '), outline: rec, pri: rec ? 40 : 95 });
  }
  for (const p of inp.recall?.places ?? []) {
    const a = idx(p.start), b = idx(p.end);
    cand.push({ kind: 'recalled', title: p.name, start: a, end: b, days: b - a + 1, detail: `${plural(b - a + 1, 'day')} away, as your AI remembers it. Not counted.`, outline: true, pri: 60 });
  }
  for (const p of inp.recall?.projects ?? []) {
    const a = idx(p.start), b = idx(p.end);
    cand.push({ kind: 'recalled', title: p.name, start: a, end: b, days: b - a + 1, detail: 'Recalled by your AI, not counted.', outline: true, pri: 45 });
  }

  let single: number | null = null;
  if (lanes.length) {
    const need = Math.min(2, lanes.length);
    const usual = stats.slice(0, 8).map(st => { const xs: number[] = []; for (let d = st.c0; d <= st.c1; d++) if (st.days[d]) xs.push(st.days[d]); return Math.max(1, median(xs)); });
    let bv = -1;
    for (let d = 0; d < D; d++) {
      if (covered[d] < need) continue;
      let v = 0;
      stats.slice(0, 8).forEach((st, k) => { if (st.days[d]) v += Math.pow(st.days[d] / usual[k], 0.8); });
      if (v > bv) { bv = v; single = d; }
    }
    if (single !== null && bv > 0) {
      const d = single;
      const top8 = stats.slice(0, 8);
      let k = 0;
      top8.forEach((st, j) => { if (st.days[d] / usual[j] > top8[k].days[d] / usual[k]) k = j; });
      const st = top8[k], x = st.days[d] / usual[k];
      const rest = dayDetail(d, stats.filter(o => o !== st && (st.src.kind !== 'whatsapp' || o.src.kind !== 'whatsapp')), '');
      const head = `${label(st, true)}: ${noun(st.src.kind, st.days[d])}, ${times(x)} a usual day.`;
      cand.push({ kind: 'single', title: fmtDayLong(fromIndex(d, year)), start: d, end: d, days: 1, detail: x >= 2 ? (/nothing on record/i.test(rest) ? head : `${head} Also ${rest.charAt(0).toLowerCase()}${rest.slice(1)}`) : dayDetail(d, stats, ''), pri: 90 });
    }
  }

  const sw = theSwitch(byId, year);
  if (sw) cand.push({ kind: 'switch', title: 'The Switch', start: sw.start, end: sw.end, days: sw.end - sw.start + 1, detail: sw.detail, pri: 85 });

  const quiet = quietRun(composite, covered, lanes.length);
  if (quiet) cand.push({ kind: 'quiet', title: quiet.len >= 14 ? 'The Quiet Weeks' : 'The Quiet Week', start: quiet.start, end: quiet.end, days: quiet.len, detail: `${plural(quiet.len, 'day')} at under a quarter of your usual pace, across every app.`, pri: 70 });

  const eras: Era[] = [];
  for (const st of stats) {
    const list = [...labelEras(st, me).slice(0, 2), ...seasons(st).slice(0, 1)];
    eras.push(...list);
  }
  eras.sort((a, b) => b.strength - a.strength);
  const overlap = (x: Era, y: Era) => Math.max(0, Math.min(x.end, y.end) - Math.max(x.start, y.start) + 1) / Math.min(x.end - x.start + 1, y.end - y.start + 1);
  for (let i = eras.length - 1; i >= 0; i--) {
    const e = eras[i];
    if (e.type === 'season' && eras.some(o => o !== e && o.type === 'label' && o.st === e.st && overlap(o, e) > 0.5)) eras.splice(i, 1);
  }
  const perLane = new Map<string, number>();
  for (const e of eras) {
    const used = perLane.get(e.st.src.id) ?? 0;
    if (used >= 2) continue;
    const t = eraTrack(e, year, me);
    if (!t || cand.some(c => c.title === t.title)) continue;
    perLane.set(e.st.src.id, used + 1);
    cand.push({ ...t, lane: e.st.src.id, pri: 50 + Math.min(30, e.strength * 4) });
  }

  const picked = cand.sort((a, b) => b.pri - a.pri).slice(0, 12).sort((a, b) => a.start - b.start || a.end - b.end);
  const mid = dayIndex(Date.UTC(year, 6, 1), year);
  const tracks: Track[] = picked.map((c, i) => {
    const { pri, ...rest } = c;
    return { ...rest, n: i + 1, side: c.start < mid ? 'A' : 'B' };
  });

  // ---------- findings across sources ----------
  const insights = findings(stats, lanes, inp, me, year, sw);
  const recalledN = (inp.recall?.projects.length ?? 0) + (inp.recall?.places.length ?? 0) + (inp.recall?.milestones.length ?? 0);
  const sticker = insights[0]?.short ?? (lanes.length ? `${N(lanes.reduce((a, l) => a + l.n, 0))} things on record` : recalledN ? `${recalledN} things your AI remembered` : 'Sketched from memory');

  // ---------- people ----------
  const people = peopleOf(stats, me);
  const partner = people.find(p => p.where.length >= 2);

  // ---------- the year's type ----------
  const traits = typeOf(stats, places, composite, covered, year);
  if (!stats.length && !(traits[0].key === 'away' && traits[0].score >= 1)) {
    for (let i = traits.length - 1; i >= 0; i--) if (traits[i].key === 'day') traits.splice(i, 1);
    traits.unshift({ key: 'memory', title: 'From Memory', score: 2, line: 'Pressed from what you and your AI remember. Add an export and its ring gets counted.' });
  }
  const arche = traits[0];
  const palette = PALETTES[arche.key] ?? PALETTES.day;
  lanes.forEach((l, i) => { l.color = palette.rings[i % palette.rings.length]; });

  // ---------- numbers and notes ----------
  const total = stats.reduce((a, s) => a + s.n, 0);
  let anyDays = 0;
  for (let d = 0; d < D; d++) if (lanes.some(l => l.days[d] > 0)) anyDays++;
  const late = lateNights(stats);
  const numbers: { big: string; label: string }[] = [];
  if (total) numbers.push({ big: N(total), label: 'things on record' });
  if (anyDays) numbers.push({ big: N(anyDays), label: `days with something on record` });
  const byKind = (k: string[]) => stats.filter(s => k.includes(s.src.kind)).reduce((a, s) => a + s.n, 0);
  const sent = stats.filter(s => s.src.kind === 'whatsapp').reduce((a, s) => a + s.mine, 0);
  if (sent) numbers.push({ big: N(sent), label: 'WhatsApp messages sent' });
  else if (byKind(['whatsapp'])) numbers.push({ big: N(byKind(['whatsapp'])), label: 'WhatsApp messages' });
  if (byKind(['chatgpt', 'claude'])) numbers.push({ big: N(byKind(['chatgpt', 'claude'])), label: 'prompts to AI' });
  const cal = stats.find(s => s.src.kind === 'calendar');
  if (cal) numbers.push({ big: N(cal.value), label: 'hours in meetings' });
  const nf = stats.find(s => s.src.kind === 'netflix');
  if (nf) numbers.push({ big: N(nf.n), label: 'Netflix titles' });
  const sp = stats.find(s => s.src.kind === 'spotify');
  if (sp) numbers.push({ big: N(sp.value), label: 'minutes on Spotify' });
  if (late >= 5) numbers.push({ big: N(late), label: 'nights past midnight' });
  if (people.length) numbers.push({ big: N(peopleCount(stats, me)), label: 'people in your messages and meetings' });

  const bank = stats.filter(s => s.src.kind === 'bank');
  const subs = bank.flatMap(b => subscriptions(b.ev));

  const liner: string[] = [];
  for (const st of stats) {
    const s = st.src;
    liner.push(`${s.kind === 'whatsapp' ? `WhatsApp, ${s.name}` : s.name}: ${fmtRange(fromIndex(st.c0, year), fromIndex(st.c1, year))}, ${noun(s.kind, st.n)}.`);
    for (const note of s.coverage.notes) liner.push(note);
  }
  if (inp.recall) liner.push('Outlined tracks were recalled by your own AI and are not counted.');
  if (inp.typed.length) liner.push('Numbers you typed in from other recaps are marked as typed.');
  liner.push('Counted on this device by fixed rules. Nothing was uploaded.');
  if (inp.sample) liner.unshift('This is a sample record, made from generated files. Nothing in it is about a real person.');

  const credits = stats.length ? `Recorded on ${listJoin(stats.map(s => s.src.kind === 'whatsapp' ? `WhatsApp (${s.src.name})` : s.src.name))}.` : 'Sketched from memory.';
  const catalog = `OR${String(year).slice(2)}-${hash(inp.name + year + stats.map(s => s.src.kind + s.n).join(','))}`;

  return {
    name: inp.name || 'You', year, tz: inp.tz, sample: !!inp.sample, D, me,
    lanes, stats, tracks, insights, sticker, people, partner, arche, traits: traits.slice(1, 3), palette,
    numbers, liner, credits, catalog, composite, covered,
    places, milestones, typed: inp.typed, recall: inp.recall, subs, lateNights: late,
  };

  // ---------- helpers that need the year ----------
  function fmtDayLong(t: number) { const d = new Date(t); return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCDate()}`; }
}

export function listJoin(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`;
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

function sumKinds(stats: Stat[], d: number): Map<string, number> {
  const m = new Map<string, number>();
  for (const st of stats) {
    const k = st.src.kind === 'claude' ? 'chatgpt' : st.src.kind;
    if (st.days[d]) m.set(k, (m.get(k) ?? 0) + st.days[d]);
  }
  return m;
}

function dayDetail(d: number, stats: Stat[], lead: string): string {
  const m = sumKinds(stats, d);
  const order = ['whatsapp', 'chatgpt', 'calendar', 'netflix', 'spotify', 'bank'];
  const parts = order.filter(k => m.get(k)).map(k => noun(k, m.get(k)!));
  if (!parts.length) return lead ? `${lead}nothing on record.` : 'Nothing on record that day.';
  return `${lead}${listJoin(parts.slice(0, 3))}.`;
}

function placeDetail(a: number, b: number, stats: Stat[], place: string): string {
  const parts: { score: number; text: string }[] = [];
  for (const st of stats) {
    if (st.c0 > a || st.c1 < b) continue;
    let inN = 0, outN = 0, outD = 0;
    for (let d = a; d <= b; d++) inN += st.days[d];
    for (let d = st.c0; d <= st.c1; d++) if (d < a || d > b) { outN += st.days[d]; outD++; }
    const inR = inN / (b - a + 1), outR = outN / Math.max(1, outD);
    if (outR * (b - a + 1) < 5) continue;
    const ratio = inR / outR;
    if (inN === 0) parts.push({ score: 4, text: st.src.kind === 'calendar' ? 'Not one meeting.' : `No ${KIND_NOUN[st.src.kind]?.[1] ?? 'activity'} in ${label(st)}.` });
    else if (ratio >= 1.8) parts.push({ score: Math.log2(ratio), text: `${label(st, true)} ran at ${times(ratio)} its usual pace.` });
    else if (ratio <= 0.4) parts.push({ score: Math.log2(1 / ratio), text: `${label(st, true)} fell to ${pct(ratio)} of usual.` });
  }
  parts.sort((x, y) => y.score - x.score);
  if (!parts.length) return `${plural(b - a + 1, 'day')} in ${place}, and your apps carried on as usual.`;
  return parts.slice(0, 2).map(p => p.text).join(' ');
}

function eraTrack(e: Era, year: number, me?: string): Omit<Track, 'n' | 'side'> | null {
  const s = e.st.src, span = e.end - e.start + 1;
  const range = fmtRange(fromIndex(e.start, year), fromIndex(e.end, year));
  const stretch = span <= 10 ? (span <= 7 ? 'Week' : 'Weeks') : span <= 60 ? 'Weeks' : 'Months';
  const after = e.ended ? silence(e) : '';
  if (e.type === 'label') {
    switch (s.kind) {
      case 'netflix': return { kind: 'era', title: e.label, start: e.start, end: e.end, days: span, detail: `${plural(e.n, 'episode')} in ${plural(span, 'day')}.${after}` };
      case 'spotify': return { kind: 'era', title: `${e.label} on Repeat`, start: e.start, end: e.end, days: span, detail: `${plural(e.n, 'play')} in ${plural(span, 'day')}.${after}` };
      case 'calendar': return { kind: 'era', title: e.label === '1:1' ? 'The 1:1 Season' : `${titleCase(e.label)} Season`, start: e.start, end: e.end, days: span, detail: `${plural(e.n, 'meeting')} called ${e.label}, ${range}.${after}` };
      case 'bank': return { kind: 'era', title: `The ${e.label} Era`, start: e.start, end: e.end, days: span, detail: `${plural(e.n, 'visit')} in ${plural(span, 'day')}.${after}` };
      case 'whatsapp': return { kind: 'era', title: `${first(e.label)}'s ${stretch}`, start: e.start, end: e.end, days: span, detail: `${first(e.label)} sent ${pct(e.share)} of ${s.name}'s messages, ${range}.${after}` };
    }
    return null;
  }
  const ratio = times(e.ratio);
  switch (s.kind) {
    case 'whatsapp': return { kind: 'season', title: s.meta.group ? `${s.name} Goes Loud` : `The ${first(s.name)} ${stretch}`, start: e.start, end: e.end, days: span, detail: `${noun('whatsapp', e.n)} in ${plural(span, 'day')}, ${ratio} the usual pace.` };
    case 'chatgpt': case 'claude': return { kind: 'season', title: `Deep in ${s.name}`, start: e.start, end: e.end, days: span, detail: `${noun(s.kind, e.n)} in ${plural(span, 'day')}, ${ratio} your usual pace.` };
    case 'calendar': return { kind: 'season', title: 'Back to Back', start: e.start, end: e.end, days: span, detail: `${noun('calendar', e.n)} in ${plural(span, 'day')}, ${ratio} a usual stretch.` };
    case 'netflix': return { kind: 'season', title: 'Binge Season', start: e.start, end: e.end, days: span, detail: `${noun('netflix', e.n)} in ${plural(span, 'day')}.` };
    case 'spotify': return { kind: 'season', title: 'Loud Weeks', start: e.start, end: e.end, days: span, detail: `${noun('spotify', e.n)} in ${plural(span, 'day')}, ${ratio} usual.` };
    case 'bank': return null;
  }
  return null;
}

function silence(e: Era): string {
  const st = e.st;
  const y0 = Date.UTC(new Date(st.ev[0].t).getUTCFullYear(), 0, 1);
  const hit = new Set<number>();
  for (const x of st.ev) if (x.what === e.label || (x.who ?? []).includes(e.label)) hit.add(Math.floor((x.t - y0) / DAY));
  let d = e.end + 1, n = 0;
  while (d <= st.c1 && !hit.has(d)) { d++; n++; }
  if (d > st.c1 && n >= 14) return ' Then nothing, for the rest of the record.';
  return n >= 14 ? ` Then ${plural(n, 'day')} without it.` : '';
}

const titleCase = (s: string) => s.replace(/\b\p{L}/gu, c => c.toUpperCase());

function theSwitch(byId: Map<string, Stat>, year: number): { start: number; end: number; detail: string; from: string; to: string } | null {
  const a = byId.get('chatgpt'), b = byId.get('claude');
  if (!a || !b) return null;
  const mo = (i: number) => new Date(fromIndex(i, year)).getUTCMonth();
  const m0 = Math.max(mo(a.c0), mo(b.c0));
  const last = Math.min(mo(a.c1), mo(b.c1));
  for (const [x, y] of [[a, b], [b, a]] as [Stat, Stat][]) {
    for (let m = m0 + 1; m <= last - 1; m++) {
      const before = x.months.slice(m0, m).some((v, i) => v > y.months[m0 + i]);
      const after = y.months.slice(m, last + 1).every((v, i) => v >= x.months[m + i]);
      if (before && after && y.months[m] > x.months[m]) {
        const start = dayIndex(Date.UTC(year, m, 1), year);
        const end = dayIndex(Date.UTC(year, m + 1, 0), year);
        return { start, end, from: x.src.name, to: y.src.name, detail: `${y.src.name} passed ${x.src.name} in ${MONTHS_LONG[m]} and stayed ahead: ${N(y.months[m])} prompts against ${N(x.months[m])} that month.` };
      }
    }
  }
  return null;
}

function quietRun(comp: Float64Array, cov: Uint8Array, lanes: number): { start: number; end: number; len: number } | null {
  if (!lanes) return null;
  const need = Math.min(2, lanes);
  const vals: number[] = [];
  for (let d = 0; d < comp.length; d++) if (cov[d] >= need && comp[d] > 0) vals.push(comp[d]);
  if (vals.length < 60) return null;
  const thr = 0.25 * median(vals);
  let best = { start: 0, end: 0, len: 0 }, s = -1;
  for (let d = 0; d <= comp.length; d++) {
    const q = d < comp.length && cov[d] >= need && comp[d] < thr;
    if (q && s < 0) s = d;
    if (!q && s >= 0) { if (d - s > best.len) best = { start: s, end: d - 1, len: d - s }; s = -1; }
  }
  return best.len >= 7 ? best : null;
}

function lateNights(stats: Stat[]): number {
  const days = new Set<number>();
  for (const st of stats) for (const d of st.own.late) days.add(d);
  return days.size;
}

/** How a source is named inside a sentence. */
export function label(st: Stat, cap = false): string {
  const s = st.src;
  let x = s.name;
  if (s.kind === 'whatsapp') x = s.meta.group ? `the ${s.name} group` : `your chat with ${s.name}`;
  else if (s.kind === 'calendar') x = 'the calendar';
  return cap ? x.charAt(0).toUpperCase() + x.slice(1) : x;
}

function peopleCount(stats: Stat[], me?: string): number {
  const s = new Set<string>();
  for (const st of stats) {
    if (st.src.kind === 'whatsapp') {
      if (!st.src.meta.group) s.add(first(st.src.name).toLowerCase());
      for (const [w] of st.src.meta.senders as [string, number][]) if (w !== me) s.add(first(w).toLowerCase());
    }
    if (st.src.kind === 'calendar') for (const e of st.ev) for (const w of e.who ?? []) s.add(first(w).toLowerCase());
  }
  if (me) s.delete(first(me).toLowerCase());
  return s.size;
}

function peopleOf(stats: Stat[], me?: string): Person[] {
  const P = new Map<string, { name: string; score: number; where: Set<string> }>();
  const meKey = me ? first(me).toLowerCase() : '';
  const add = (raw: string, share: number, where: string) => {
    if (!raw || /^\+?[\d\s()-]{6,}$/.test(raw)) return;
    const key = first(raw).toLowerCase();
    if (!key || key === meKey) return;
    const p = P.get(key) ?? { name: first(raw), score: 0, where: new Set<string>() };
    p.score += share; p.where.add(where); P.set(key, p);
  };
  const wa = stats.filter(s => s.src.kind === 'whatsapp');
  const waW = new Map<string, number>();
  for (const st of wa) {
    if (!st.src.meta.group) waW.set(st.src.name, (waW.get(st.src.name) ?? 0) + st.n);
    else for (const [w, n] of st.src.meta.senders as [string, number][]) if (w !== me) waW.set(w, (waW.get(w) ?? 0) + n * 0.3);
  }
  const waT = [...waW.values()].reduce((a, b) => a + b, 0);
  for (const [w, n] of waW) add(w, n / waT, 'WhatsApp');
  const cal = stats.find(s => s.src.kind === 'calendar');
  if (cal) {
    const m = new Map<string, number>();
    for (const e of cal.ev) for (const w of e.who ?? []) m.set(w, (m.get(w) ?? 0) + 1);
    const t = [...m.values()].reduce((a, b) => a + b, 0);
    for (const [w, n] of m) add(w, n / t, 'Calendar');
  }
  return [...P.values()].map(p => ({ name: p.name, score: p.score, where: [...p.where].sort() }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 8);
}

function typeOf(stats: Stat[], places: Place[], comp: Float64Array, cov: Uint8Array, year: number): Trait[] {
  let timed = 0, night = 0, early = 0, all = 0, wkend = 0;
  for (const st of stats) {
    timed += st.timed; night += st.night * st.timed; early += st.early * st.timed;
    all += st.n; wkend += st.weekend * st.n;
  }
  const nightS = timed ? night / timed : 0, earlyS = timed ? early / timed : 0, weekendS = all ? wkend / all : 0;
  const away = places.reduce((a, p) => a + spanDays(parseIso(p.start), parseIso(p.end || p.start)), 0);
  const weeks: number[] = [];
  for (let d = 0; d < comp.length; d++) if (cov[d]) weeks[Math.floor(d / 7)] = (weeks[Math.floor(d / 7)] ?? 0) + comp[d];
  const wk = weeks.filter(x => x !== undefined && x > 0);
  const mean = wk.reduce((a, b) => a + b, 0) / Math.max(1, wk.length);
  const sd = Math.sqrt(wk.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, wk.length));
  const cv = mean ? sd / mean : 0;
  const peak = wk.length ? Math.max(...wk) / Math.max(1e-9, median(wk)) : 0;
  const names = places.map(p => p.name);
  const t: Trait[] = [];
  if (timed >= 200) t.push({ key: 'night', title: 'Night Shift', score: nightS / 0.22, line: `${pct(nightS)} of everything with a time on it happened after 9pm.` });
  if (timed >= 200) t.push({ key: 'early', title: 'Early Light', score: earlyS / 0.18, line: `${pct(earlyS)} of everything with a time on it happened before 9am.` });
  if (away) t.push({ key: 'away', title: names.length > 1 ? 'Elsewhere' : 'Two Cities', score: away / 28, line: `${plural(away, 'day')} away: ${listJoin(names)}.` });
  if (wk.length >= 12) {
    t.push({ key: 'sprint', title: 'Sprints', score: peak / 3.2, line: `Your busiest week ran at ${times(peak)} a typical one.` });
    if (cv > 0) t.push({ key: 'steady', title: 'Steady State', score: 0.18 / cv, line: 'Most weeks looked a lot like the one before.' });
  }
  if (all >= 200) t.push({ key: 'weekend', title: 'Weekend Person', score: weekendS / 0.4, line: `${pct(weekendS)} of it happened on a Saturday or Sunday.` });
  t.sort((a, b) => b.score - a.score);
  if (!t.length || t[0].score < 1) t.unshift({ key: 'day', title: 'Day Shift', score: 1, line: 'Most of it happened in daylight, on weekdays.' });
  return t;
}

function findings(stats: Stat[], lanes: Lane[], inp: Inputs, me: string | undefined, year: number, sw: ReturnType<typeof theSwitch>): Insight[] {
  const out: Insight[] = [];
  const ai = stats.filter(s => s.src.kind === 'chatgpt' || s.src.kind === 'claude');
  const wa = stats.filter(s => s.src.kind === 'whatsapp');

  // 1. More prompts to AI than messages to a person or group, over the stretch both were recorded.
  if (ai.length && wa.length && me) {
    const aiName = listJoin([...ai].sort((x, y) => x.c0 - y.c0).map(a => a.src.name));
    const ranked = wa.map(w => ({ w, mine: w.mine })).filter(x => x.mine > 0).sort((a, b) => b.mine - a.mine);
    for (const { w } of ranked) {
      const a0 = Math.max(w.c0, Math.min(...ai.map(a => a.c0))), a1 = Math.min(w.c1, Math.max(...ai.map(a => a.c1)));
      if (a1 - a0 < 60) continue;
      let p = 0, m = 0;
      for (const a of ai) for (let d = a0; d <= a1; d++) p += a.days[d];
      for (const e of w.ev) { const d = dayIndex(e.t, year); if (e.mine && d >= a0 && d <= a1) m++; }
      if (p > m && m >= 50) {
        const whole = a0 <= Math.min(...stats.map(s => s.c0)) + 7 && a1 >= Math.max(...stats.map(s => s.c1)) - 7;
        out.push({
          key: 'ai-vs-chat', lanes: [...ai.map(a => a.src.id), w.src.id], score: w === ranked[0].w ? 0.95 : 0.8,
          short: `More prompts to ${aiName} than messages to ${w.src.meta.group ? `the ${w.src.name} group` : w.src.name}`,
          text: `You sent ${N(p)} prompts to ${aiName} and ${N(m)} messages to ${w.src.meta.group ? `the ${w.src.name} group` : w.src.name}${whole ? '' : `, ${fmtRange(fromIndex(a0, year), fromIndex(a1, year))}`}.`,
        });
        break;
      }
    }
  }

  // 2. The source that gets your nights, against the one that does not.
  const timed = stats.filter(s => s.own.timed >= 150 && s.src.kind !== 'calendar');
  const ns = (s: Stat) => s.own.night / s.own.timed;
  if (timed.length >= 2) {
    const hi = [...timed].sort((a, b) => ns(b) - ns(a))[0], lo = [...timed].sort((a, b) => ns(a) - ns(b))[0];
    const diff = ns(hi) - ns(lo);
    if (hi !== lo && diff >= 0.12) {
      const nm = (s: Stat) => s.src.kind === 'whatsapp' ? `messages to ${s.src.meta.group ? `the ${s.src.name} group` : s.src.name}` : `${s.src.name} ${s.src.unit}`;
      out.push({ key: 'nights', lanes: [hi.src.id, lo.src.id], score: 0.5 + diff, short: `${hi.src.name} gets your nights`, text: `After 9pm: ${pct(ns(hi))} of your ${nm(hi)}, against ${pct(ns(lo))} of your ${nm(lo)}.` });
    }
  }

  // 3. Coffee on heavy meeting days.
  const cal = stats.find(s => s.src.kind === 'calendar');
  const coffee = stats.find(s => s.src.kind === 'bank' && s.ev.some(e => e.tag === 'coffee'));
  if (cal && coffee) {
    const a0 = Math.max(cal.c0, coffee.c0), a1 = Math.min(cal.c1, coffee.c1);
    const cups = new Set(coffee.ev.filter(e => e.tag === 'coffee').map(e => dayIndex(e.t, year)));
    let heavy = 0, heavyC = 0, light = 0, lightC = 0;
    for (let d = a0; d <= a1; d++) {
      const wd = new Date(fromIndex(d, year)).getUTCDay();
      if (wd === 0 || wd === 6) continue;
      if (cal.days[d] >= 4) { heavy++; if (cups.has(d)) heavyC++; } else { light++; if (cups.has(d)) lightC++; }
    }
    const ph = heavy ? heavyC / heavy : 0, pl = light ? lightC / light : 0;
    if (heavy >= 10 && light >= 10 && ph >= 1.5 * pl && ph - pl >= 0.15) {
      out.push({ key: 'coffee', lanes: [cal.src.id, coffee.src.id], score: 0.7, short: 'Meeting days are coffee days', text: `On weekdays with 4 or more meetings you bought coffee ${pct(ph)} of the time. On lighter weekdays, ${pct(pl)}.` });
    }
  }

  // 4. A trip that changed what you did.
  for (const p of inp.places) {
    const a = Math.max(0, dayIndex(parseIso(p.start), year)), b = Math.max(a, dayIndex(parseIso(p.end || p.start), year));
    let best: { s: Stat; r: number; inN: number } | null = null;
    for (const st of stats) {
      if (st.c0 > a || st.c1 < b) continue;
      let inN = 0, outN = 0, outD = 0;
      for (let d = a; d <= b; d++) inN += st.days[d];
      for (let d = st.c0; d <= st.c1; d++) if (d < a || d > b) { outN += st.days[d]; outD++; }
      const outR = outN / Math.max(1, outD);
      if (outR < 0.5) continue;
      const r = (inN / (b - a + 1)) / outR;
      if (!best || Math.abs(Math.log(r + 0.05)) > Math.abs(Math.log(best.r + 0.05))) best = { s: st, r, inN };
    }
    if (best && (best.r >= 1.8 || best.r <= 0.3)) {
      const nm = label(best.s);
      const text = best.inN === 0 ? `${p.name}: ${plural(b - a + 1, 'day')} and not one ${KIND_NOUN[best.s.src.kind]?.[0] ?? 'entry'} in ${nm}.`
        : best.r >= 1.8 ? `In ${p.name}, ${nm} ran at ${times(best.r)} its usual pace.` : `In ${p.name}, ${nm} fell to ${pct(best.r)} of its usual pace.`;
      const short = best.inN === 0 ? `${p.name}: zero ${KIND_NOUN[best.s.src.kind]?.[1] ?? 'entries'}` : best.r >= 1.8 ? `${p.name}: ${times(best.r)} the ${best.s.src.kind === 'whatsapp' ? 'messages' : best.s.src.unit}` : `${p.name} went quiet`;
      out.push({ key: 'trip', lanes: [best.s.src.id], score: 0.6 + Math.min(0.25, Math.abs(Math.log2(best.r + 0.05)) / 12), short, text });
    }
  }

  // 5. The switch from one AI to another.
  if (sw) out.push({ key: 'switch', lanes: ['chatgpt', 'claude'], score: 0.85, short: `${sw.to} took over from ${sw.from}`, text: sw.detail });

  // 6. Opposite months.
  const monthly = stats.filter(s => (new Date(fromIndex(s.c1, year)).getUTCMonth() - new Date(fromIndex(s.c0, year)).getUTCMonth()) >= 5);
  let opp: Insight | null = null;
  for (const x of monthly) for (const y of monthly) {
    if (x === y) continue;
    const m0 = Math.max(new Date(fromIndex(x.c0, year)).getUTCMonth(), new Date(fromIndex(y.c0, year)).getUTCMonth());
    const m1 = Math.min(new Date(fromIndex(x.c1, year)).getUTCMonth(), new Date(fromIndex(y.c1, year)).getUTCMonth());
    if (m1 - m0 < 5) continue;
    const xs = x.months.slice(m0, m1 + 1), ys = y.months.slice(m0, m1 + 1);
    const mx = xs.indexOf(Math.max(...xs));
    const ymin = Math.min(...ys);
    if (ys[mx] === ymin && Math.max(...xs) >= 2 * median(xs) && median(ys) >= 4 * Math.max(1, ymin)) {
      const m = m0 + mx;
      const cand: Insight = { key: 'opposite', lanes: [x.src.id, y.src.id], score: 0.62, short: `${MONTHS_LONG[m]}: all ${x.src.name}, no ${y.src.name}`, text: `${MONTHS_LONG[m]} was your busiest month on ${x.src.name} (${noun(x.src.kind, xs[mx])}) and your quietest on ${y.src.name} (${noun(y.src.kind, ys[mx])}).` };
      if (!opp) opp = cand;
    }
  }
  if (opp) out.push(opp);

  // 7. Nights past midnight.
  const late = lateNights(stats);
  if (late >= 20) {
    const by = [...stats].sort((a, b) => b.own.late.size - a.own.late.size)[0];
    out.push({ key: 'late', lanes: [by.src.id], score: 0.45 + Math.min(0.2, late / 500), short: `Up past 1am on ${N(late)} nights`, text: `You were up past 1am on ${N(late)} nights, most often in ${label(by)}.` });
  }

  // 8. Subscriptions found in a statement.
  const subs = stats.filter(s => s.src.kind === 'bank').flatMap(b => subscriptions(b.ev));
  if (subs.length >= 3) {
    const monthlyTotal = subs.reduce((a, s) => a + s.amount, 0);
    const names = subs.map(s => s.name);
    out.push({ key: 'subs', lanes: [], score: 0.5, short: `${subs.length} subscriptions, every month`, text: `${plural(subs.length, 'subscription')} charged monthly, about ${Math.round(monthlyTotal)} a month: ${names.length > 4 ? `${names.slice(0, 4).join(', ')} and ${names.length - 4} more` : listJoin(names)}.` });
  }
  const bk = stats.filter(s => s.src.kind === 'bank');
  const paid = (re: RegExp) => new Set(bk.flatMap(b => b.ev.filter(e => re.test(e.what ?? '')).map(e => new Date(e.t).getUTCMonth())));
  const g = paid(/^ChatGPT$/), c = paid(/^Claude$/);
  const both = [...g].filter(m => c.has(m)).length;
  if (both >= 2) out.push({ key: 'two-ais', lanes: [], score: 0.72, short: `Paid for two AIs for ${both} months`, text: `You paid for both ChatGPT and Claude for ${plural(both, 'month')}.` });

  out.sort((a, b) => b.score - a.score);
  return out.filter((x, i) => x.key !== 'trip' || out.findIndex(y => y.key === 'trip') === i);
}
