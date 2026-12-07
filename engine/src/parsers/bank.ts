// Card and bank statements as CSV. Only three columns are read: date, amount, description.
// Merchant names are cleaned with fixed rules and sorted into categories by a fixed list.

import type { Ev, Source } from '../types';
import { datePair, inferOrder, parseCSV, parseDateLoose, parseMoney, sniffDelimiter } from '../io';
import { DAY, midnight } from '../time';

const DATE_H = /^(transaction date|trans\.? date|date|posted date|posting date|value date|txn date|booking date)$/i;
const DESC_H = /^(description|merchant|merchant name|payee|name|details|narration|transaction details|memo|particulars|transaction description)$/i;
const AMT_H = /^(amount|transaction amount|amount \(.*\)|value)$/i;
const DEBIT_H = /^(debit|debit amount|withdrawal|withdrawal amt\.?|withdrawals|money out|paid out|dr)$/i;
const CREDIT_H = /^(credit|credit amount|deposit|deposit amt\.?|deposits|money in|paid in|cr)$/i;

export function looksLikeStatement(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const h = rows[i].map(x => x.trim());
    if (h.some(x => DATE_H.test(x)) && h.some(x => DESC_H.test(x)) && h.some(x => AMT_H.test(x) || DEBIT_H.test(x))) return i;
  }
  return -1;
}

// name, category, and the patterns that identify it in a statement line
const KNOWN: [string, string, RegExp][] = [
  ['Starbucks', 'coffee', /starbucks/i], ['Blue Bottle', 'coffee', /blue ?bottle/i], ['Philz', 'coffee', /philz/i],
  ["Peet's", 'coffee', /peet'?s/i], ['Tim Hortons', 'coffee', /tim ?hortons/i], ['Dunkin', 'coffee', /dunkin/i],
  ['Costa', 'coffee', /costa coffee/i], ['Third Wave', 'coffee', /third wave/i], ['Blue Tokai', 'coffee', /blue tokai/i],
  ['Uber Eats', 'delivery', /uber\s*\*?\s*eats/i], ['DoorDash', 'delivery', /doordash/i], ['Swiggy', 'delivery', /swiggy/i], ['Zomato', 'delivery', /zomato/i], ['Instacart', 'groceries', /instacart/i],
  ['Uber', 'rides', /\buber\b/i], ['Lyft', 'rides', /\blyft\b/i], ['Ola', 'rides', /\bola\b/i], ['Waymo', 'rides', /waymo/i], ['BART', 'transit', /\bbart\b|clipper/i],
  ['Amazon', 'shopping', /amazon|amzn/i], ['Target', 'shopping', /\btarget\b/i], ['Costco', 'groceries', /costco/i],
  ['Whole Foods', 'groceries', /whole ?foods/i], ["Trader Joe's", 'groceries', /trader joe/i], ['Safeway', 'groceries', /safeway/i],
  ['Netflix', 'subscriptions', /netflix/i], ['Spotify', 'subscriptions', /spotify/i], ['ChatGPT', 'subscriptions', /openai|chatgpt/i],
  ['Claude', 'subscriptions', /anthropic|claude\.ai/i], ['Apple', 'subscriptions', /apple\.com|itunes/i], ['Google', 'subscriptions', /google \*|google\s?(one|storage|workspace|gsuite)/i],
  ['Notion', 'subscriptions', /notion/i], ['Figma', 'subscriptions', /figma/i], ['YouTube', 'subscriptions', /youtube/i], ['Duolingo', 'subscriptions', /duolingo/i],
  ['United', 'flights', /united airlines|\bunited\b.*air/i], ['Delta', 'flights', /delta air/i], ['Alaska Airlines', 'flights', /alaska air/i],
  ['American Airlines', 'flights', /american air/i], ['Air India', 'flights', /air india/i], ['IndiGo', 'flights', /indigo/i], ['Air Canada', 'flights', /air canada/i],
  ['British Airways', 'flights', /british airways/i], ['TAP', 'flights', /\btap air/i],
  ['Airbnb', 'stays', /airbnb/i], ['Marriott', 'stays', /marriott/i], ['Hilton', 'stays', /hilton/i], ['Hyatt', 'stays', /hyatt/i],
  ['Walgreens', 'pharmacy', /walgreens/i], ['CVS', 'pharmacy', /\bcvs\b/i],
  ['Chevron', 'fuel', /chevron/i], ['Shell', 'fuel', /\bshell\b/i],
];
const SKIP = /payment.*thank|autopay|online payment|credit card payment|transfer (to|from)|interest charge|statement credit|cashback|refund/i;

export function cleanMerchant(desc: string): { name: string; cat: string } {
  for (const [name, cat, re] of KNOWN) if (re.test(desc)) return { name, cat };
  let s = desc
    .replace(/^(sq|tst|sp|py|pp|paypal|pos|dd|ach|debit card purchase|purchase authorized on \d\d\/\d\d|card purchase|upi|imps|neft|recurring payment)\s*[*:\-\/]?\s*/i, '')
    .replace(/\s*[*#]\s*\w*\d\w*/g, ' ')
    .replace(/\b(x{2,}|\*{2,})\d{2,}\b/gi, ' ')
    .replace(/\b\d{3,}\b/g, ' ')
    .replace(/\b(san francisco|sf|new york|ny|los angeles|seattle|chennai|bengaluru|bangalore|mumbai|toronto|london|lisbon|ca|wa|on)\b\.?$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  s = s.split(/\s{2,}| - /)[0].trim();
  if (!s) s = desc.trim();
  const name = s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).slice(0, 32);
  return { name, cat: 'other' };
}

export function parseStatement(text: string, fileName: string): Source | null {
  const delim = sniffDelimiter(text);
  const rows = parseCSV(text, delim);
  const hi = looksLikeStatement(rows);
  if (hi < 0) return null;
  const h = rows[hi].map(x => x.trim());
  const iDate = h.findIndex(x => DATE_H.test(x));
  const iDesc = h.findIndex(x => DESC_H.test(x));
  const iAmt = h.findIndex(x => AMT_H.test(x));
  const iDebit = h.findIndex(x => DEBIT_H.test(x));
  const iCredit = h.findIndex(x => CREDIT_H.test(x));
  const body = rows.slice(hi + 1).filter(r => r.length > Math.max(iDate, iDesc));
  const decimalComma = delim === ';' && body.slice(0, 20).some(r => /\d,\d{2}$/.test((r[iAmt] ?? r[iDebit] ?? '').trim()));
  const order = inferOrder(body.map(r => datePair(r[iDate] || '')).filter(Boolean) as [number, number][]);

  // Which sign means money out? Use a debit column if present; otherwise, whichever sign is more common is spending.
  let signOut = -1;
  if (iDebit < 0 && iAmt >= 0) {
    let neg = 0, pos = 0;
    for (const r of body) { const v = parseMoney(r[iAmt], decimalComma); if (v < 0) neg++; else if (v > 0) pos++; }
    signOut = neg >= pos ? -1 : 1;
  }

  const events: Ev[] = [];
  for (const r of body) {
    const desc = (r[iDesc] || '').trim();
    if (!desc || SKIP.test(desc)) continue;
    const t = parseDateLoose(r[iDate] || '', order ?? 'MD');
    if (isNaN(t)) continue;
    let out = 0;
    if (iDebit >= 0) out = Math.abs(parseMoney(r[iDebit], decimalComma)) || 0;
    else {
      const v = parseMoney(r[iAmt], decimalComma);
      if (isNaN(v)) continue;
      out = signOut < 0 ? (v < 0 ? -v : 0) : (v > 0 ? v : 0);
    }
    if (!(out > 0)) continue;
    const { name, cat } = cleanMerchant(desc);
    events.push({ t: midnight(t) + 12 * 3.6e6, v: Math.round(out * 100) / 100, what: name, tag: cat, nt: true });
  }
  if (events.length < 3) return null;
  events.sort((a, b) => a.t - b.t);
  const label = /(?:ending|card|acct|account|x{2,}|\*{2,})[\s_-]*(\d{4})(?!\d)/i.exec(fileName)?.[1];
  return {
    id: 'bank:' + fileName, kind: 'bank', name: label ? `Card ending ${label}` : 'Card statement',
    unit: 'purchases', valueUnit: 'money', events,
    coverage: {
      start: midnight(events[0].t), end: midnight(events[events.length - 1].t),
      notes: ['Statements give dates, not times, so purchases stay out of the hour-of-day counts.'],
    },
    meta: { subscriptions: subscriptions(events) },
  };
}

/** A merchant charged at least 3 times, about a month apart, for about the same amount. */
export function subscriptions(events: Ev[]): { name: string; amount: number; n: number }[] {
  const by = new Map<string, Ev[]>();
  for (const e of events) { const k = e.what!; if (!by.has(k)) by.set(k, []); by.get(k)!.push(e); }
  const out: { name: string; amount: number; n: number }[] = [];
  for (const [name, list] of by) {
    if (list.length < 3) continue;
    const amounts = new Map<number, Ev[]>();
    for (const e of list) {
      const key = [...amounts.keys()].find(a => Math.abs(a - e.v) <= Math.max(1, a * 0.1)) ?? e.v;
      if (!amounts.has(key)) amounts.set(key, []);
      amounts.get(key)!.push(e);
    }
    for (const [amount, same] of amounts) {
      if (same.length < 3) continue;
      const gaps = same.slice(1).map((e, i) => (e.t - same[i].t) / DAY);
      const monthly = gaps.filter(g => g >= 25 && g <= 35).length;
      if (monthly >= Math.max(2, gaps.length * 0.6)) out.push({ name, amount, n: same.length });
    }
  }
  return out.sort((a, b) => b.amount * b.n - a.amount * a.n);
}
