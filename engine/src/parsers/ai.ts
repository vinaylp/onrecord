// ChatGPT and Claude data exports. Both name the file conversations.json; the shape tells them apart.
// Both store UTC instants, converted here to the person's zone before anything is counted.

import type { Ev, Source } from '../types';
import { midnight, toLocal } from '../time';

export const isChatGPT = (j: any): boolean => Array.isArray(j) && j.length > 0 && typeof j[0] === 'object' && 'mapping' in j[0];
export const isClaude = (j: any): boolean => Array.isArray(j) && j.length > 0 && typeof j[0] === 'object' && 'chat_messages' in j[0];

function wrap(kind: 'chatgpt' | 'claude', name: string, events: Ev[], meta: Record<string, any>): Source {
  events.sort((a, b) => a.t - b.t);
  return {
    id: kind, kind, name, unit: 'prompts', events,
    coverage: {
      start: events.length ? midnight(events[0].t) : 0,
      end: events.length ? midnight(events[events.length - 1].t) : 0,
      notes: [],
    },
    meta,
  };
}

export function parseChatGPT(convs: any[], tz: string): Source {
  const events: Ev[] = [];
  const models = new Map<string, number>();
  let conversations = 0;
  for (const c of convs) {
    const title = (c.title || 'Untitled').trim();
    let any = false;
    for (const node of Object.values<any>(c.mapping || {})) {
      const m = node?.message;
      if (!m) continue;
      const role = m.author?.role;
      if (role === 'assistant' && m.metadata?.model_slug) models.set(m.metadata.model_slug, (models.get(m.metadata.model_slug) ?? 0) + 1);
      if (role !== 'user' || !m.create_time) continue;
      if (m.metadata?.is_visually_hidden_from_conversation) continue;
      if (m.content?.content_type === 'user_editable_context') continue;
      events.push({ t: toLocal(Math.round(m.create_time * 1000), tz), v: 1, what: title });
      any = true;
    }
    if (any) conversations++;
  }
  return wrap('chatgpt', 'ChatGPT', events, { conversations, models: [...models.entries()].sort((a, b) => b[1] - a[1]) });
}

export function parseClaude(convs: any[], tz: string): Source {
  const events: Ev[] = [];
  let conversations = 0;
  for (const c of convs) {
    const title = (c.name || 'Untitled').trim();
    let any = false;
    for (const m of c.chat_messages || []) {
      if (m.sender !== 'human' || !m.created_at) continue;
      const utc = Date.parse(m.created_at);
      if (isNaN(utc)) continue;
      events.push({ t: toLocal(utc, tz), v: 1, what: title });
      any = true;
    }
    if (any) conversations++;
  }
  return wrap('claude', 'Claude', events, { conversations });
}
