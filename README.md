# On Record

Your year, pressed into one record, from the exports you already have.

On Record starts from what you and your AI remember, then reads the exports you already have (ChatGPT and Claude, calendar, Netflix, Spotify, a WhatsApp chat), counts them on your own device, and presses one record of the year. Each app is a ring of grooves, each mark is a day, and the days an app kept nothing stay blank. Trips, stretches that came and went, and the biggest day become tracks.

<p>
<img src="docs/sample-cover.jpg" width="360" alt="Sample cover: Night Shift by Ari K., 2026">
<img src="docs/sample-track.jpg" width="202" alt="Sample story card: Lisbon, Mar 9 to Mar 16">
<img src="docs/sample-back.jpg" width="202" alt="Sample back cover with the tracklist">
</p>

The record above is the built-in sample: generated files for a made-up person, read by the same code that reads yours.

## Use it

- **One file, offline.** Run `npm install && npm run build`, then open `web/dist/onrecord.html` in any browser. Everything, fonts included, is inside that file, and its security policy (`connect-src 'none'`) makes the browser refuse any network request.
- **Chrome extension.** The same app, installed. See [extension/README.md](extension/README.md).

## Start with no files

Type your name, ask your own ChatGPT, Claude or Grok what it remembers with [the recall prompt](prompts/recall.md), and paste its answer back. Add trips with dates, milestones, and numbers from recaps you already got (Spotify minutes, a Duolingo streak). That is enough to press a record, called From Memory: recalled tracks are drawn in outline and marked as recalled, typed ones are marked as typed, and nothing is counted until you add an export.

## Add exports, offline

The drop zone stays locked until the browser is offline: turn off Wi-Fi, or turn on airplane mode on a phone. A counter beside it lists every request the page has made since it opened, so the claim that nothing leaves can be checked rather than trusted. A "Drop without going offline" link skips the step.

## What it reads

| App | File | How long it takes to get |
| --- | --- | --- |
| WhatsApp | One export per chat, `.txt` or `.zip` (iPhone or Android, any date format) | A minute |
| Calendar | `.ics`, or Google Calendar's `.zip` | A minute |
| Netflix | Viewing activity `.csv`, or the full data download | A minute |
| ChatGPT | `conversations.json` or the export `.zip` | A link by email |
| Claude | `conversations.json` or the export `.zip` | A link by email |
| Spotify | `StreamingHistory*.json` or extended history | About 5 days, up to 30 for extended |

Card and bank statements are left out: the page names them as skipped and draws nothing from them. Photos and media inside exports are skipped unread.

## What it makes

A 9:16 story to play card by card, a square cover, a back cover with the tracklist, an A3 poster at 300 dpi, a time capsule `.ics` that reopens the record on Dec 1 next year, a record file `.json` to compare against next year, and a block of counted facts to paste into your own AI.

## How it decides

- **Same files, same record.** Parsers, rules and templates only. Every sentence on a card is a template filled with counted numbers, and the catalogue number is a hash of what was counted. `npm test` checks this.
- **Time zones.** ChatGPT, Claude, Spotify and Netflix's full export store UTC; everything is converted to your zone before it is counted, so a 7 PM session is not reported as 3 AM.
- **What each export leaves out is said out loud.** WhatsApp exports only a chat's most recent messages, about 40,000 without media; when a chat hits that, its ring starts where the file starts and the liner notes say so.
- **Dates read both ways.** A file's own dates settle day-first or month-first; when every date is ambiguous, the order that keeps the chat moving forward wins.
- **Calendars.** Repeating meetings are expanded date by date in their own time zone, exceptions and moved instances included. Meetings you declined, and meetings scheduled after today, are left out.
- **What your AI recalls.** Projects, trips and milestones from the recall prompt are drawn in outline and never counted.

## Privacy

Nothing you drop in leaves the tab. There is no analytics, no server and no model call. ChatGPT and Claude conversation titles never appear on a card. WhatsApp messages are counted by date, time and sender; their words are not read into the record. In saved images and files, other people's names become initials unless you tick the box.

## Develop

```
npm install
npm run build    # web/dist/index.html, web/dist/onrecord.html, extension/app/
npm test         # parsers and rules against fixtures
npm run sample   # writes the sample year's files to fixtures/sample
```

| Folder | What is in it |
| --- | --- |
| `engine/` | TypeScript: readers for each export, per-app facts, and the rules that assemble the record |
| `web/` | The page, the drawings (cover, disc, story cards, back cover, poster) and the exports |
| `extension/` | Chrome extension that opens the bundled app; readers for sites with no export come next |
| `test/`, `fixtures/` | Tests and small fixture files |
| `prompts/` | The recall prompt and the facts preface |
| `archive/python-prototype/` | The first engine, kept for reference |
| `archive/mac-wrapped/` | The Mac Screen Time year in review this repo started as |

## Also in this repo

[`archive/mac-wrapped/`](archive/mac-wrapped/) holds the original Mac Screen Time year in review this repo started as, under its old name, wrapped-2026. It is archived and still runs with `python3 archive/mac-wrapped/mac_wrapped.py`.

## License

MIT. The Archivo typeface is used under the SIL Open Font License; see `web/assets/OFL-Archivo.txt`.
