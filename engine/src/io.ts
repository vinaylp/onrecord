// File plumbing with no dependencies: ZIP reading, CSV parsing, number and date sniffing.

export interface ZipEntry { name: string; size: number; read(): Promise<Uint8Array> }

/** Minimal ZIP reader (stored + deflate, ZIP64 offsets). Uses the platform's DecompressionStream. */
export async function unzip(buf: ArrayBuffer): Promise<ZipEntry[]> {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('This is not a ZIP file.');
  let count = dv.getUint16(eocd + 10, true);
  let cd = dv.getUint32(eocd + 16, true);
  if (cd === 0xffffffff || count === 0xffff) {
    const loc = eocd - 20;
    if (loc >= 0 && dv.getUint32(loc, true) === 0x07064b50) {
      const z = Number(dv.getBigUint64(loc + 8, true));
      if (dv.getUint32(z, true) === 0x06064b50) {
        count = Number(dv.getBigUint64(z + 32, true));
        cd = Number(dv.getBigUint64(z + 48, true));
      }
    }
  }
  const dec = new TextDecoder('utf-8');
  const out: ZipEntry[] = [];
  let p = cd;
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    let csize = dv.getUint32(p + 20, true);
    let usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    let lho = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    if (csize === 0xffffffff || usize === 0xffffffff || lho === 0xffffffff) {
      let e = p + 46 + nlen;
      const end = e + xlen;
      while (e + 4 <= end) {
        const id = dv.getUint16(e, true), sz = dv.getUint16(e + 2, true);
        if (id === 1) {
          let q = e + 4;
          if (usize === 0xffffffff) { usize = Number(dv.getBigUint64(q, true)); q += 8; }
          if (csize === 0xffffffff) { csize = Number(dv.getBigUint64(q, true)); q += 8; }
          if (lho === 0xffffffff) lho = Number(dv.getBigUint64(q, true));
        }
        e += 4 + sz;
      }
    }
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || name.startsWith('__MACOSX/')) continue;
    const ln = dv.getUint16(lho + 26, true), lx = dv.getUint16(lho + 28, true);
    const start = lho + 30 + ln + lx;
    const m = method, cs = csize;
    out.push({
      name, size: usize,
      read: async () => {
        const data = u8.subarray(start, start + cs);
        if (m === 0) return data;
        if (m !== 8) throw new Error(`${name} uses a compression this reader does not support.`);
        const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      },
    });
  }
  return out;
}

export function sniffDelimiter(text: string): string {
  const head = text.split(/\r?\n/).slice(0, 8).join('\n');
  let best = ',', n = -1;
  for (const d of [',', ';', '\t', '|']) {
    const c = head.split(d).length;
    if (c > n) { n = c; best = d; }
  }
  return best;
}

export function parseCSV(text: string, delim?: string): string[][] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const d = delim ?? sniffDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += ch;
    } else if (ch === '"' && f === '') q = true;
    else if (ch === d) { row.push(f); f = ''; }
    else if (ch === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (ch !== '\r') f += ch;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}

/** "1,234.56", "-$12.00", "(12.00)", "1.234,56", "₹1,23,456" → number. NaN when not a number. */
export function parseMoney(s: string, decimalComma = false): number {
  if (!s) return NaN;
  let x = s.trim();
  let neg = false;
  if (/^\(.*\)$/.test(x)) { neg = true; x = x.slice(1, -1); }
  if (/^-|-$|\bDR\b/i.test(x)) neg = true;
  x = x.replace(/[^\d.,]/g, '');
  if (!x) return NaN;
  if (decimalComma) x = x.replace(/\./g, '').replace(',', '.');
  else x = x.replace(/,/g, '');
  const v = parseFloat(x);
  return neg ? -v : v;
}

const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

export type DateOrder = 'MD' | 'DM';

/** Collect the numeric date fields of many strings and decide month/day order. Null when nothing settles it. */
export function inferOrder(pairs: [number, number][]): DateOrder | null {
  let dm = false, md = false;
  for (const [a, b] of pairs) { if (a > 12) dm = true; if (b > 12) md = true; }
  if (dm && !md) return 'DM';
  if (md && !dm) return 'MD';
  if (!pairs.length) return null;
  // Still ambiguous: the order under which the dates mostly move forward wins.
  const inv = (o: DateOrder) => {
    let n = 0, prev = -1;
    for (const [a, b] of pairs) {
      const k = o === 'MD' ? a * 40 + b : b * 40 + a;
      if (k < prev) n++;
      prev = k;
    }
    return n;
  };
  const im = inv('MD'), id = inv('DM');
  if (im === id) return null;
  return im < id ? 'MD' : 'DM';
}

/** Parse a date (and optional time) into a UTC-encoded wall clock. Returns NaN when it is not a date. */
export function parseDateLoose(s: string, order: DateOrder | null = 'MD'): number {
  const x = s.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(x);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 12), +(m[5] ?? 0), +(m[6] ?? 0));
  m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/.exec(x);
  if (m) {
    let a = +m[1], b = +m[2], y = +m[3];
    if (y < 100) y += 2000;
    const [mo, d] = (order ?? 'MD') === 'MD' ? [a, b] : [b, a];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return NaN;
    return Date.UTC(y, mo - 1, d, 12);
  }
  m = /^(\d{1,2})[\s\-]([A-Za-z]{3,9})[\s\-,]+(\d{2,4})/.exec(x);
  if (m && MON[m[2].slice(0, 3).toLowerCase()]) {
    let y = +m[3]; if (y < 100) y += 2000;
    return Date.UTC(y, MON[m[2].slice(0, 3).toLowerCase()] - 1, +m[1], 12);
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(x);
  if (m && MON[m[1].slice(0, 3).toLowerCase()]) return Date.UTC(+m[3], MON[m[1].slice(0, 3).toLowerCase()] - 1, +m[2], 12);
  return NaN;
}

export function datePair(s: string): [number, number] | null {
  const m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/.exec(s.trim());
  return m ? [+m[1], +m[2]] : null;
}

export const decodeText = (u8: Uint8Array): string => new TextDecoder('utf-8').decode(u8);
