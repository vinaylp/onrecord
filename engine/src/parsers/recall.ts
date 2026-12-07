// The optional AI path. The person pastes our prompt into their own ChatGPT, Claude or Grok and pastes the
// answer back. Nothing here is counted: it is drawn in outline and labelled as recalled.

import type { Milestone, Recall } from '../types';

export const RECALL_PROMPT = (year: number) => `From what you remember of our conversations, list what I worked on or went through in ${year}.

Reply with only this JSON, no other text:
{
  "projects": [ { "name": "short name, 1 to 4 words", "start": "${year}-MM", "end": "${year}-MM" } ],
  "places": [ { "name": "city", "start": "${year}-MM-DD", "end": "${year}-MM-DD" } ],
  "milestones": [ { "date": "${year}-MM-DD", "label": "short label, 1 to 5 words" } ]
}

Rules: at most 8 projects, 6 places and 6 milestones. Places are trips away from home that I mentioned. Only include what you actually remember from our chats; leave a list empty rather than guess. Use my words for names. No health, relationship or money details.`;

/** Finds the first JSON object in a pasted reply (which may include prose or code fences) and validates it. */
export function parseRecall(text: string, year: number): Recall | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let depth = 0, end = -1, inS = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inS = false; continue; }
    if (c === '"') inS = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return null;
  let j: any;
  try { j = JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  const month = (s: any, last: boolean): string | null => {
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(s ?? '').trim());
    if (!m || +m[1] !== year || +m[2] < 1 || +m[2] > 12) return null;
    if (m[3]) return m[0];
    const d = last ? new Date(Date.UTC(year, +m[2], 0)).getUTCDate() : 1;
    return `${m[1]}-${m[2]}-${String(d).padStart(2, '0')}`;
  };
  const clip = (s: any, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const projects = (Array.isArray(j.projects) ? j.projects : []).slice(0, 8).map((p: any) => {
    const a = month(p.start, false), b = month(p.end ?? p.start, true);
    return a && b && clip(p.name, 40) ? { name: clip(p.name, 40), start: a, end: b < a ? a : b } : null;
  }).filter(Boolean) as Recall['projects'];
  const milestones = (Array.isArray(j.milestones) ? j.milestones : []).slice(0, 6).map((m: any) => {
    const d = month(m.date, false);
    return d && clip(m.label, 40) ? { date: d, label: clip(m.label, 40) } : null;
  }).filter(Boolean) as Milestone[];
  const places = (Array.isArray(j.places) ? j.places : []).slice(0, 6).map((p: any) => {
    const a = month(p.start, false), b = month(p.end ?? p.start, true);
    return a && b && clip(p.name, 30) ? { name: clip(p.name, 30), start: a, end: b < a ? a : b } : null;
  }).filter(Boolean) as Recall['places'];
  if (!projects.length && !milestones.length && !places.length) return null;
  return { projects, places, milestones };
}

export const isRecallJSON = (j: any): boolean => !!j && typeof j === 'object' && !Array.isArray(j) && (Array.isArray(j.projects) || Array.isArray(j.milestones) || Array.isArray(j.places)) && !j.onrecord;
