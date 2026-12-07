// Run with: npm test. Bundles the TypeScript engine with esbuild, then checks the readers and the rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';

await build({ entryPoints: ['engine/src/index.ts'], bundle: true, format: 'esm', platform: 'neutral', outfile: 'test/.engine.mjs', logLevel: 'error' });
const E = await import(pathToFileURL('test/.engine.mjs').href + '?' + Date.now());
const tz = 'America/Los_Angeles';
const wa = async (name, text) => (await E.loadFiles([{ name, data: text }], tz, 2026)).sources[0];

test('WhatsApp iPhone, US dates, 12-hour with a narrow space', async () => {
  const s = await wa('WhatsApp Chat - Family.txt', [
    '[1/2/26, 9:00:00 AM] Family: ‎Messages and calls are end-to-end encrypted.',
    '[1/15/26, 9:41:03 PM] Ari: hello',
    'a second line',
    '[1/15/26, 11:05:00 PM] Meera: ‎image omitted',
    '[2/1/26, 12:30:00 AM] Amma: Ari added Leo',
  ].join('\n'));
  assert.equal(s.events.length, 3);
  assert.equal(s.meta.system, 1);
  assert.equal(new Date(s.events[0].t).toISOString(), '2026-01-15T21:41:03.000Z');
  assert.equal(s.events[1].tag, 'media');
  assert.equal(new Date(s.events[2].t).getUTCHours(), 0, 'twelve AM is midnight');
});

test('WhatsApp Android, day first, 24-hour, chat name from the file', async () => {
  const s = await wa('WhatsApp Chat with Leo.txt', ['03/02/2026, 21:40 - Leo: hi', '15/02/2026, 08:05 - Ari: <Media omitted>', '16/02/2026, 08:06 - Ari: added the doc'].join('\n'));
  assert.equal(s.name, 'Leo');
  assert.equal(new Date(s.events[0].t).toISOString().slice(0, 16), '2026-02-03T21:40');
  assert.equal(s.events.length, 3, 'a real message containing "added" stays a message');
  assert.equal(s.meta.order, 'DM');
});

test('WhatsApp Indian locale with lower-case pm, and German dots', async () => {
  const a = await wa('a.txt', ['15/01/26, 9:41 pm - Ari: hi', '16/01/26, 9:42 am - Dev: ok'].join('\n'));
  assert.equal(new Date(a.events[0].t).getUTCHours(), 21);
  const b = await wa('b.txt', ['15.01.26, 21:41 - Ari: hi', '16.01.26, 07:00 - Jo: ok'].join('\n'));
  assert.equal(new Date(b.events[1].t).toISOString().slice(0, 16), '2026-01-16T07:00');
});

test('Ambiguous dates are read in the order that keeps the chat moving forward', async () => {
  const lines = [];
  for (let m = 1; m <= 6; m++) for (const d of [2, 5, 9]) lines.push(`${d}/${m}/26, 10:00 - A: x`);
  const s = await wa('c.txt', lines.join('\n'));
  assert.equal(s.meta.order, 'DM');
  assert.equal(new Date(s.events[0].t).toISOString().slice(0, 10), '2026-01-02');
});

test('The person common to every chat is the one who exported them', async () => {
  const L = await E.loadFiles([
    { name: 'WhatsApp Chat - A.txt', data: '1/2/26, 10:00 - Ari: x\n1/2/26, 10:01 - Bo: y\n1/2/26, 10:02 - Cy: z' },
    { name: 'WhatsApp Chat with Bo.txt', data: '1/3/26, 10:00 - Ari: x\n1/3/26, 10:01 - Bo: y' },
    { name: 'WhatsApp Chat - C.txt', data: '1/4/26, 10:00 - Ari: x\n1/4/26, 10:01 - Di: y\n1/4/26, 10:02 - Ed: y' },
  ], tz, 2026);
  assert.equal(E.guessMe(L.sources), 'Ari');
});

test('Calendar: weekly repeats with exceptions, monthly first Tuesday, UNTIL, and daylight saving', async () => {
  const ics = ['BEGIN:VCALENDAR', 'X-WR-CALNAME:ari@example.com',
    'BEGIN:VEVENT', 'UID:a', 'DTSTART;TZID=America/Los_Angeles:20260302T093000', 'DTEND;TZID=America/Los_Angeles:20260302T094500', 'RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20260330T235959Z', 'EXDATE;TZID=America/Los_Angeles:20260316T093000', 'SUMMARY:Standup', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:b', 'DTSTART;TZID=America/Los_Angeles:20260106T100000', 'DTEND;TZID=America/Los_Angeles:20260106T110000', 'RRULE:FREQ=MONTHLY;BYDAY=1TU;COUNT=3', 'SUMMARY:Board update', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:c', 'DTSTART:20260401T170000Z', 'DTEND:20260401T180000Z', 'SUMMARY:Declined thing', 'ATTENDEE;PARTSTAT=DECLINED:mailto:ari@example.com', 'END:VEVENT',
    'END:VCALENDAR'].join('\r\n');
  const s = (await E.loadFiles([{ name: 'cal.ics', data: ics }], tz, 2026)).sources[0];
  const stand = s.events.filter(e => e.what === 'Standup');
  assert.deepEqual(stand.map(e => new Date(e.t).toISOString().slice(0, 16)), ['2026-03-02T09:30', '2026-03-09T09:30', '2026-03-23T09:30', '2026-03-30T09:30'], 'same wall time across the Mar 8 change, Mar 16 skipped');
  assert.deepEqual(s.events.filter(e => e.what === 'Board update').map(e => new Date(e.t).toISOString().slice(0, 10)), ['2026-01-06', '2026-02-03', '2026-03-03']);
  assert.equal(s.events.some(e => e.what === 'Declined thing'), false);
});

test('Statements: debit columns, decimal commas, payments skipped, monthly charges found', async () => {
  const csv = ['Date;Description;Debit;Credit', '03/01/2026;NETFLIX.COM;15,49;', '03/02/2026;NETFLIX.COM;15,49;', '03/03/2026;NETFLIX.COM;15,49;', '15/03/2026;CARD PAYMENT THANK YOU;;500,00', '20/03/2026;STARBUCKS STORE 123;4,75;'].join('\n');
  const s = (await E.loadFiles([{ name: 'acct-ending-9921.csv', data: csv }], tz, 2026)).sources[0];
  assert.equal(s.name, 'Card ending 9921');
  assert.equal(s.events.length, 4);
  assert.equal(s.events.find(e => e.what === 'Starbucks').tag, 'coffee');
  assert.equal(s.meta.subscriptions[0].name, 'Netflix');
  assert.equal(s.events[0].v, 15.49);
});

test('ChatGPT and Claude exports are told apart and converted from UTC', async () => {
  const gpt = [{ title: 't', mapping: { a: { message: { author: { role: 'user' }, create_time: Date.UTC(2026, 0, 15, 5, 30) / 1000, content: { content_type: 'text' }, metadata: {} } } } }];
  const cl = [{ name: 'n', chat_messages: [{ sender: 'human', created_at: '2026-01-15T05:30:00Z' }, { sender: 'assistant', created_at: '2026-01-15T05:30:09Z' }] }];
  const L = await E.loadFiles([{ name: 'conversations.json', data: JSON.stringify(gpt) }, { name: 'conversations (1).json', data: JSON.stringify(cl) }], tz, 2026);
  const g = L.sources.find(s => s.kind === 'chatgpt'), c = L.sources.find(s => s.kind === 'claude');
  assert.equal(new Date(g.events[0].t).toISOString().slice(0, 16), '2026-01-14T21:30', '05:30 UTC is 9:30 PM the day before in Los Angeles');
  assert.equal(c.events.length, 1);
});

test('A recalled answer is found inside prose and limited to the year', () => {
  const r = E.parseRecall('Sure! Here it is:\n```json\n{"projects":[{"name":"Seed round","start":"2026-09","end":"2026-10"},{"name":"Old","start":"2025-01","end":"2025-02"}],"milestones":[{"date":"2026-05-18","label":"First hire"}]}\n```', 2026);
  assert.equal(r.projects.length, 1);
  assert.equal(r.projects[0].end, '2026-10-31');
  assert.equal(r.milestones[0].label, 'First hire');
});

test('Same files, same record', async () => {
  const make = async () => {
    const s = E.makeSample();
    const L = await E.loadFiles(s.files.map(f => ({ name: f.name, data: f.text })), s.tz, s.year);
    const r = E.buildRecord({ name: s.name, year: s.year, tz: s.tz, sources: L.sources, places: s.places, milestones: s.milestones, typed: s.typed, sample: true, asOf: Date.UTC(2026, 11, 6, 23) });
    return JSON.stringify({ c: r.catalog, t: r.tracks, i: r.insights, n: r.numbers, a: r.arche, p: r.people });
  };
  assert.equal(await make(), await make());
});

test('The sample year presses the record the demo shows', async () => {
  const s = E.makeSample();
  const L = await E.loadFiles(s.files.map(f => ({ name: f.name, data: f.text })), s.tz, s.year);
  const r = E.buildRecord({ name: s.name, year: s.year, tz: s.tz, sources: L.sources, places: s.places, milestones: s.milestones, typed: s.typed, sample: true, asOf: Date.UTC(2026, 11, 6, 23) });
  assert.equal(r.me, 'Ari');
  assert.equal(r.arche.title, 'Night Shift');
  assert.ok(r.tracks.some(t => t.title === 'The Switch'));
  assert.ok(r.tracks.some(t => t.title === 'Investor Intro Season'));
  assert.equal(r.tracks.find(t => t.kind === 'single').title, 'April 22');
  assert.equal(r.insights[0].key, 'ai-vs-chat');
  assert.equal(r.partner.name, 'Leo');
  assert.ok(!r.stats.some(st => st.ev.some(e => e.t > Date.UTC(2026, 11, 7))), 'no scheduled meetings after the export date');
});

test('A WhatsApp .zip export is opened in memory; photos inside are skipped unread', async () => {
  const fs = await import('node:fs');
  const buf = fs.readFileSync('fixtures/WhatsApp Chat - Weekend Crew.zip');
  const L = await E.loadFiles([{ name: 'WhatsApp Chat - Weekend Crew.zip', data: new Uint8Array(buf) }], tz, 2026);
  assert.equal(L.sources.length, 1);
  assert.equal(L.sources[0].name, 'Weekend Crew');
  assert.equal(L.sources[0].events.length, 3);
  assert.equal(L.sources[0].events[2].tag, 'media');
});

test('No files: a record is pressed from memory, drawn in outline and never counted', () => {
  const recall = E.parseRecall('{"projects":[{"name":"Thesis rewrite","start":"2026-02","end":"2026-05"}],"places":[{"name":"Kyoto","start":"2026-04-02","end":"2026-04-12"}],"milestones":[{"date":"2026-06-14","label":"Defended"}]}', 2026);
  assert.equal(recall.places.length, 1);
  assert.equal(recall.places[0].name, 'Kyoto');
  const rec = E.buildRecord({ name: 'Dana', year: 2026, tz, sources: [], places: [{ name: 'Lisbon', start: '2026-09-03', end: '2026-09-09' }], milestones: [], typed: [], recall, asOf: Date.UTC(2026, 11, 6) });
  assert.equal(rec.lanes.length, 0);
  assert.equal(rec.arche.title, 'From Memory');
  const kyoto = rec.tracks.find(t => t.title === 'Kyoto');
  assert.ok(kyoto && kyoto.outline, 'a recalled place is outlined');
  assert.match(kyoto.detail, /Not counted/);
  const lisbon = rec.tracks.find(t => t.title === 'Lisbon');
  assert.ok(lisbon && !lisbon.outline, 'a place you typed is your own');
  assert.ok(!rec.traits.some(x => x.key === 'day'), 'no hour-of-day claims without timed data');
});

test('Photos dropped on their own are reported, not silently ignored', async () => {
  const L = await E.loadFiles([{ name: 'IMG_0001.jpg', data: new Uint8Array([255, 216, 255, 224, 0, 0]) }], tz, 2026);
  assert.equal(L.sources.length, 0);
  assert.equal(L.skipped[0].file, 'IMG_0001.jpg');
});
