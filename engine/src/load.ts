// Routes dropped files to the right reader. ZIPs are opened in memory; media inside them is skipped unread.

import type { Recall, Source } from './types';
import { decodeText, parseCSV, unzip } from './io';
import { chatNameFrom, looksLikeWhatsApp, parseWhatsApp } from './parsers/whatsapp';
import { isChatGPT, isClaude, parseChatGPT, parseClaude } from './parsers/ai';
import { isSpotify, looksLikeNetflix, parseNetflix, parseSpotify } from './parsers/media';
import { looksLikeICS, parseICS } from './parsers/calendar';
import { looksLikeStatement, parseStatement } from './parsers/bank';
import { isRecallJSON, parseRecall } from './parsers/recall';

export interface InFile { name: string; data: ArrayBuffer | Uint8Array | string }
export interface Found { file: string; label: string; detail: string }
export interface Loaded { sources: Source[]; recall?: Recall; found: Found[]; skipped: Found[] }

const SKIP_EXT = /\.(jpe?g|png|gif|webp|heic|mp4|mov|opus|ogg|m4a|mp3|pdf|vcf|webm|wav|html?|css|js)$/i;
const n = (x: number) => x.toLocaleString('en-US');

export async function loadFiles(files: InFile[], tz: string, year: number): Promise<Loaded> {
  const sources: Source[] = [];
  const found: Found[] = [];
  const skipped: Found[] = [];
  const spotify: any[][] = [];
  const spotifyFiles: string[] = [];
  const ics: { name: string; text: string }[] = [];
  let recall: Recall | undefined;

  const bytesOf = (d: InFile['data']) => typeof d === 'string' ? new TextEncoder().encode(d) : d instanceof Uint8Array ? d : new Uint8Array(d);

  async function one(name: string, u8: Uint8Array, zipName?: string): Promise<void> {
    const base = name.split('/').pop() || name;
    if (u8.length > 4 && u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04) {
      const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
      let entries;
      try { entries = await unzip(ab); } catch (e: any) { skipped.push({ file: base, label: 'Unreadable ZIP', detail: e.message }); return; }
      for (const e of entries) {
        if (SKIP_EXT.test(e.name)) continue;
        await one(e.name, await e.read(), base);
      }
      return;
    }
    if (SKIP_EXT.test(base)) { if (!zipName) skipped.push({ file: base, label: 'Not read', detail: 'Photos, media and documents are skipped without being opened.' }); return; }
    const text = decodeText(u8);
    const lower = base.toLowerCase();

    if (lower.endsWith('.txt') || lower.endsWith('.text')) {
      if (looksLikeWhatsApp(text)) {
        const chat = chatNameFrom(base) ?? (zipName ? chatNameFrom(zipName) : null) ?? `Chat ${sources.filter(s => s.kind === 'whatsapp').length + 1}`;
        const s = parseWhatsApp(text, chat);
        sources.push(s);
        found.push({ file: zipName ?? base, label: `WhatsApp: ${chat}`, detail: `${n(s.events.length)} messages` });
      } else if (!zipName) skipped.push({ file: base, label: 'Not a WhatsApp export', detail: 'A WhatsApp export starts every line with a date and time.' });
      return;
    }
    if (lower.endsWith('.ics') || looksLikeICS(text)) { ics.push({ name: base, text }); return; }
    if (lower.endsWith('.csv')) {
      const rows = parseCSV(text);
      if (looksLikeNetflix(rows)) {
        const s = parseNetflix(text, tz);
        if (s) { sources.push(s); found.push({ file: zipName ?? base, label: 'Netflix', detail: `${n(s.events.length)} titles watched` }); }
        return;
      }
      if (looksLikeStatement(rows) >= 0) {
        const s = parseStatement(text, base);
        if (s) { sources.push(s); found.push({ file: base, label: s.name, detail: `${n(s.events.length)} purchases` }); return; }
      }
      if (!zipName) skipped.push({ file: base, label: 'Unrecognised CSV', detail: 'Expected a Netflix history or a statement with date, description and amount columns.' });
      return;
    }
    if (lower.endsWith('.json')) {
      let j: any;
      try { j = JSON.parse(text); } catch { if (!zipName) skipped.push({ file: base, label: 'Broken JSON', detail: 'The file did not parse.' }); return; }
      if (isChatGPT(j)) { const s = parseChatGPT(j, tz); sources.push(s); found.push({ file: zipName ?? base, label: 'ChatGPT', detail: `${n(s.events.length)} prompts in ${n(s.meta.conversations)} chats` }); return; }
      if (isClaude(j)) { const s = parseClaude(j, tz); sources.push(s); found.push({ file: zipName ?? base, label: 'Claude', detail: `${n(s.events.length)} prompts in ${n(s.meta.conversations)} chats` }); return; }
      if (isSpotify(j)) { spotify.push(j); spotifyFiles.push(base); return; }
      if (isRecallJSON(j)) { recall = parseRecall(text, year) ?? recall; if (recall) found.push({ file: base, label: 'Recalled by your AI', detail: `${recall.projects.length} projects, ${recall.milestones.length} milestones` }); return; }
      if (!zipName) skipped.push({ file: base, label: 'Unrecognised JSON', detail: 'Expected a ChatGPT, Claude or Spotify export.' });
      return;
    }
    if (!zipName) skipped.push({ file: base, label: 'Unsupported file', detail: 'Try a WhatsApp .txt or .zip, conversations.json, an .ics, or a CSV.' });
  }

  for (const f of files) await one(f.name, bytesOf(f.data));

  if (spotify.length) {
    const s = parseSpotify(spotify, tz);
    if (s.events.length) { sources.push(s); found.push({ file: spotifyFiles.join(', '), label: 'Spotify', detail: `${n(s.events.length)} plays` }); }
  }
  if (ics.length) {
    const parts = ics.map(f => parseICS(f.text, tz, year));
    const seen = new Set<string>();
    const s = parts[0];
    s.events = parts.flatMap(p => p.events).filter(e => { const k = e.t + '|' + e.what; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.t - b.t);
    s.meta.allDay = parts.flatMap(p => p.meta.allDay);
    s.coverage.notes = [...new Set(parts.flatMap(p => p.coverage.notes))];
    if (s.events.length) { s.coverage.start = Math.floor(s.events[0].t / 864e5) * 864e5; s.coverage.end = Math.floor(s.events[s.events.length - 1].t / 864e5) * 864e5; }
    sources.push(s);
    found.push({ file: ics.map(f => f.name).join(', '), label: 'Calendar', detail: `${n(s.events.length)} meetings` });
  }
  // Monthly statements for the same card become one source.
  const banks = sources.filter(s => s.kind === 'bank');
  const merged = new Map<string, Source>();
  for (const b of banks) {
    const m = merged.get(b.name);
    if (!m) { merged.set(b.name, b); continue; }
    const seen = new Set(m.events.map(e => e.t + '|' + e.v + '|' + e.what));
    m.events.push(...b.events.filter(e => !seen.has(e.t + '|' + e.v + '|' + e.what)));
    m.events.sort((a, c) => a.t - c.t);
    m.coverage.start = Math.min(m.coverage.start, b.coverage.start);
    m.coverage.end = Math.max(m.coverage.end, b.coverage.end);
  }
  const out = sources.filter(s => s.kind !== 'bank').concat([...merged.values()]);
  return { sources: out, recall, found, skipped };
}

export { parseRecall };
