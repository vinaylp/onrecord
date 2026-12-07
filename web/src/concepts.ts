// Two alternative directions, drawn from the same record, for the concept canvas only.
// A: the year as a chart-recorder roll. C: the year as a seismograph drum, one row per week.

import type { Rec } from '../../engine/src/record';
import { MONTHS, fromIndex, fmtRange } from '../../engine/src/time';
import { t, wrap, fit, type F } from './draw';

const PENS = ['#C8102E', '#1747C9', '#5B21B6', '#1C1C1C'];

/** Direction A, share card: a strip of chart paper, one pen per app, gaps where the pen was lifted. */
export function stripCard(rec: Rec): string {
  const paper = '#EEF4EC', minor = '#CFE3D3', major = '#97C2A2', ink = '#1C1C1C';
  const x0 = 64, x1 = 1016, top = 300, laneH = 64;
  const lanes = rec.lanes.slice(0, 8);
  const bottom = top + lanes.length * laneH;
  const X = (d: number) => x0 + ((x1 - x0) * d) / rec.D;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080"><rect width="1080" height="1080" fill="${paper}"/>`;
  for (let d = 0; d <= rec.D; d += 7) s += `<line x1="${X(d).toFixed(1)}" y1="${top - 20}" x2="${X(d).toFixed(1)}" y2="${bottom + 10}" stroke="${minor}" stroke-width="1"/>`;
  for (let y = top - 20; y <= bottom + 10; y += 16) s += `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${minor}" stroke-width="0.8"/>`;
  for (let m = 0; m <= 12; m++) {
    const d = m === 12 ? rec.D : Math.round((Date.UTC(rec.year, m, 1) - Date.UTC(rec.year, 0, 1)) / 864e5);
    s += `<line x1="${X(d).toFixed(1)}" y1="${top - 34}" x2="${X(d).toFixed(1)}" y2="${bottom + 18}" stroke="${major}" stroke-width="1.6"/>`;
    if (m < 12) s += t(X(d) + 6, top - 40, MONTHS[m].toUpperCase(), { w: 'c', wt: 700, size: 18, ls: 0.1 }, '#3E6B4B');
  }
  // sprocket holes
  for (let x = 40; x < 1080; x += 40) { s += `<circle cx="${x}" cy="22" r="7" fill="#D6E5D8"/><circle cx="${x}" cy="1058" r="7" fill="#D6E5D8"/>`; }
  lanes.forEach((l, i) => {
    const base = top + (i + 1) * laneH - 10, amp = laneH - 18, pen = PENS[i % PENS.length];
    const weeks: number[] = [];
    for (let d = l.c0; d <= l.c1; d++) weeks[Math.floor(d / 7)] = (weeks[Math.floor(d / 7)] ?? 0) + l.days[d];
    const wmax = Math.max(1, ...weeks.filter(x => x !== undefined));
    let path = '';
    for (let w = Math.floor(l.c0 / 7); w <= Math.floor(l.c1 / 7); w++) {
      const v = Math.min(1, (weeks[w] ?? 0) / wmax);
      const xa = X(Math.max(l.c0, w * 7)), xb = X(Math.min(l.c1 + 1, w * 7 + 7));
      const y = base - amp * v;
      path += `${path ? 'L' : 'M'}${xa.toFixed(1)} ${y.toFixed(1)}L${xb.toFixed(1)} ${y.toFixed(1)}`;
    }
    s += `<path d="${path}" fill="none" stroke="${pen}" stroke-width="2.4" stroke-linejoin="round"/>`;
    s += t(x0, base + 2 - amp - 2, l.kind === 'whatsapp' ? `WhatsApp, ${l.name}` : l.name, { w: 'c', wt: 700, size: 15, ls: 0.04 }, pen, 'start', 'opacity="0.9"');
    if (l.c0 > 20) s += t(X(l.c0 / 2), base - 6, 'pen up', { w: 'c', wt: 600, size: 15, it: true }, '#6B7F70', 'middle');
  });
  // annotations for places and the single
  const notes = rec.tracks.filter(tr => tr.kind === 'place' || tr.kind === 'single' || tr.kind === 'switch').slice(0, 5);
  notes.forEach((tr, k) => {
    const xa = X(tr.start), xb = X(tr.end + 1), y = bottom + 46 + (k % 2) * 40;
    s += `<path d="M${xa.toFixed(1)} ${bottom + 14}V${y - 20}M${xb.toFixed(1)} ${bottom + 14}V${y - 20}M${xa.toFixed(1)} ${y - 20}H${xb.toFixed(1)}" stroke="#C8102E" stroke-width="1.6" fill="none"/>`;
    s += t((xa + xb) / 2, y, tr.title, { w: 'c', wt: 700, size: 22, it: true }, '#C8102E', 'middle');
  });
  // instrument plate
  s += `<rect x="64" y="64" width="952" height="150" fill="none" stroke="${ink}" stroke-width="2"/>`;
  s += t(88, 112, 'RECORDING CHART', { w: 'x', wt: 800, size: 22, ls: 0.06 }, ink);
  s += t(88, 146, `${rec.name}, ${rec.year}`, { w: 'n', wt: 600, size: 26 }, ink);
  s += t(88, 186, `${rec.lanes.length} channels, chart speed one year per roll`, { w: 'c', wt: 600, size: 20 }, ink, 'start', 'opacity="0.7"');
  // rubber stamp
  const title = rec.arche.title.toUpperCase();
  s += `<g transform="rotate(-6 820 140)"><rect x="642" y="96" width="356" height="92" fill="none" stroke="#C8102E" stroke-width="5"/>`;
  s += t(820, 158, title, { w: 'x', wt: 900, size: title.length > 10 ? 36 : 44 }, '#C8102E', 'middle');
  s += `</g>`;
  s += t(64, 1020, rec.sticker, { w: 'n', wt: 700, size: 26 }, ink);
  return s + '</svg>';
}

/** Direction A, story card: the roll runs downward under a fixed row of pens. */
export function stripStory(rec: Rec, trackIndex: number): string {
  const tr = rec.tracks[trackIndex] ?? rec.tracks[0];
  const paper = '#EEF4EC', minor = '#CFE3D3', ink = '#1C1C1C';
  const lanes = rec.lanes.slice(0, 8);
  const xL = 120, xR = 1000, colW = (xR - xL) / Math.max(1, lanes.length);
  const pen = 760, scale = 6; // px per day; the pen row sits on the track's middle day
  const mid = (tr.start + tr.end) / 2;
  const Y = (d: number) => pen + (d - mid) * scale;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920"><rect width="1080" height="1920" fill="${paper}"/>`;
  for (let d = Math.floor(mid - 140); d < mid + 200; d++) {
    if (d < 0 || d >= rec.D) continue;
    const y = Y(d);
    if (y < 560 || y > 1900) continue;
    const dt = new Date(fromIndex(d, rec.year));
    s += `<line x1="${xL}" y1="${y.toFixed(1)}" x2="${xR}" y2="${y.toFixed(1)}" stroke="${dt.getUTCDate() === 1 ? '#97C2A2' : minor}" stroke-width="${dt.getUTCDate() === 1 ? 1.6 : 0.7}"/>`;
    if (dt.getUTCDate() === 1) s += t(xL - 14, y + 6, MONTHS[dt.getUTCMonth()].toUpperCase(), { w: 'c', wt: 700, size: 20, ls: 0.1 }, '#3E6B4B', 'end');
  }
  lanes.forEach((l, i) => {
    const cx0 = xL + i * colW + 8, w = colW - 16, c = PENS[i % PENS.length];
    let path = '';
    for (let d = Math.max(l.c0, Math.floor(mid - 140)); d <= Math.min(l.c1, Math.floor(mid + 200)); d++) {
      const y = Y(d);
      if (y < 560 || y > 1900) continue;
      const x = cx0 + w * Math.min(1, l.norm[d]);
      path += `${path ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    if (path) s += `<path d="${path}" fill="none" stroke="${c}" stroke-width="2.2"/>`;
  });
  s += `<rect x="${xL}" y="${Y(tr.start).toFixed(1)}" width="${xR - xL}" height="${Math.max(4, Y(tr.end + 1) - Y(tr.start)).toFixed(1)}" fill="#C8102E" fill-opacity="0.08" stroke="#C8102E" stroke-width="2"/>`;
  s += `<rect x="${xL - 10}" y="${pen - 3}" width="${xR - xL + 20}" height="6" fill="${ink}"/>`;
  lanes.forEach((_, i) => { s += `<path d="M${xL + i * colW + colW / 2 - 10} ${pen - 24}l10 20l10 -20z" fill="${PENS[i % PENS.length]}"/>`; });
  s += t(72, 150, `Track ${tr.n}`, { w: 'c', wt: 700, size: 34 }, '#3E6B4B');
  const big = fit(tr.title, { w: 'x', wt: 850, size: 10 }, 936, 2, [112, 96, 84, 72]);
  big.lines.forEach((ln, k) => { s += t(68, 260 + k * big.size, ln, { w: 'x', wt: 850, size: big.size }, ink); });
  const yy = 260 + (big.lines.length - 1) * big.size;
  s += t(72, yy + 64, fmtRange(fromIndex(tr.start, rec.year), fromIndex(tr.end, rec.year)), { w: 'c', wt: 650, size: 36 }, ink);
  wrap(tr.detail, { w: 'n', wt: 450, size: 34 }, 936).slice(0, 3).forEach((ln, k) => { s += t(72, yy + 124 + k * 44, ln, { w: 'n', wt: 450, size: 34 }, ink); });
  return s + '</svg>';
}

/** Direction C: a seismograph drum. 52 rows, one per week; each row traces every hour of that week. */
export function seismoCard(rec: Rec): string {
  const rows = Math.ceil(rec.D / 7);
  const grid: number[][] = Array.from({ length: rows }, () => new Array(168).fill(0));
  for (const st of rec.stats) for (const e of st.ev) {
    if (e.nt || (st.src.kind === 'whatsapp' && !e.mine)) continue;
    const d = Math.floor((e.t - Date.UTC(rec.year, 0, 1)) / 864e5);
    if (d < 0 || d >= rec.D) continue;
    grid[Math.floor(d / 7)][(d % 7) * 24 + new Date(e.t).getUTCHours()]++;
  }
  const all = grid.flat().filter(v => v > 0).sort((a, b) => a - b);
  const p95 = all[Math.floor(all.length * 0.95)] || 1;
  const x0 = 110, x1 = 1016, top = 214, rh = 15.6;
  const dayTotals = Array.from({ length: rec.D }, (_, d) => grid[Math.floor(d / 7)].slice((d % 7) * 24, (d % 7) * 24 + 24).reduce((a, b) => a + b, 0));
  const quakes = dayTotals.map((v, d) => [v, d]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" width="1080" height="1080"><rect width="1080" height="1080" fill="#FFFFFF"/>`;
  for (let k = 0; k <= 7; k++) { const x = x0 + ((x1 - x0) * k) / 7; s += `<line x1="${x.toFixed(1)}" y1="${top - 14}" x2="${x.toFixed(1)}" y2="${top + rows * rh}" stroke="#E2E7F0" stroke-width="1"/>`; }
  const DAYN = ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'];
  const jan1 = new Date(Date.UTC(rec.year, 0, 1)).getUTCDay();
  const names = Array.from({ length: 7 }, (_, k) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][(jan1 + k) % 7]);
  void DAYN;
  names.forEach((n, k) => { s += t(x0 + ((x1 - x0) * (k + 0.5)) / 7, top - 24, n.toUpperCase(), { w: 'c', wt: 700, size: 15, ls: 0.1 }, '#7A8194', 'middle'); });
  for (let w = 0; w < rows; w++) {
    const y = top + w * rh + rh * 0.7;
    let path = '';
    for (let h = 0; h < 168; h++) {
      const v = Math.min(1.5, grid[w][h] / (p95 * 1.4));
      const x = x0 + ((x1 - x0) * h) / 168;
      const jag = (h % 2 ? -1 : 1) * v * rh * 0.62;
      path += `${h ? 'L' : 'M'}${x.toFixed(1)} ${(y - jag).toFixed(1)}`;
    }
    const isQuake = quakes.some(d => Math.floor(d / 7) === w);
    s += `<path d="${path}" fill="none" stroke="${isQuake ? '#D7261E' : '#15171C'}" stroke-width="${isQuake ? 1.5 : 1}" stroke-linejoin="round"/>`;
    const d0 = new Date(fromIndex(w * 7, rec.year));
    if (d0.getUTCDate() <= 7) s += t(x0 - 14, y + 5, MONTHS[d0.getUTCMonth()].toUpperCase(), { w: 'c', wt: 700, size: 15, ls: 0.1 }, '#7A8194', 'end');
  }
  quakes.forEach((d, k) => {
    const w = Math.floor(d / 7), y = top + w * rh + rh * 0.7, x = x0 + ((x1 - x0) * ((d % 7) * 24 + 12)) / 168;
    s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="none" stroke="#D7261E" stroke-width="2"/>`;
    s += t(x + (x > 800 ? -22 : 22), y + 6, `${k + 1}`, { w: 'c', wt: 800, size: 18 }, '#D7261E', x > 800 ? 'end' : 'start');
  });
  s += t(64, 92, `${rec.name}, ${rec.year}`, { w: 'x', wt: 850, size: 44 }, '#15171C');
  s += t(64, 132, 'Every hour of the year, one line per week. The red lines are the three biggest days.', { w: 'n', wt: 450, size: 21 }, '#15171C', 'start', 'opacity="0.75"');
  const fmt = (d: number) => fmtRange(fromIndex(d, rec.year), fromIndex(d, rec.year));
  quakes.forEach((d, k) => { s += t(64 + k * 170, 1048, `${k + 1}. ${fmt(d)}`, { w: 'c', wt: 700, size: 22, ls: 0.02 }, '#D7261E'); });
  s += t(1016, 1048, rec.arche.title, { w: 'x', wt: 850, size: 26 }, '#15171C', 'end');
  return s + '</svg>';
}

export const _f: F = { w: 'n', wt: 400, size: 10 };
