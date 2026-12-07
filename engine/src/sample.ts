// A sample year for a made-up person, generated from a fixed seed. It writes files in the real export
// formats (iPhone and Android WhatsApp, ChatGPT and Claude JSON, .ics, Netflix CSV, a card statement)
// so the demo runs through exactly the same readers as a real person's files.

import type { Milestone, Place, Typed } from './types';
import { DAY, wallToUtc } from './time';

export interface SampleFile { name: string; text: string }
export interface Sample { name: string; tz: string; year: number; files: SampleFile[]; places: Place[]; milestones: Milestone[]; typed: Typed[] }

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeSample(): Sample {
  const year = 2026, tz = 'America/Los_Angeles';
  const R = rng(20261207);
  const pick = <T>(xs: T[]) => xs[Math.floor(R() * xs.length)];
  const poisson = (l: number) => {
    if (l <= 0) return 0;
    if (l > 30) return Math.max(0, Math.round(l + Math.sqrt(l) * (R() + R() + R() - 1.5) * 2));
    let k = 0, p = 1; const L = Math.exp(-l);
    do { k++; p *= R(); } while (p > L);
    return k - 1;
  };
  const weighted = (w: number[]) => { const s = w.reduce((a, b) => a + b, 0); let x = R() * s; for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) return i; } return w.length - 1; };
  const D = 365, end = 339; // the exports were made on Dec 6
  const day = (i: number) => new Date(Date.UTC(year, 0, 1) + i * DAY);
  const di = (m: number, d: number) => Math.round((Date.UTC(year, m - 1, d) - Date.UTC(year, 0, 1)) / DAY);
  const inR = (i: number, a: [number, number], b: [number, number]) => i >= di(...a) && i <= di(...b);
  const lisbon = (i: number) => inR(i, [3, 9], [3, 16]);
  const nyc = (i: number) => inR(i, [6, 2], [6, 4]);
  const chennai = (i: number) => inR(i, [8, 3], [8, 23]);
  const fundraise = (i: number) => inR(i, [9, 8], [10, 23]);
  const weekend = (i: number) => { const w = day(i).getUTCDay(); return w === 0 || w === 6; };
  const p2 = (n: number) => String(n).padStart(2, '0');
  const LINES = ['ok', 'haha', 'on my way', 'call later?', 'sent', 'done', 'good night', 'nice', 'see you there', 'what time?', 'sounds good', 'reached', 'one sec', 'yes', 'no worries', 'tomorrow?', 'love this', 'can you check', 'just landed', 'running late'];

  // hour weights, local time
  const WA_H = [2, 0.8, 0.3, 0.1, 0.1, 0.5, 2, 4, 5, 4, 3, 3, 4, 3, 3, 3, 4, 5, 7, 9, 10, 10, 8, 5];
  const AI_H = [5, 2.2, 0.8, 0.3, 0.1, 0.1, 0.3, 1, 3, 5, 6, 6, 5, 6, 6, 6, 5, 4, 4, 5, 7, 9, 10, 9];
  const at = (i: number, w: number[]) => { const h = weighted(w); return { h, m: Math.floor(R() * 60), s: Math.floor(R() * 60), i }; };
  const sortT = <T extends { i: number; h: number; m: number; s: number }>(xs: T[]) => xs.sort((a, b) => a.i - b.i || a.h - b.h || a.m - b.m || a.s - b.s);

  // ---------- WhatsApp: Family (iPhone, US dates, 12-hour with a narrow space before AM/PM) ----------
  const fam: { i: number; h: number; m: number; s: number; who: string }[] = [];
  for (let i = 0; i <= end; i++) {
    let l = 10 * (weekend(i) ? 1.5 : 1);
    if (i === di(1, 14)) l *= 4;
    if (i === di(4, 22)) l *= 16;
    if (i === di(11, 8)) l *= 5;
    if (chennai(i)) l *= 0.3;
    for (let k = poisson(l); k > 0; k--) fam.push({ ...at(i, WA_H), who: pick(['Amma', 'Amma', 'Amma', 'Ari', 'Ari', 'Meera', 'Meera', 'Appa']) });
  }
  sortT(fam);
  const ios = (x: { i: number; h: number; m: number; s: number }) => {
    const d = day(x.i);
    return `[${d.getUTCMonth() + 1}/${d.getUTCDate()}/${String(year).slice(2)}, ${x.h % 12 || 12}:${p2(x.m)}:${p2(x.s)} ${x.h < 12 ? 'AM' : 'PM'}]`;
  };
  let famTxt = `${ios({ i: 0, h: 0, m: 0, s: 1 })} Family: ‎Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.\n`;
  for (const x of fam) {
    const body = R() < 0.09 ? '‎image omitted' : pick(LINES) + (R() < 0.05 ? '\n' + pick(LINES) : '');
    famTxt += `${ios(x)} ${x.who}: ${body}\n`;
  }

  // ---------- WhatsApp: Leo (Android, day/month/year, 24-hour) ----------
  const leo: { i: number; h: number; m: number; s: number; who: string }[] = [];
  for (let i = 0; i <= end; i++) {
    let l = 3.2;
    if (inR(i, [4, 6], [6, 14])) l *= 4.2;
    if (lisbon(i)) l *= 0.15;
    if (nyc(i)) l *= 0.2;
    for (let k = poisson(l); k > 0; k--) leo.push({ ...at(i, WA_H), who: R() < 0.5 ? 'Ari' : 'Leo' });
  }
  sortT(leo);
  const andr = (x: { i: number; h: number; m: number }) => { const d = day(x.i); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${year}, ${p2(x.h)}:${p2(x.m)}`; };
  let leoTxt = `${andr({ i: 0, h: 0, m: 2 })} - Messages and calls are end-to-end encrypted. No one outside of this chat, not even WhatsApp, can read or listen to them. Tap to learn more.\n`;
  for (const x of leo) leoTxt += `${andr(x)} - ${x.who}: ${R() < 0.07 ? '<Media omitted>' : pick(LINES)}\n`;

  // ---------- WhatsApp: Build Club (iPhone) ----------
  const club: { i: number; h: number; m: number; s: number; who: string }[] = [];
  const CLUB = ['Priya', 'Priya', 'Sam', 'Nikhil', 'Jo', 'Ana', 'Ari', 'Ravi K', 'Tomás'];
  for (let i = 0; i <= end; i++) {
    let l = weekend(i) ? 2 : 7;
    if (inR(i, [10, 5], [10, 30])) l *= 1.8;
    for (let k = poisson(l); k > 0; k--) club.push({ ...at(i, WA_H), who: pick(CLUB) });
  }
  sortT(club);
  let clubTxt = `${ios({ i: 0, h: 9, m: 0, s: 0 })} Build Club: ‎Priya created group “Build Club”\n`;
  for (const x of club) clubTxt += `${ios(x)} ${x.who}: ${R() < 0.06 ? '‎image omitted' : pick(LINES)}\n`;

  // ---------- AI prompts ----------
  const GPT_M = [520, 480, 300, 460, 380, 260, 200, 140, 160, 150, 120, 50];
  const CL_M = [0, 0, 40, 150, 330, 420, 460, 300, 520, 560, 540, 130];
  const TITLES = ['Pitch deck outline', 'Pricing page copy', 'SQL window functions', 'Refactor auth flow', 'Investor update draft', 'Hiring plan', 'Explain RRULE', 'Board memo', 'Onboarding emails', 'Q3 roadmap', 'Customer interview notes', 'Postgres indexes', 'Trip packing list', 'Landing page headline', 'Cap table questions'];
  const prompts = (monthly: number[], startDay = 0) => {
    const out: { i: number; h: number; m: number; s: number }[] = [];
    for (let i = startDay; i <= end; i++) {
      const mo = day(i).getUTCMonth();
      const dim = new Date(Date.UTC(year, mo + 1, 0)).getUTCDate();
      let l = monthly[mo] / dim * (weekend(i) ? 0.7 : 1.12);
      if (lisbon(i) || chennai(i)) l *= 0.45;
      for (let k = poisson(l); k > 0; k--) out.push(at(i, AI_H));
    }
    return sortT(out);
  };
  const utcOf = (x: { i: number; h: number; m: number; s: number }) => wallToUtc(Date.UTC(year, 0, 1) + x.i * DAY + ((x.h * 60 + x.m) * 60 + x.s) * 1000, tz);
  const group = (xs: { i: number; h: number; m: number; s: number }[]) => {
    const convs: (typeof xs)[] = [];
    let cur: typeof xs = [];
    for (const x of xs) {
      const prev = cur[cur.length - 1];
      if (prev && (prev.i !== x.i || x.h - prev.h > 1 || cur.length >= 9 || R() < 0.12)) { convs.push(cur); cur = []; }
      cur.push(x);
    }
    if (cur.length) convs.push(cur);
    return convs;
  };
  let uid = 0;
  const id = () => `${(uid++).toString(16).padStart(8, '0')}-0000-4000-8000-${(uid * 7919).toString(16).padStart(12, '0')}`;
  const gpt = group(prompts(GPT_M)).map(c => {
    const mapping: Record<string, any> = {};
    const root = id();
    mapping[root] = { id: root, message: null, parent: null, children: [] };
    let parent = root;
    for (const x of c) {
      const u = id(), a = id(), t = utcOf(x) / 1000;
      mapping[parent].children.push(u);
      mapping[u] = { id: u, message: { id: u, author: { role: 'user' }, create_time: t, content: { content_type: 'text', parts: ['…'] }, metadata: {} }, parent, children: [a] };
      mapping[a] = { id: a, message: { id: a, author: { role: 'assistant' }, create_time: t + 9, content: { content_type: 'text', parts: ['…'] }, metadata: { model_slug: x.i < 150 ? 'gpt-5' : 'gpt-5.2' } }, parent: u, children: [] };
      parent = a;
    }
    const t0 = utcOf(c[0]) / 1000;
    return { title: pick(TITLES), create_time: t0, update_time: t0 + 600, mapping, current_node: parent };
  });
  const claude = group(prompts(CL_M, di(3, 20))).map(c => {
    const t0 = new Date(utcOf(c[0])).toISOString();
    return {
      uuid: id(), name: pick(TITLES), created_at: t0, updated_at: t0,
      chat_messages: c.flatMap(x => {
        const t = utcOf(x);
        return [{ uuid: id(), text: '…', sender: 'human', created_at: new Date(t).toISOString() }, { uuid: id(), text: '…', sender: 'assistant', created_at: new Date(t + 8000).toISOString() }];
      }),
    };
  });

  // ---------- Calendar (.ics) ----------
  const ics: string[] = ['BEGIN:VCALENDAR', 'PRODID:-//Google Inc//Google Calendar 70.9054//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:ari@example.com', 'X-WR-TIMEZONE:America/Los_Angeles',
    'BEGIN:VTIMEZONE', 'TZID:America/Los_Angeles', 'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0800', 'TZOFFSETTO:-0700', 'TZNAME:PDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:-0700', 'TZOFFSETTO:-0800', 'TZNAME:PST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD', 'END:VTIMEZONE'];
  const stamp = (i: number, h: number, m: number) => { const d = day(i); return `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(h)}${p2(m)}00`; };
  const dstamp = (i: number) => stamp(i, 0, 0).slice(0, 8);
  const att = (n: string) => `ATTENDEE;CN=${n};PARTSTAT=ACCEPTED:mailto:${n.split(' ')[0].toLowerCase()}@example.com`;
  const me = 'ATTENDEE;CN=Ari Kumar;PARTSTAT=ACCEPTED:mailto:ari@example.com';
  let ev = 0;
  const vevent = (lines: string[]) => { ics.push('BEGIN:VEVENT', `UID:ev${ev++}@example.com`, ...lines, 'END:VEVENT'); };
  const busy = new Array(D).fill(0);
  const exd: string[] = [];
  for (let i = 0; i <= end; i++) if ((lisbon(i) || chennai(i)) && !weekend(i)) exd.push(stamp(i, 9, 30));
  const standupUid = `ev${ev}@example.com`;
  vevent([`DTSTART;TZID=America/Los_Angeles:${stamp(di(1, 5), 9, 30)}`, `DTEND;TZID=America/Los_Angeles:${stamp(di(1, 5), 9, 45)}`, 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', `EXDATE;TZID=America/Los_Angeles:${exd.join(',')}`, 'SUMMARY:Standup', me, att('Leo Park'), att('Priya Shah')]);
  ics.push('BEGIN:VEVENT', `UID:${standupUid}`, `RECURRENCE-ID;TZID=America/Los_Angeles:${stamp(di(2, 17), 9, 30)}`, `DTSTART;TZID=America/Los_Angeles:${stamp(di(2, 17), 11, 0)}`, `DTEND;TZID=America/Los_Angeles:${stamp(di(2, 17), 11, 15)}`, 'SUMMARY:Standup (moved)', me, att('Leo Park'), 'END:VEVENT');
  vevent([`DTSTART;TZID=America/Los_Angeles:${stamp(di(1, 8), 16, 0)}`, `DTEND;TZID=America/Los_Angeles:${stamp(di(1, 8), 16, 45)}`, `RRULE:FREQ=WEEKLY;BYDAY=TH;UNTIL=${stamp(di(11, 26), 23, 59)}Z`, 'SUMMARY:1:1 Leo / Ari', me, att('Leo Park')]);
  vevent([`DTSTART;TZID=America/Los_Angeles:${stamp(di(1, 13), 14, 0)}`, `DTEND;TZID=America/Los_Angeles:${stamp(di(1, 13), 15, 0)}`, 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TU', 'SUMMARY:Design review', me, att('Priya Shah'), att('Leo Park')]);
  vevent([`DTSTART;TZID=America/Los_Angeles:${stamp(di(1, 6), 10, 0)}`, `DTEND;TZID=America/Los_Angeles:${stamp(di(1, 6), 11, 0)}`, 'RRULE:FREQ=MONTHLY;BYDAY=1TU;COUNT=12', 'SUMMARY:Board update', me, att('Dana Ortiz'), att('Leo Park')]);
  const FUNDS = ['Northgate', 'Fieldstone Partners', 'Bramble Capital', 'Kestrel Fund', 'Juniper Lane', 'Slow Tide', 'Copperline', 'Orchard Street', 'Halyard', 'Morrow Ventures', 'Tall Grass', 'Quarry Hill'];
  const ONE = [['Coffee with Priya', 'Priya Shah'], ['Customer call: Acme', 'Jo Lin'], ['Hiring loop', 'Sam Reyes'], ['Lunch with Nikhil', 'Nikhil Rao'], ['Office hours', 'Dana Ortiz'], ['Customer call: Pinecone Labs', 'Ana Silva'], ['Recruiter sync', 'Sam Reyes']];
  for (let i = 0; i <= end; i++) {
    if (weekend(i) || lisbon(i) || chennai(i)) continue;
    let k = poisson(fundraise(i) ? 0.9 : 1.1);
    for (; k > 0; k--) { const [t, who] = pick(ONE); const h = 10 + Math.floor(R() * 7); vevent([`DTSTART;TZID=America/Los_Angeles:${stamp(i, h, 0)}`, `DTEND;TZID=America/Los_Angeles:${stamp(i, h, 30)}`, `SUMMARY:${t}`, me, att(who)]); }
    if (fundraise(i)) {
      for (let j = 1 + poisson(1.8); j > 0; j--) {
        const h = 9 + Math.floor(R() * 8), f = pick(FUNDS);
        vevent([`DTSTART;TZID=America/Los_Angeles:${stamp(i, h, 30)}`, `DTEND;TZID=America/Los_Angeles:${stamp(i, h + 1, 0)}`, `SUMMARY:Investor intro: ${f}`, me, att(`${pick(['Morgan', 'Casey', 'Riley', 'Jamie', 'Taylor', 'Avery'])} ${f.split(' ')[0]}`)]);
        busy[i]++;
      }
    }
  }
  vevent(['DTSTART;VALUE=DATE:' + dstamp(di(3, 9)), 'DTEND;VALUE=DATE:' + dstamp(di(3, 17)), 'SUMMARY:Lisbon', 'TRANSP:TRANSPARENT']);
  vevent(['DTSTART;VALUE=DATE:' + dstamp(di(6, 2)), 'DTEND;VALUE=DATE:' + dstamp(di(6, 5)), 'SUMMARY:NYC', 'TRANSP:TRANSPARENT']);
  vevent(['DTSTART;VALUE=DATE:' + dstamp(di(8, 3)), 'DTEND;VALUE=DATE:' + dstamp(di(8, 24)), 'SUMMARY:Chennai', 'TRANSP:TRANSPARENT']);
  vevent([`DTSTART;TZID=America/Los_Angeles:${stamp(di(5, 12), 15, 0)}`, `DTEND;TZID=America/Los_Angeles:${stamp(di(5, 12), 16, 0)}`, 'SUMMARY:Vendor demo', 'ATTENDEE;CN=Ari Kumar;PARTSTAT=DECLINED:mailto:ari@example.com', att('Jo Lin')]);
  ics.push('END:VCALENDAR');

  // ---------- Netflix (one-click history: Title, Date; newest first) ----------
  const nfRows: [string, number][] = [];
  let ep = 1, season = 1;
  for (let i = di(1, 4); i <= di(1, 27); i++) for (let k = poisson(weekend(i) ? 2.2 : 0.8); k > 0 && season <= 2; k--) {
    nfRows.push([`Harbor Lights: Season ${season}: Episode ${ep}`, i]);
    if (++ep > 10) { ep = 1; season++; }
  }
  const SHOWS = ['The Orchard: Limited Series: Part', 'Dead Reckoning: Season 3: Episode', 'Small Hours: Season 1: Episode', 'Paper Moons', 'The Long Quiet', 'Saltwater: Season 2: Episode'];
  for (let i = di(2, 1); i <= end; i++) {
    if (fundraise(i)) continue;
    let l = weekend(i) ? 0.9 : 0.25;
    if (inR(i, [7, 4], [7, 26])) l *= 2.2;
    for (let k = poisson(l); k > 0; k--) {
      const s = inR(i, [7, 4], [7, 26]) && R() < 0.7 ? SHOWS[0] : pick(SHOWS);
      nfRows.push([s.includes(':') ? `${s} ${1 + Math.floor(R() * 8)}` : s, i]);
    }
  }
  nfRows.sort((a, b) => b[1] - a[1]);
  const nf = 'Title,Date\n' + nfRows.map(([t, i]) => { const d = day(i); return `"${t}","${d.getUTCMonth() + 1}/${d.getUTCDate()}/${String(year).slice(2)}"`; }).join('\n') + '\n';

  // ---------- Card statement (negative amounts are purchases) ----------
  const tx: [number, string, string, number][] = [];
  const CAFES = ['MISSION BEAN #014 SAN FRANCISCO CA', 'CORNER COFFEE CO SAN FRANCISCO CA', 'STARBUCKS STORE 09876 SAN FRANCISCO CA'];
  for (let i = 0; i <= end; i++) {
    const wk = weekend(i);
    const away = lisbon(i) || chennai(i);
    const p = away ? 0.05 : busy[i] >= 3 ? 0.85 : wk ? 0.3 : 0.28;
    if (R() < p) tx.push([i, pick(CAFES), 'Food & Drink', -(4.5 + Math.round(R() * 30) / 10)]);
    if (!away && R() < (fundraise(i) ? 0.45 : 0.2)) tx.push([i, 'UBER *TRIP HELP.UBER.COM CA', 'Travel', -(9 + Math.round(R() * 260) / 10)]);
    if (!away && R() < (fundraise(i) ? 0.3 : 0.1)) tx.push([i, 'DOORDASH*THAI BASIL', 'Food & Drink', -(22 + Math.round(R() * 180) / 10)]);
    if (R() < 0.06) tx.push([i, pick(['AMAZON MKTPL*2H4KL0', 'TRADER JOE S #236', 'WHOLE FOODS MKT 10234', 'WALGREENS #3021']), 'Shopping', -(12 + Math.round(R() * 900) / 10)]);
  }
  const monthly = (dom: number, desc: string, amt: number, from = 1, to = 12) => { for (let m = from; m <= to; m++) { const i = di(m, dom); if (i <= end) tx.push([i, desc, 'Bills & Utilities', -amt]); } };
  monthly(3, 'NETFLIX.COM 866-579-7172 CA', 15.49);
  monthly(9, 'SPOTIFY USA 877-778-1161 NY', 11.99);
  monthly(14, 'OPENAI *CHATGPT SUBSCR OPENAI.COM CA', 20, 1, 8);
  monthly(21, 'ANTHROPIC CLAUDE.AI SUBSCRIPTION', 20, 4, 12);
  monthly(5, 'NOTION LABS INC', 10);
  monthly(17, 'FIGMA MONTHLY', 15);
  monthly(1, 'GOOGLE *WORKSPACE_ACME', 14);
  tx.push([di(2, 20), 'TAP AIR PORTUGAL LISBON', 'Travel', -684.2], [di(3, 2), 'AIRBNB * HMQ8J2', 'Travel', -912.0], [di(5, 26), 'UNITED AIRLINES 0162', 'Travel', -418.6], [di(7, 10), 'AIR INDIA 0981234', 'Travel', -1386.4]);
  for (let m = 1; m <= 11; m++) tx.push([di(m, 25), 'AUTOPAY PAYMENT - THANK YOU', 'Payment', 1500]);
  tx.sort((a, b) => b[0] - a[0]);
  const fmtD = (i: number) => { const d = day(i); return `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${year}`; };
  const bank = 'Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n' + tx.map(([i, d, c, a]) => `${fmtD(i)},${fmtD(Math.min(end, i + 1))},${d},${c},${a > 0 ? 'Payment' : 'Sale'},${a.toFixed(2)},`).join('\n') + '\n';

  return {
    name: 'Ari K.', tz, year,
    files: [
      { name: 'WhatsApp Chat - Family.txt', text: famTxt },
      { name: 'WhatsApp Chat with Leo.txt', text: leoTxt },
      { name: 'WhatsApp Chat - Build Club.txt', text: clubTxt },
      { name: 'chatgpt-conversations.json', text: JSON.stringify(gpt) },
      { name: 'claude-conversations.json', text: JSON.stringify(claude) },
      { name: 'calendar.ics', text: ics.join('\r\n') + '\r\n' },
      { name: 'NetflixViewingHistory.csv', text: nf },
      { name: 'visa-ending-4417.csv', text: bank },
    ],
    places: [{ name: 'Lisbon', start: '2026-03-09', end: '2026-03-16' }, { name: 'New York', start: '2026-06-02', end: '2026-06-04' }, { name: 'Chennai', start: '2026-08-03', end: '2026-08-23' }],
    milestones: [{ date: '2026-02-07', label: 'Moved apartments' }, { date: '2026-05-18', label: 'First hire' }, { date: '2026-10-28', label: 'Closed the seed round' }],
    typed: [{ label: 'Minutes on Spotify', value: '41,203', from: 'Spotify Wrapped' }, { label: 'Duolingo streak', value: '212 days', from: 'Duolingo' }],
  };
}
