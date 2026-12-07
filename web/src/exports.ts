// Everything that leaves the page as a file: images, the time capsule, the record file, text for your own AI.
// In the published page a file goes through the viewer's save prompt; in the offline file, through a plain download.

import type { Rec } from '../../engine/src/record';
import { fromIndex, fmtRange } from '../../engine/src/time';
import { fontCSS } from './fonts';

let dl: any = undefined;
export async function downloadsApi(): Promise<any> {
  if (dl !== undefined) return dl;
  const c = (window as any).claude;
  dl = c && typeof c.use === 'function' ? await c.use('downloads').catch(() => null) : null;
  return dl;
}

/** Save a file. Returns a short sentence for the status line. */
export async function save(filename: string, data: Blob | string): Promise<string> {
  const api = await downloadsApi();
  if (api) {
    try { await api.save({ filename, data }); return `Saved ${filename}.`; }
    catch (e: any) {
      if (e?.code === 'declined') return 'Not saved.';
      if (e?.code === 'host_unavailable') return 'This app cannot save files. Open the page in a browser to save it.';
      return `Could not save ${filename} here.`;
    }
  }
  if ((window as any).claude) return 'Saving files is not available in this view. Use the offline file, linked at the bottom of the page.';
  const blob = typeof data === 'string' ? new Blob([data], { type: 'text/plain' }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return `Downloaded ${filename}.`;
}

/** Rasterise one of our SVG strings at a given pixel size, fonts included. */
export async function png(svg: string, w: number, h: number): Promise<Blob> {
  const withFont = svg.replace(/^<svg([^>]*)>/, (_m, a) => `<svg${a.replace(/\swidth="[^"]*"|\sheight="[^"]*"/g, '')} width="${w}" height="${h}"><defs><style>${fontCSS()}</style></defs>`);
  const url = URL.createObjectURL(new Blob([withFont], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    await new Promise(r => setTimeout(r, 60));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('No image'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'record';
export const fileBase = (rec: Rec) => `${slug(rec.name)}-${rec.year}-on-record`;

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
function fold(line: string): string {
  const out: string[] = [];
  let s = line;
  while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); }
  out.push(s);
  return out.join('\r\n');
}

/** An all-day event on Dec 1 next year that reopens this record. */
export function capsule(rec: Rec): string {
  const y = rec.year + 1;
  const tracks = rec.tracks.slice(0, 6).map(t => `${t.n}. ${t.title} (${fmtRange(fromIndex(t.start, rec.year), fromIndex(t.end, rec.year))})`).join('\n');
  const desc = `Your ${rec.year} record: ${rec.arche.title}. ${rec.arche.line}\n\n${tracks}\n\n${rec.sticker}.\n\nTo compare: export the same apps again, then drop this year's files together with ${fileBase(rec)}.json into On Record.`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//On Record//Time capsule//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${rec.catalog}-${y}@onrecord`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${y}1201`, `DTEND;VALUE=DATE:${y}1202`,
    fold(`SUMMARY:${icsText(`Open your ${rec.year} record (${rec.arche.title})`)}`), fold(`DESCRIPTION:${icsText(desc)}`),
    'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Open your record', 'TRIGGER:PT9H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

/** The record as data: daily counts per app and the assembled year. No message text; names only if asked. */
export function recordFile(rec: Rec, withNames: boolean): string {
  const r = withNames ? rec : redact(rec);
  return JSON.stringify({
    onrecord: 1, made: new Date().toISOString().slice(0, 10), name: rec.name, year: rec.year, tz: rec.tz, catalog: rec.catalog,
    type: { title: r.arche.title, line: r.arche.line, traits: r.traits.map(t => t.title) },
    apps: r.lanes.map(l => ({ kind: l.kind, name: l.name, unit: l.unit, total: l.n, from: fromIndex(l.c0, rec.year), to: fromIndex(l.c1, rec.year), days: Array.from(l.days) })).map(a => ({ ...a, from: new Date(a.from).toISOString().slice(0, 10), to: new Date(a.to).toISOString().slice(0, 10) })),
    tracks: r.tracks.map(t => ({ n: t.n, side: t.side, title: t.title, from: new Date(fromIndex(t.start, rec.year)).toISOString().slice(0, 10), to: new Date(fromIndex(t.end, rec.year)).toISOString().slice(0, 10), detail: t.detail, recalled: !!t.outline })),
    findings: r.insights.map(i => i.text),
    numbers: r.numbers, people: withNames ? rec.people.map(p => p.name) : [],
    places: rec.places, milestones: rec.milestones, typed: rec.typed, notes: rec.liner,
  }, null, 1);
}

/** Counted facts, ready to paste into your own AI so the post it writes uses real numbers. */
export function factsForAI(rec: Rec, withNames: boolean): string {
  const r = withNames ? rec : redact(rec);
  const lines = [
    `Here are counted facts about my ${rec.year}, taken from my own app exports by a tool that only counts. Write a short year-in-review post in my voice for LinkedIn. Use only these facts and numbers. Do not add any number, event or feeling that is not listed. Keep it under 180 words, no hashtags, no emoji.`,
    '',
    `My year's type: ${r.arche.title}. ${r.arche.line}`,
    ...r.traits.map(t => `Also: ${t.title}. ${t.line}`),
    '', 'Tracks, in order:',
    ...r.tracks.map(t => `${t.n}. ${t.title}, ${fmtRange(fromIndex(t.start, rec.year), fromIndex(t.end, rec.year))}: ${t.detail}`),
    '', 'Across apps:', ...r.insights.slice(0, 5).map(i => `- ${i.text}`),
    '', 'Numbers:', ...r.numbers.map(n => `- ${n.big} ${n.label}`),
    ...(rec.typed.length ? ['', 'Typed in from other recaps:', ...rec.typed.map(t => `- ${t.label}: ${t.value}${t.from ? ` (${t.from})` : ''}`)] : []),
    '', `What it could not see: ${r.liner.filter(l => /only|not|starts|could/i.test(l)).slice(0, 4).join(' ') || 'nothing noted.'}`,
  ];
  return lines.join('\n');
}

/** Replace other people's names with initials, for anything that leaves the device as an image or file. */
export function redact(rec: Rec): Rec {
  const names = new Set<string>();
  for (const p of rec.people) names.add(p.name);
  for (const l of rec.lanes) if (l.kind === 'whatsapp' && !(rec.stats.find(s => s.src.id === l.id)?.src.meta.group)) names.add(l.name.split(/\s+/)[0]);
  if (rec.me) names.delete(rec.me.split(/\s+/)[0]);
  const list = [...names].filter(n => n.length > 1).sort((a, b) => b.length - a.length);
  if (!list.length) return rec;
  const re = new RegExp(`\\b(${list.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'g');
  const r = (s: string) => s.replace(re, m => `${m[0]}.`);
  return {
    ...rec,
    tracks: rec.tracks.map(t => ({ ...t, title: r(t.title), detail: r(t.detail) })),
    insights: rec.insights.map(i => ({ ...i, text: r(i.text), short: r(i.short) })),
    sticker: r(rec.sticker),
    people: rec.people.map(p => ({ ...p, name: `${p.name[0]}.` })),
    partner: rec.partner ? { ...rec.partner, name: `${rec.partner.name[0]}.` } : undefined,
    lanes: rec.lanes.map(l => ({ ...l, name: r(l.name) })),
    liner: rec.liner.map(r),
    credits: r(rec.credits),
  };
}
