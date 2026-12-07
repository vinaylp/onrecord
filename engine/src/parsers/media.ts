// Netflix viewing history (both the one-click CSV and the full data download) and Spotify listening history.

import type { Ev, Source } from '../types';
import { datePair, inferOrder, parseCSV, parseDateLoose } from '../io';
import { midnight, toLocal } from '../time';

export function looksLikeNetflix(rows: string[][]): 'simple' | 'full' | null {
  const h = rows[0]?.map(x => x.trim().toLowerCase()) ?? [];
  if (h[0] === 'title' && h[1] === 'date') return 'simple';
  if (h.includes('profile name') && h.includes('start time') && h.includes('title')) return 'full';
  return null;
}

/** "Show: Season 2: Episode 4" → "Show". Films keep their title. */
export function showOf(title: string): string {
  const parts = title.split(': ');
  if (parts.length >= 3) return parts[0];
  if (parts.length === 2 && /\b(season|series|part|volume|chapter|episode|limited|collection|book)\b/i.test(parts[1])) return parts[0];
  return title;
}

function wrap(events: Ev[], notes: string[], meta: Record<string, any>, kind: 'netflix' | 'spotify', name: string, unit: string, valueUnit?: string): Source {
  events.sort((a, b) => a.t - b.t);
  return {
    id: kind, kind, name, unit, valueUnit, events,
    coverage: {
      start: events.length ? midnight(events[0].t) : 0,
      end: events.length ? midnight(events[events.length - 1].t) : 0,
      notes,
    },
    meta,
  };
}

export function parseNetflix(text: string, tz: string): Source | null {
  const rows = parseCSV(text);
  const shape = looksLikeNetflix(rows);
  if (!shape) return null;
  const events: Ev[] = [];
  const notes: string[] = [];
  const meta: Record<string, any> = { shape };
  if (shape === 'simple') {
    const body = rows.slice(1).filter(r => r.length >= 2 && r[0]);
    const order = inferOrder(body.map(r => datePair(r[1])).filter(Boolean) as [number, number][]);
    for (const r of body) {
      const t = parseDateLoose(r[1], order ?? 'MD');
      if (isNaN(t)) continue;
      events.push({ t, v: 1, what: showOf(r[0]), nt: true });
    }
    notes.push('Netflix\'s one-click history has dates but no times, so Netflix stays out of the hour-of-day counts.');
  } else {
    const h = rows[0].map(x => x.trim().toLowerCase());
    const ix = (k: string) => h.indexOf(k);
    const [iP, iS, iD, iT, iX] = [ix('profile name'), ix('start time'), ix('duration'), ix('title'), ix('supplemental video type')];
    const byProfile = new Map<string, number>();
    const body = rows.slice(1);
    for (const r of body) if (!(r[iX] || '').trim()) byProfile.set(r[iP], (byProfile.get(r[iP]) ?? 0) + 1);
    const profiles = [...byProfile.entries()].sort((a, b) => b[1] - a[1]);
    const mine = profiles[0]?.[0];
    meta.profiles = profiles;
    for (const r of body) {
      if ((r[iX] || '').trim() || r[iP] !== mine) continue;
      const utc = Date.parse(r[iS].trim().replace(' ', 'T') + 'Z');
      if (isNaN(utc)) continue;
      const [hh, mm, ss] = (r[iD] || '0:0:0').split(':').map(Number);
      const minutes = (hh || 0) * 60 + (mm || 0) + (ss || 0) / 60;
      if (minutes < 2) continue;
      events.push({ t: toLocal(utc, tz), v: minutes, what: showOf(r[iT]) });
    }
    if (profiles.length > 1) notes.push(`Netflix had ${profiles.length} profiles; this record uses ${mine}, the one with the most viewing.`);
  }
  return wrap(events, notes, meta, 'netflix', 'Netflix', 'episodes', shape === 'full' ? 'minutes' : undefined);
}

export function isSpotify(j: any): 'basic' | 'extended' | null {
  if (!Array.isArray(j) || !j.length || typeof j[0] !== 'object') return null;
  if ('endTime' in j[0] && 'msPlayed' in j[0]) return 'basic';
  if ('ts' in j[0] && 'ms_played' in j[0]) return 'extended';
  return null;
}

/** Spotify writes stream end times in UTC. A play under 30 seconds is not counted. */
export function parseSpotify(arrays: any[][], tz: string): Source {
  const events: Ev[] = [];
  let shape = 'basic';
  for (const arr of arrays) {
    const s = isSpotify(arr);
    if (!s) continue;
    shape = s;
    for (const x of arr) {
      const ms = s === 'basic' ? x.msPlayed : x.ms_played;
      if (!ms || ms < 30000) continue;
      const utc = s === 'basic' ? Date.parse(String(x.endTime).replace(' ', 'T') + ':00Z') : Date.parse(x.ts);
      if (isNaN(utc)) continue;
      const what = s === 'basic' ? (x.artistName || x.podcastName) : (x.master_metadata_album_artist_name || x.episode_show_name);
      if (!what) continue;
      events.push({ t: toLocal(utc, tz), v: ms / 60000, what, tag: (x.podcastName || x.episode_show_name) ? 'podcast' : 'music' });
    }
  }
  const notes = shape === 'basic' ? ['Spotify\'s account data covers the last year of listening.'] : [];
  return wrap(events, notes, { shape }, 'spotify', 'Spotify', 'plays', 'minutes');
}
