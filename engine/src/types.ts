// Shared shapes. Every event carries a LOCAL wall-clock time encoded as a UTC epoch
// (Date.UTC(y, m, d, h, mi, s)), so all bucketing uses getUTC* and never the machine's zone.

export type Kind =
  | 'whatsapp' | 'chatgpt' | 'claude' | 'netflix' | 'spotify'
  | 'calendar' | 'bank' | 'recall';

export interface Ev {
  t: number;          // local wall clock, UTC-encoded ms
  v: number;          // 1 for a count, or minutes / hours / money
  who?: string[];     // people on this event (sender, attendees)
  what?: string;      // the thing (chat, show, merchant, artist, conversation, meeting kind)
  tag?: string;       // media | allday | coffee | rides | ... | deleted
  mine?: boolean;     // sent by the person whose year this is
  nt?: boolean;       // no time of day in the source (date only)
}

export interface Coverage {
  start: number;      // first covered day (local ms, midnight)
  end: number;        // last covered day (local ms, midnight)
  notes: string[];    // plain sentences shown in the liner notes
  capped?: boolean;   // the source silently truncated (WhatsApp 40,000 cap)
}

export interface Source {
  id: string;
  kind: Kind;
  name: string;       // what the person calls it: "Family", "ChatGPT", "Visa ending 4417"
  unit: string;       // messages | prompts | episodes | plays | meetings | purchases
  valueUnit?: string; // minutes | hours | money
  events: Ev[];
  coverage: Coverage;
  meta: Record<string, any>;
}

export interface Place { name: string; start: string; end: string }      // ISO dates
export interface Milestone { date: string; label: string }
export interface Typed { label: string; value: string; from?: string }    // a recap number you typed in

export interface Recall {                                                 // pasted from your own AI
  projects: { name: string; start: string; end: string }[];
  places: Place[];
  milestones: Milestone[];
}

export interface Inputs {
  name: string;
  year: number;
  tz: string;
  me?: string;              // your name as it appears in WhatsApp
  sources: Source[];
  places: Place[];
  milestones: Milestone[];
  typed: Typed[];
  recall?: Recall;
  sample?: boolean;
  asOf?: number;            // local wall clock of "now"; scheduled meetings after it are not part of the record
}
