// Every picture is an SVG string drawn from the record: the cover, the disc, story cards, the back cover, the poster.
// The same strings are shown on screen and rasterised for export, so what you see is what you download.

import type { Rec, Track, Lane } from '../../engine/src/record';
import { MONTHS, WEEKDAYS, fromIndex, fmtRange } from '../../engine/src/time';

export type W = 'xc' | 'c' | 'n' | 'x';
const STRETCH: Record<W, string> = { xc: '62.5%', c: '75%', n: '100%', x: '125%' };
const CSTR: Record<W, string> = { xc: 'extra-condensed', c: 'condensed', n: 'normal', x: 'expanded' };
export interface F { w: W; wt: number; size: number; it?: boolean; ls?: number }

let ctx: CanvasRenderingContext2D | null = null;
export function measure(text: string, f: F): number {
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  const c = ctx!;
  c.font = `${f.it ? 'italic ' : ''}${f.wt} ${f.size}px Archivo`;
  (c as any).fontStretch = CSTR[f.w];
  return c.measureText(text).width + (f.ls ?? 0) * f.size * Math.max(0, text.length - 1);
}

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function t(x: number, y: number, s: string, f: F, fill: string, anchor: 'start' | 'middle' | 'end' = 'start', extra = ''): string {
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="Archivo" font-weight="${f.wt}" font-size="${f.size}" style="font-stretch:${STRETCH[f.w]}${f.ls ? `;letter-spacing:${f.ls}em` : ''}"${f.it ? ' font-style="italic"' : ''} fill="${fill}" text-anchor="${anchor}" ${extra}>${esc(s)}</text>`;
}

/** Break text into lines that fit `max`. */
export function wrap(s: string, f: F, max: number): string[] {
  const words = s.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (measure(next, f) <= max || !cur) cur = next;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** The largest size from `sizes` at which `s` fits `max` in at most `lines` lines. */
export function fit(s: string, f: F, max: number, lines: number, sizes: number[]): { size: number; lines: string[] } {
  for (const size of sizes) {
    const g = { ...f, size };
    if (!s.split(/\s+/).every(w => measure(w, g) <= max)) continue;
    const ls = wrap(s, g, max);
    if (ls.length <= lines) return { size, lines: ls };
  }
  const size = sizes[sizes.length - 1];
  return { size, lines: wrap(s, { ...f, size }, max).slice(0, lines) };
}

const VINYL = '#0F0F11', GROOVE = '#202024', RIM = '#2A2A2F', GAP = '#3A3A40';

export interface DiscOpts {
  cx: number; cy: number; r: number;
  rot?: number;                 // degrees; 0 puts Jan 1 at twelve o'clock
  hi?: { start: number; end: number; color: string } | null;
  marks?: boolean;              // track numbers on the rim
  months?: boolean;
  label?: 'cover' | 'plain' | 'none';
  id?: string;
  data?: boolean;               // false draws the blank lacquer: grooves and label, no marks
}

const pol = (cx: number, cy: number, r: number, a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];

/** The highlight over one stretch of days, in the disc's own (unrotated) frame. */
export function wedge(rec: Rec, o: { cx: number; cy: number; r: number }, start: number, end: number, color: string): string {
  const rOut = o.r * 0.93, rIn = o.r * (rec.lanes.length ? 0.4 : 0.6);
  const ang = (d: number) => (2 * Math.PI * d) / rec.D;
  const a0 = ang(start), a1 = ang(end + 1);
  const [x0, y0] = pol(o.cx, o.cy, rIn - 4, a0), [x1, y1] = pol(o.cx, o.cy, rOut + 6, a0), [x2, y2] = pol(o.cx, o.cy, rOut + 6, a1), [x3, y3] = pol(o.cx, o.cy, rIn - 4, a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `<path d="M${x0} ${y0}L${x1} ${y1}A${rOut + 6} ${rOut + 6} 0 ${large} 1 ${x2} ${y2}L${x3} ${y3}A${rIn - 4} ${rIn - 4} 0 ${large} 0 ${x0} ${y0}Z" fill="#FFFFFF" fill-opacity="0.14" stroke="${color}" stroke-width="${Math.max(2, o.r * 0.006).toFixed(1)}"/>`;
}

/** The sleeve on its own (no printed disc), for the record-out-of-its-sleeve picture. */
export function sleeve(rec: Rec, x: number, y: number, size: number): string {
  const p = rec.palette, k = size / 1080;
  let s = `<g transform="translate(${x} ${y}) scale(${k})"><rect width="1080" height="1080" fill="${p.sleeve}"/>`;
  s += `<rect width="1080" height="1080" fill="none" stroke="#000" stroke-opacity="0.12" stroke-width="2"/>`;
  s += sticker(rec, 210, 220, 140, -11);
  const title = fit(rec.arche.title.toUpperCase(), { w: 'x', wt: 850, size: 10 }, 952, 2, [150, 132, 118, 104, 92]);
  title.lines.forEach((ln, i) => { s += t(64, 1000 - (title.lines.length - 1 - i) * title.size * 0.98 - 50, ln, { w: 'x', wt: 850, size: title.size, ls: -0.015 }, p.ink); });
  s += t(64, 1020, `${rec.name}, ${rec.year}`, { w: 'n', wt: 600, size: 30 }, p.ink);
  s += t(1016, 1020, rec.catalog, { w: 'c', wt: 650, size: 26, ls: 0.06 }, p.ink, 'end');
  if (rec.sample) s += t(1016, 72, 'SAMPLE RECORD', { w: 'c', wt: 700, size: 24, ls: 0.14 }, p.ink, 'end', 'opacity="0.8"');
  return s + '</g>';
}

/** The year pressed as a record: one ring per source, one groove mark per day, blank where nothing was recorded. */
export function disc(rec: Rec, o: DiscOpts): string {
  const { cx, cy, r } = o;
  const D = rec.D;
  const lanes = rec.lanes;
  const rOut = r * 0.93, rIn = r * (lanes.length ? 0.4 : 0.6);
  const band = lanes.length ? (rOut - rIn) / lanes.length : 0;
  const ang = (d: number) => (2 * Math.PI * d) / D;
  let g = `<g${o.id ? ` id="${o.id}"` : ''} transform="rotate(${(o.rot ?? 0).toFixed(2)} ${cx} ${cy})">`;
  g += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${VINYL}"/>`;
  g += `<circle cx="${cx}" cy="${cy}" r="${r - 1.5}" fill="none" stroke="${RIM}" stroke-width="3"/>`;
  for (let k = 0; k <= 5; k++) g += `<circle cx="${cx}" cy="${cy}" r="${(rOut + (r - rOut) * (k / 6)).toFixed(1)}" fill="none" stroke="${GROOVE}" stroke-width="0.8"/>`;

  lanes.forEach((l: Lane, i) => {
    const r0 = rOut - band * (i + 1), h = band * 0.86, base = r0 + band * 0.07;
    g += `<circle cx="${cx}" cy="${cy}" r="${(r0 + band * 0.035).toFixed(1)}" fill="none" stroke="${GROOVE}" stroke-width="0.8"/>`;
    const sw = Math.max(0.6, ((2 * Math.PI * (base + h / 2)) / D) * 0.46);
    if (o.data === false) return;
    let path = '';
    for (let d = l.c0; d <= l.c1; d++) {
      const v = l.norm[d];
      if (v <= 0) continue;
      const a = ang(d + 0.5);
      const [x0, y0] = pol(cx, cy, base, a), [x1, y1] = pol(cx, cy, base + Math.max(h * 0.1, h * Math.pow(v, 0.85)), a);
      path += `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
    }
    g += `<path d="${path}" stroke="${l.color}" stroke-width="${sw.toFixed(2)}" stroke-linecap="butt" fill="none"/>`;
    // the days this source did not record
    const gaps: [number, number][] = [];
    if (l.c0 > 0) gaps.push([0, l.c0 - 1]);
    if (l.c1 < D - 1) gaps.push([l.c1 + 1, D - 1]);
    for (const [a, b] of gaps) {
      const rm = base + h * 0.06;
      const [x0, y0] = pol(cx, cy, rm, ang(a)), [x1, y1] = pol(cx, cy, rm, ang(b + 1));
      const large = b - a + 1 > D / 2 ? 1 : 0;
      g += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}A${rm.toFixed(1)} ${rm.toFixed(1)} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" stroke="${GAP}" stroke-width="${Math.max(1, sw * 0.9).toFixed(1)}" stroke-dasharray="1 ${Math.max(3, sw * 2.6).toFixed(1)}" fill="none"/>`;
    }
  });

  if (!lanes.length && o.data !== false) {
    // Nothing counted yet: draw what was typed (solid) and what your AI recalled (dashed), one groove each.
    const list = rec.tracks.slice(0, 8);
    const bw = (rOut - rIn) / Math.max(4, list.length);
    list.forEach((tr, i) => {
      const rr = rOut - bw * (i + 0.5), col = tr.outline ? rec.palette.label : rec.palette.sticker;
      g += `<circle cx="${cx}" cy="${cy}" r="${rr.toFixed(1)}" fill="none" stroke="${GROOVE}" stroke-width="${(bw * 0.5).toFixed(1)}"/>`;
      if (tr.days <= 1) {
        const [x, y] = pol(cx, cy, rr, ang(tr.start + 0.5));
        g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(bw * 0.28).toFixed(1)}" fill="${tr.outline ? 'none' : col}" stroke="${col}" stroke-width="${Math.max(1.5, r * 0.004).toFixed(1)}"/>`;
      } else {
        const [x0, y0] = pol(cx, cy, rr, ang(tr.start)), [x1, y1] = pol(cx, cy, rr, ang(tr.end + 1));
        const large = tr.end - tr.start + 1 > D / 2 ? 1 : 0;
        g += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}A${rr.toFixed(1)} ${rr.toFixed(1)} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none" stroke="${col}" stroke-width="${(bw * 0.42).toFixed(1)}" stroke-linecap="round"${tr.outline ? ` stroke-dasharray="${(bw * 0.25).toFixed(1)} ${(bw * 0.35).toFixed(1)}"` : ''}/>`;
      }
    });
  }

  if (o.hi) {
    const a0 = ang(o.hi.start), a1 = ang(o.hi.end + 1);
    const [x0, y0] = pol(cx, cy, rIn - 4, a0), [x1, y1] = pol(cx, cy, rOut + 6, a0), [x2, y2] = pol(cx, cy, rOut + 6, a1), [x3, y3] = pol(cx, cy, rIn - 4, a1);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    g += `<path d="M${x0} ${y0}L${x1} ${y1}A${rOut + 6} ${rOut + 6} 0 ${large} 1 ${x2} ${y2}L${x3} ${y3}A${rIn - 4} ${rIn - 4} 0 ${large} 0 ${x0} ${y0}Z" fill="#FFFFFF" fill-opacity="0.13" stroke="${o.hi.color}" stroke-width="${Math.max(2, r * 0.006).toFixed(1)}"/>`;
  }

  if (o.months) {
    for (let m = 0; m < 12; m++) {
      const d = Math.round((Date.UTC(rec.year, m, 1) - Date.UTC(rec.year, 0, 1)) / 864e5);
      const a = ang(d);
      const [x0, y0] = pol(cx, cy, rOut + (r - rOut) * 0.15, a), [x1, y1] = pol(cx, cy, r * 0.985, a);
      g += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="#55555C" stroke-width="${Math.max(1, r * 0.003).toFixed(1)}"/>`;
      const [tx, ty] = pol(cx, cy, (rOut + r) / 2 + r * 0.004, ang(d + 15));
      const deg = ((d + 15) / D) * 360 + (o.rot ?? 0);
      const flip = (((deg % 360) + 360) % 360) > 95 && (((deg % 360) + 360) % 360) < 265 ? 180 : 0;
      g += `<g transform="rotate(${(((d + 15) / D) * 360 + flip).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)})">${t(tx, ty + r * 0.011, MONTHS[m].toUpperCase(), { w: 'c', wt: 600, size: Math.max(8, r * 0.03), ls: 0.12 }, '#74747C', 'middle')}</g>`;
    }
  }

  if (o.marks) {
    for (const tr of rec.tracks) {
      const a = ang(tr.start + 0.5);
      const [x, y] = pol(cx, cy, (rOut + r) / 2, a);
      g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r * 0.028).toFixed(1)}" fill="${rec.palette.label}"/>`;
      const deg = ((tr.start + 0.5) / D) * 360, abs = (((deg + (o.rot ?? 0)) % 360) + 360) % 360;
      g += `<g transform="rotate(${(deg + (abs > 95 && abs < 265 ? 180 : 0)).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})">${t(x, y + r * 0.012, String(tr.n), { w: 'c', wt: 800, size: r * 0.034 }, '#111', 'middle')}</g>`;
    }
  }

  const lr = r * 0.33;
  if (o.label !== 'none') {
    g += `<circle cx="${cx}" cy="${cy}" r="${lr}" fill="${rec.palette.label}"/>`;
    g += `<circle cx="${cx}" cy="${cy}" r="${lr * 0.93}" fill="none" stroke="#000" stroke-opacity="0.14" stroke-width="1"/>`;
    g += `<g transform="rotate(${(-(o.rot ?? 0)).toFixed(2)} ${cx} ${cy})">`;
    if (o.label === 'cover') {
      g += t(cx, cy - lr * 0.5, 'ON RECORD', { w: 'x', wt: 800, size: lr * 0.12, ls: 0.08 }, '#111', 'middle');
      g += t(cx, cy - lr * 0.32, rec.catalog, { w: 'c', wt: 600, size: lr * 0.1, ls: 0.06 }, '#111', 'middle');
      const name = fit(rec.name, { w: 'x', wt: 800, size: 10 }, lr * 1.3, 1, [lr * 0.2, lr * 0.17, lr * 0.14, lr * 0.11]);
      g += t(cx, cy + lr * 0.42, name.lines[0], { w: 'x', wt: 800, size: name.size }, '#111', 'middle');
      g += t(cx, cy + lr * 0.62, String(rec.year), { w: 'c', wt: 600, size: lr * 0.12, ls: 0.1 }, '#111', 'middle');
    } else {
      g += t(cx, cy - lr * 0.42, String(rec.year), { w: 'x', wt: 800, size: lr * 0.16 }, '#111', 'middle');
      g += t(cx, cy + lr * 0.58, rec.catalog, { w: 'c', wt: 600, size: lr * 0.1, ls: 0.06 }, '#111', 'middle');
    }
    g += `</g>`;
    g += `<circle cx="${cx}" cy="${cy}" r="${(r * 0.022).toFixed(1)}" fill="${o.label === 'cover' ? rec.palette.sleeve : '#E9E7E1'}"/>`;
  }
  g += `</g>`;
  return g;
}

/** A round hype sticker, the kind printed on shrink wrap. */
function sticker(rec: Rec, cx: number, cy: number, r: number, rot: number): string {
  const p = rec.palette;
  const f: F = { w: 'c', wt: 800, size: 10 };
  const res = fit(rec.sticker, f, r * 1.42, 5, [r * 0.26, r * 0.23, r * 0.2, r * 0.18, r * 0.16, r * 0.145]);
  const lh = res.size * 1.02;
  let s = `<g transform="rotate(${rot} ${cx} ${cy})"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${p.sticker}"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${r * 0.92}" fill="none" stroke="${p.stickerInk}" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="2 5"/>`;
  const y0 = cy - ((res.lines.length - 1) * lh) / 2 + res.size * 0.34;
  res.lines.forEach((ln, i) => { s += t(cx, y0 + i * lh, ln, { ...f, size: res.size }, p.stickerInk, 'middle'); });
  return s + '</g>';
}

export function cover(rec: Rec, size = 1080): string {
  const p = rec.palette;
  const S = size / 1080;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="${size}" height="${size}">`;
  s += `<rect width="1080" height="1080" fill="${p.sleeve}"/>`;
  s += disc(rec, { cx: 600, cy: 468, r: 404, months: true, marks: true, label: 'cover' });
  s += sticker(rec, 196, 206, 128, -11);
  const title = fit(rec.arche.title.toUpperCase(), { w: 'x', wt: 850, size: 10 }, 952, 1, [104, 96, 88, 80, 72, 64]);
  s += t(64, 1000, title.lines[0], { w: 'x', wt: 850, size: title.size, ls: -0.01 }, p.ink);
  s += t(64, 1036, `${rec.name}, ${rec.year}`, { w: 'n', wt: 600, size: 26 }, p.ink);
  const side = `${rec.tracks.length} tracks, ${rec.lanes.length ? `recorded on ${rec.lanes.length} ${rec.lanes.length === 1 ? 'app' : 'apps'}` : 'sketched from memory'}`;
  s += t(1016, 1036, side, { w: 'c', wt: 600, size: 22, ls: 0.02 }, p.ink, 'end');
  if (rec.sample) s += t(1016, 64, 'SAMPLE RECORD', { w: 'c', wt: 700, size: 20, ls: 0.14 }, p.ink, 'end', 'opacity="0.8"');
  void S;
  return s + '</svg>';
}

/** Rotation that brings day `d` to twelve o'clock. */
export const rotFor = (rec: Rec, d: number) => -(360 * (d + 0.5)) / rec.D;

export interface Card { key: string; kind: string; title: string; track?: Track }

export function cards(rec: Rec): Card[] {
  const out: Card[] = [{ key: 'cover', kind: 'cover', title: 'Cover' }];
  if (rec.lanes.length) out.push({ key: 'recorded', kind: 'recorded', title: 'Recorded on' });
  let side = '';
  for (const tr of rec.tracks) {
    if (tr.side !== side) { side = tr.side; }
    out.push({ key: 'track' + tr.n, kind: 'track', title: tr.title, track: tr });
  }
  if (rec.insights.length) out.push({ key: 'liner', kind: 'insights', title: 'Across your apps' });
  if (rec.people.length) out.push({ key: 'people', kind: 'people', title: 'Featuring' });
  out.push({ key: 'type', kind: 'type', title: rec.arche.title });
  out.push({ key: 'notes', kind: 'notes', title: 'Liner notes' });
  out.push({ key: 'back', kind: 'back', title: 'Back cover' });
  return out;
}

const DIAL = { cx: 540, cy: 1560, r: 690 };

/** The story frame without the disc's rotation: text block for one card. The disc is drawn by `storyDisc`. */
export function storyText(rec: Rec, c: Card, i: number, total: number): string { return story(rec, c, i, total).svg; }

/** How far the record and needle sink below their resting place so a card's words never run into them. */
export function sinkFor(rec: Rec, c: Card, i: number, total: number): number {
  return Math.round(Math.max(0, Math.min(560, story(rec, c, i, total).bottom + 64 - 770)));
}

function story(rec: Rec, c: Card, i: number, total: number): { svg: string; bottom: number } {
  const p = rec.palette;
  let s = '', bottom = 0;
  // progress
  const pw = (1080 - 96 - (total - 1) * 6) / total;
  for (let k = 0; k < total; k++) s += `<rect x="${(48 + k * (pw + 6)).toFixed(1)}" y="40" width="${pw.toFixed(1)}" height="5" rx="2.5" fill="${p.ink}" fill-opacity="${k <= i ? 0.95 : 0.28}"/>`;
  s += t(48, 104, 'On Record', { w: 'x', wt: 800, size: 26 }, p.ink);
  s += t(1032, 104, `${rec.name}, ${rec.year}`, { w: 'c', wt: 600, size: 26 }, p.ink, 'end');
  const X = 72, MAX = 936;
  const eyebrow = (x: string) => t(X, 236, x, { w: 'c', wt: 650, size: 34, ls: 0.02 }, p.ink, 'start', 'opacity="0.78"');
  const big = (x: string, y = 268, max = 3) => {
    const r = fit(x, { w: 'x', wt: 850, size: 10 }, MAX, max, [132, 118, 104, 92, 80, 70]);
    let o = '';
    r.lines.forEach((ln, k) => { o += t(X - 4, y + r.size * 0.86 + k * r.size * 0.98, ln, { w: 'x', wt: 850, size: r.size, ls: -0.015 }, p.ink); });
    return { svg: o, bottom: y + r.size * 0.86 + (r.lines.length - 1) * r.size * 0.98 };
  };
  const para = (x: string, y: number, size = 40, max = MAX, wt = 450, op = 1) => {
    const f: F = { w: 'n', wt, size };
    let o = '';
    wrap(x, f, max).forEach((ln, k) => { o += t(X, y + k * size * 1.28, ln, f, p.ink, 'start', op < 1 ? `opacity="${op}"` : ''); });
    return { svg: o, bottom: y + (wrap(x, f, max).length - 1) * size * 1.28 };
  };

  if (c.kind === 'track' && c.track) {
    const tr = c.track;
    s += eyebrow(`Side ${tr.side}, track ${tr.n}${tr.outline ? ', recalled' : ''}`);
    const b = big(tr.title);
    s += b.svg;
    const when = tr.days > 1 ? `${fmtRange(fromIndex(tr.start, rec.year), fromIndex(tr.end, rec.year))}, ${tr.days} days` : `${WEEKDAYS[new Date(fromIndex(tr.start, rec.year)).getUTCDay()]}, ${fmtRange(fromIndex(tr.start, rec.year), fromIndex(tr.start, rec.year))}`;
    s += t(X, b.bottom + 74, when, { w: 'c', wt: 650, size: 40, ls: 0.01 }, p.ink);
    const d = para(tr.detail, b.bottom + 150); s += d.svg; bottom = d.bottom + 10;
  } else if (c.kind === 'recorded') {
    s += eyebrow('Recorded on');
    const b = big(`${rec.lanes.length} ${rec.lanes.length === 1 ? 'app' : 'apps'}, ${rec.tracks.length} tracks`, 268, 1);
    s += b.svg;
    s += t(X, b.bottom + 66, 'One ring per app, one mark per day.', { w: 'n', wt: 450, size: 32 }, p.ink, 'start', 'opacity="0.8"');
    // The list has to end above the needle, which rests at y 780.
    let y = b.bottom + 140;
    const room = 740 - y, gap = Math.max(42, Math.min(54, room / Math.max(1, rec.lanes.length - 1)));
    const fits = Math.floor(room / gap) + 1;
    const shown = rec.lanes.length > fits ? rec.lanes.slice(0, fits - 1) : rec.lanes;
    const size = gap < 50 ? 30 : 34;
    for (const l of shown) {
      s += `<rect x="${X}" y="${y - size * 0.66}" width="${size * 0.76}" height="${size * 0.76}" rx="${size * 0.38}" fill="${l.color}"/>`;
      s += t(X + 44, y, l.kind === 'whatsapp' ? `WhatsApp, ${l.name}` : l.name, { w: 'n', wt: 600, size }, p.ink);
      s += t(1008, y, `${l.n.toLocaleString('en-US')} ${l.unit}`, { w: 'c', wt: 600, size: size - 2 }, p.ink, 'end', 'opacity="0.8"');
      bottom = y; y += gap;
    }
    if (shown.length < rec.lanes.length) { s += t(X + 44, y, `and ${rec.lanes.length - shown.length} more`, { w: 'n', wt: 450, size }, p.ink, 'start', 'opacity="0.8"'); bottom = y; }
  } else if (c.kind === 'insights') {
    s += eyebrow('Across your apps');
    let y = 330;
    rec.insights.slice(0, 3).forEach((ins, k) => {
      const r = para(ins.text, y, k === 0 ? 50 : 38, MAX, k === 0 ? 650 : 480);
      s += r.svg; bottom = r.bottom;
      y = r.bottom + (k === 0 ? 96 : 80);
    });
  } else if (c.kind === 'people') {
    s += eyebrow('Featuring');
    let y = 380;
    rec.people.slice(0, 5).forEach((pp, k) => {
      const f: F = { w: 'x', wt: 850, size: k === 0 ? 112 : 72 };
      s += t(X - 4, y, pp.name, f, p.ink);
      s += t(X, y + (k === 0 ? 50 : 40), pp.where.join(' and '), { w: 'c', wt: 600, size: 28, ls: 0.02 }, p.ink, 'start', 'opacity="0.75"');
      bottom = y + (k === 0 ? 50 : 40);
      y += k === 0 ? 190 : 140;
    });
    if (rec.partner) { const r = para(`Partner in crime: ${rec.partner.name}, the only name in both your messages and your meetings this often.`, y - 20, 32, MAX, 450, 0.85); s += r.svg; bottom = r.bottom; }
  } else if (c.kind === 'type') {
    s += eyebrow('The year, in a word or two');
    const b = big(rec.arche.title, 268, 2);
    s += b.svg;
    let y = para(rec.arche.line, b.bottom + 100, 44, MAX, 550).bottom;
    bottom = y;
    for (const tr of rec.traits) { y += 90; s += t(X, y, tr.title, { w: 'x', wt: 800, size: 40 }, p.ink); const r = para(tr.line, y + 52, 30, MAX, 450, 0.8); s += r.svg; y = r.bottom; bottom = y; }
  } else if (c.kind === 'notes') {
    s += eyebrow('Liner notes');
    let y = 330;
    for (const ln of rec.liner.slice(0, 11)) { const r = para(ln, y, 30, MAX, 450, 0.92); s += r.svg; bottom = r.bottom; y = r.bottom + 50; if (y > 1240) break; }
  }
  return { svg: s, bottom };
}

/** Full story card as a standalone SVG (for export and for the canvas). */
export function storyCard(rec: Rec, c: Card, i: number, total: number): string {
  const p = rec.palette;
  if (c.kind === 'cover') return frame916(rec, cover(rec, 1080), 'cover');
  if (c.kind === 'back') return backCover(rec, true);
  const rot = c.track ? rotFor(rec, (c.track.start + c.track.end) / 2) : rotFor(rec, rec.D * (i / total));
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920"><rect width="1080" height="1920" fill="${p.sleeve}"/>`;
  const dy = sinkFor(rec, c, i, total);
  s += `<g transform="translate(0 ${dy})">`;
  s += disc(rec, { ...DIAL, rot, hi: c.track ? { start: c.track.start, end: c.track.end, color: p.sticker } : null, months: true, label: 'plain' });
  s += needle(rec) + '</g>';
  s += storyText(rec, c, i, total);
  return s + '</svg>';
}

export function needle(rec: Rec): string {
  const y = DIAL.cy - DIAL.r;
  const p = rec.palette;
  return `<g><rect x="534" y="${y - 100}" width="12" height="32" rx="4" fill="${p.ink}" opacity=".5"/><rect x="524" y="${y - 80}" width="32" height="66" rx="8" fill="${p.ink}"/><rect x="529" y="${y - 66}" width="22" height="6" rx="3" fill="${p.sticker}"/><path d="M532 ${y - 16} L548 ${y - 16} L540 ${y + 4} Z" fill="${p.sticker}"/></g>`;
}

export const DIAL_GEOM = DIAL;

function frame916(rec: Rec, coverSvg: string, _k: string): string {
  const p = rec.palette;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920"><rect width="1080" height="1920" fill="${p.paper}"/>`;
  s += `<g transform="translate(0 300)">${coverSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g>`;
  s += t(72, 200, 'On Record', { w: 'x', wt: 800, size: 40 }, '#111');
  s += t(72, 1500, `${rec.name}'s ${rec.year}, pressed from ${rec.lanes.length ? `${rec.lanes.length} apps` : 'memory'}.`, { w: 'n', wt: 550, size: 38 }, '#111');
  s += t(72, 1560, 'Tap to play.', { w: 'n', wt: 450, size: 34 }, '#111', 'start', 'opacity="0.7"');
  return s + '</svg>';
}

/** A barcode whose bars are the year's days. */
function barcode(rec: Rec, x: number, y: number, w: number, h: number, ink: string): string {
  const weeks: number[] = [];
  for (let d = 0; d < rec.D; d++) weeks[Math.floor(d / 7)] = (weeks[Math.floor(d / 7)] ?? 0) + rec.composite[d];
  const max = Math.max(...weeks, 1e-9);
  const slot = w / weeks.length;
  let s = `<rect x="${x}" y="${y}" width="2" height="${h}" fill="${ink}"/><rect x="${x + w - 2}" y="${y}" width="2" height="${h}" fill="${ink}"/>`;
  weeks.forEach((v, i) => {
    const bw = Math.max(0.8, (slot - 2) * (v / max));
    s += `<rect x="${(x + 4 + i * slot).toFixed(2)}" y="${y}" width="${bw.toFixed(2)}" height="${h - 14}" fill="${ink}"/>`;
  });
  return s;
}

/** Back cover: tracklist with each track on a twelve-month ruler, credits, liner notes, barcode. */
export function backCover(rec: Rec, tall: boolean): string {
  const H = tall ? 1920 : 1350;
  const ink = '#141414', paper = rec.palette.paper;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 ${H}" width="1080" height="${H}"><rect width="1080" height="${H}" fill="${paper}"/>`;
  s += t(64, 120, rec.arche.title.toUpperCase(), { w: 'x', wt: 850, size: 64 }, ink);
  s += t(64, 166, `${rec.name}, ${rec.year}`, { w: 'n', wt: 600, size: 28 }, ink);
  s += t(1016, 166, rec.catalog, { w: 'c', wt: 650, size: 24, ls: 0.06 }, ink, 'end');
  s += `<rect x="64" y="196" width="952" height="3" fill="${ink}"/>`;
  let y = 262;
  const ruler = (tr: Track, yy: number) => {
    const x0 = 132, w = 884;
    let o = `<rect x="${x0}" y="${yy}" width="${w}" height="2" fill="${ink}" fill-opacity="0.18"/>`;
    for (let m = 0; m <= 12; m++) o += `<rect x="${(x0 + (w * m) / 12).toFixed(1)}" y="${yy - 4}" width="1.5" height="10" fill="${ink}" fill-opacity="0.25"/>`;
    const a = x0 + (w * tr.start) / rec.D, b = x0 + (w * (tr.end + 1)) / rec.D;
    o += tr.outline
      ? `<rect x="${a.toFixed(1)}" y="${yy - 6}" width="${Math.max(6, b - a).toFixed(1)}" height="14" rx="7" fill="none" stroke="${ink}" stroke-width="2" stroke-dasharray="4 3"/>`
      : `<rect x="${a.toFixed(1)}" y="${yy - 6}" width="${Math.max(6, b - a).toFixed(1)}" height="14" rx="7" fill="${rec.palette.sleeve}" stroke="${ink}" stroke-width="1.5"/>`;
    return o;
  };
  for (const side of ['A', 'B'] as const) {
    const list = rec.tracks.filter(tr => tr.side === side);
    if (!list.length) continue;
    s += t(64, y, `SIDE ${side}`, { w: 'x', wt: 800, size: 26, ls: 0.06 }, ink);
    y += 22;
    for (const tr of list) {
      y += 50;
      s += t(64, y, String(tr.n).padStart(2, '0'), { w: 'c', wt: 700, size: 30 }, ink, 'start', 'opacity="0.55"');
      const title = fit(tr.title, { w: 'n', wt: 700, size: 10 }, 640, 1, [34, 31, 28, 25]);
      s += t(132, y, title.lines[0], { w: 'n', wt: 700, size: title.size, it: tr.outline }, ink);
      s += t(1016, y, `${fmtRange(fromIndex(tr.start, rec.year), fromIndex(tr.end, rec.year))}`, { w: 'c', wt: 600, size: 26 }, ink, 'end', 'opacity="0.7"');
      s += ruler(tr, y + 26);
      y += 24;
    }
    y += 50;
  }
  const colY = y + 10;
  s += `<rect x="64" y="${colY - 36}" width="952" height="2" fill="${ink}" fill-opacity="0.25"/>`;
  s += t(64, colY, 'RECORDED ON', { w: 'x', wt: 800, size: 20, ls: 0.08 }, ink);
  let ly = colY + 38;
  for (const l of rec.lanes) {
    s += `<rect x="64" y="${ly - 16}" width="18" height="18" rx="9" fill="${l.color}" stroke="${ink}" stroke-width="1"/>`;
    s += t(94, ly, `${l.kind === 'whatsapp' ? `WhatsApp, ${l.name}` : l.name}`, { w: 'n', wt: 550, size: 24 }, ink);
    s += t(520, ly, `${l.n.toLocaleString('en-US')}`, { w: 'c', wt: 600, size: 24 }, ink, 'end', 'opacity="0.7"');
    ly += 34;
  }
  s += t(580, colY, 'FEATURING', { w: 'x', wt: 800, size: 20, ls: 0.08 }, ink);
  let py = colY + 38;
  for (const pp of rec.people.slice(0, 6)) { s += t(580, py, pp.name, { w: 'n', wt: 550, size: 24 }, ink); py += 34; }
  if (!rec.people.length) s += t(580, py, 'No people counted.', { w: 'n', wt: 450, size: 22 }, ink, 'start', 'opacity="0.6"');
  const bottom = Math.max(ly, py) + 30;
  if (tall && rec.tracks.length <= 8) {
    let ny = bottom + 20;
    s += t(64, ny, 'LINER NOTES', { w: 'x', wt: 800, size: 20, ls: 0.08 }, ink);
    ny += 36;
    for (const ln of rec.liner) {
      const lines = wrap(ln, { w: 'n', wt: 450, size: 21 }, 952);
      if (ny + lines.length * 27 > H - 170) break;
      for (const l2 of lines) { s += t(64, ny, l2, { w: 'n', wt: 450, size: 21 }, ink, 'start', 'opacity="0.8"'); ny += 27; }
      ny += 8;
    }
  }
  s += barcode(rec, 64, H - 130, 420, 70, ink);
  s += t(64, H - 40, rec.catalog, { w: 'c', wt: 650, size: 22, ls: 0.08 }, ink);
  s += t(1016, H - 72, 'Pressed on your own device.', { w: 'n', wt: 550, size: 24 }, ink, 'end');
  s += t(1016, H - 40, 'Nothing was uploaded.', { w: 'n', wt: 450, size: 22 }, ink, 'end', 'opacity="0.7"');
  return s + '</svg>';
}

/** A3 poster (1080 x 1527, scaled on export): the disc, the title, both sides of the tracklist, the barcode. */
export function poster(rec: Rec): string {
  const H = 1527, p = rec.palette, ink = p.ink;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 ${H}" width="1080" height="${H}"><rect width="1080" height="${H}" fill="${p.sleeve}"/>`;
  s += disc(rec, { cx: 540, cy: 520, r: 440, months: true, marks: true, label: 'cover' });
  s += sticker(rec, 930, 140, 112, 10);
  const title = fit(rec.arche.title.toUpperCase(), { w: 'x', wt: 850, size: 10 }, 952, 1, [96, 88, 80, 72, 64]);
  s += t(64, 1078, title.lines[0], { w: 'x', wt: 850, size: title.size, ls: -0.01 }, ink);
  s += t(64, 1118, `${rec.name}, ${rec.year}`, { w: 'n', wt: 600, size: 26 }, ink);
  s += t(1016, 1118, rec.catalog, { w: 'c', wt: 650, size: 22, ls: 0.06 }, ink, 'end');
  s += `<rect x="64" y="1140" width="952" height="2" fill="${ink}" fill-opacity="0.5"/>`;
  const col = (side: 'A' | 'B', x: number) => {
    let o = t(x, 1180, `SIDE ${side}`, { w: 'x', wt: 800, size: 18, ls: 0.08 }, ink);
    let y = 1212;
    for (const tr of rec.tracks.filter(z => z.side === side)) {
      o += t(x, y, String(tr.n).padStart(2, '0'), { w: 'c', wt: 700, size: 20 }, ink, 'start', 'opacity="0.6"');
      const ft = fit(tr.title, { w: 'n', wt: 650, size: 10 }, 300, 1, [21, 19, 17]);
      o += t(x + 34, y, ft.lines[0], { w: 'n', wt: 650, size: ft.size, it: tr.outline }, ink);
      o += t(x + 452, y, fmtRange(fromIndex(tr.start, rec.year), fromIndex(tr.end, rec.year)), { w: 'c', wt: 600, size: 17 }, ink, 'end', 'opacity="0.75"');
      y += 27;
    }
    return o;
  };
  s += col('A', 64) + col('B', 564);
  s += barcode(rec, 64, H - 82, 300, 50, ink);
  s += t(1016, H - 80, rec.credits.length > 90 ? `Recorded on ${rec.lanes.length} apps.` : rec.credits, { w: 'n', wt: 550, size: 20 }, ink, 'end');
  s += t(1016, H - 52, 'Pressed on your own device. Nothing was uploaded.', { w: 'n', wt: 450, size: 18 }, ink, 'end', 'opacity="0.75"');
  return s + '</svg>';
}
