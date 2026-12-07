// WhatsApp "Export chat" text, iPhone and Android, any locale order, 12h or 24h.
// Times in the export are already the phone's local time, so they are used as wall clocks.

import type { Ev, Source } from '../types';
import { inferOrder, type DateOrder } from '../io';
import { DAY, midnight, fmtDay } from '../time';

const LEAD = /^[‎‏‪-‮﻿]+/;
const TIME = String.raw`(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap]\.?\s?m\.?)?`;
const DATE = String.raw`(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4})`;
const IOS = new RegExp(String.raw`^\[${DATE},?\s+${TIME}\]\s?(.*)$`, 'i');
const ANDROID = new RegExp(String.raw`^${DATE},?\s+${TIME}\s+[-–]\s(.*)$`, 'i');
const SYSTEM = /(end-to-end encrypted|created group|created this group|\badded\b|\bremoved\b|\bleft$|changed the subject|changed this group|changed the group|joined using|security code|changed their phone number|changed to \+|pinned a message|disappearing messages|turned (on|off)|group's icon|now an admin|no longer an admin|You were added|Missed (voice|video) call|This chat is with a business)/i;
const MEDIA = /^(<Media omitted>|(image|video|audio|sticker|GIF|document|Contact card) omitted|<attached: .+>|.+\(file attached\))$/i;
const DELETED = /^(This message was deleted|You deleted this message)\.?$/i;

interface Raw { a: string; b: string; c: string; h: number; mi: number; s: number; sender: string | null; text: string }

const clean = (l: string) => l.replace(LEAD, '').replace(/[  ]/g, ' ');

export function looksLikeWhatsApp(text: string): boolean {
  let hits = 0;
  for (const l of text.slice(0, 6000).split(/\r?\n/)) {
    const c = clean(l);
    if (IOS.test(c) || ANDROID.test(c)) hits++;
    if (hits >= 2) return true;
  }
  return false;
}

/** "WhatsApp Chat - Family.zip", "WhatsApp Chat with Leo.txt" → "Family", "Leo". */
export function chatNameFrom(file: string): string | null {
  const base = file.split('/').pop()!.replace(/\.(zip|txt)$/i, '');
  const m = /WhatsApp Chat(?: with| -|:)?\s*(.+)$/i.exec(base);
  if (m && m[1].trim()) return m[1].trim();
  if (/^_?chat$/i.test(base)) return null;
  return base;
}

export function parseWhatsApp(text: string, chat: string, order?: DateOrder): Source {
  const raws: Raw[] = [];
  let cur: Raw | null = null;
  for (const line of text.split(/\r?\n/)) {
    const c = clean(line);
    const m = IOS.exec(c) || ANDROID.exec(c);
    if (m) {
      const [, a, b, cc, h, mi, s, ap, rest] = m;
      let hh = +h;
      const p = ap?.toLowerCase().replace(/[.\s]/g, '');
      if (p === 'pm' && hh < 12) hh += 12;
      if (p === 'am' && hh === 12) hh = 0;
      let sender: string | null = null, body = rest;
      const k = rest.indexOf(': ');
      if (k > 0 && k < 90) { sender = rest.slice(0, k).replace(LEAD, '').trim(); body = rest.slice(k + 2); }
      cur = { a, b, c: cc, h: hh, mi: +mi, s: s ? +s : 0, sender, text: body };
      raws.push(cur);
    } else if (cur) cur.text += '\n' + line;
  }

  const ymdFirst = raws.some(r => r.a.length === 4);
  const settled = ymdFirst ? null : inferOrder(raws.map(r => [+r.a, +r.b] as [number, number]));
  const ord: DateOrder = settled ?? order ?? 'MD';

  const events: Ev[] = [];
  const senders = new Map<string, number>();
  let media = 0, system = 0;
  for (const r of raws) {
    let y: number, mo: number, d: number;
    if (ymdFirst) { y = +r.a; mo = +r.b; d = +r.c; }
    else {
      y = +r.c; if (y < 100) y += 2000;
      [mo, d] = ord === 'MD' ? [+r.a, +r.b] : [+r.b, +r.a];
    }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    const t = Date.UTC(y, mo - 1, d, r.h, r.mi, r.s);
    const body = r.text.replace(LEAD, '').trim();
    // iPhone marks system lines with a hidden U+200E after the group name; Android gives them no sender.
    if (!r.sender || (r.text.startsWith('‎') && SYSTEM.test(body))) { system++; continue; }
    const ev: Ev = { t, v: 1, who: [r.sender] };
    if (MEDIA.test(body)) { ev.tag = 'media'; media++; }
    else if (DELETED.test(body)) ev.tag = 'deleted';
    events.push(ev);
    senders.set(r.sender, (senders.get(r.sender) ?? 0) + 1);
  }
  events.sort((x, y) => x.t - y.t);

  const total = raws.length;
  const capped = (total >= 39500 && total <= 40100) || (media > 0 && total >= 9900 && total <= 10100);
  const start = events.length ? midnight(events[0].t) : 0;
  const end = events.length ? midnight(events[events.length - 1].t) : 0;
  const notes: string[] = [];
  if (capped) notes.push(`WhatsApp exports only a chat's most recent messages, so ${chat} starts on ${fmtDay(start)}. Anything earlier was not in the file.`);
  if (!settled && !ymdFirst) notes.push(`Dates in ${chat} could be read either way round; read as ${ord === 'MD' ? 'month/day' : 'day/month'}.`);

  return {
    id: 'whatsapp:' + chat,
    kind: 'whatsapp',
    name: chat,
    unit: 'messages',
    events,
    coverage: { start, end, notes, capped },
    meta: {
      senders: [...senders.entries()].sort((a, b) => b[1] - a[1]),
      group: senders.size > 2,
      media, system,
      order: ymdFirst ? 'YMD' : ord,
      orderSettled: !!settled || ymdFirst,
      days: events.length ? Math.round((end - start) / DAY) + 1 : 0,
    },
  };
}

/** The one sender present in every chat is the person who exported them. */
export function guessMe(chats: Source[]): string | undefined {
  const sets = chats.filter(c => c.kind === 'whatsapp').map(c => new Set((c.meta.senders as [string, number][]).map(s => s[0])));
  if (sets.length < 2) return undefined;
  const common = [...sets[0]].filter(n => sets.every(s => s.has(n)));
  return common.length === 1 ? common[0] : undefined;
}

export function markMine(chats: Source[], me: string | undefined): void {
  for (const c of chats) {
    if (c.kind !== 'whatsapp') continue;
    for (const e of c.events) e.mine = !!me && e.who?.[0] === me;
  }
}
