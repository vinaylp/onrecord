# On Record

Your year, pressed into one record, from the exports you already have.

On Record reads your WhatsApp chats, ChatGPT and Claude exports, calendar, Netflix history, card statements and Spotify history, counts them on your own device, and presses one record of the year. Each app is a ring of grooves, each mark is a day, and the days an app kept nothing stay blank. Trips, stretches that came and went, and the biggest day become tracks.

<p>
<img src="docs/sample-cover.jpg" width="360" alt="Sample cover: Night Shift by Ari K., 2026">
<img src="docs/sample-track.jpg" width="202" alt="Sample story card: Lisbon, Mar 9 to Mar 16">
<img src="docs/sample-back.jpg" width="202" alt="Sample back cover with the tracklist">
</p>

The record above is the built-in sample: generated files for a made-up person, read by the same code that reads yours.

## Use it

- **One file, offline.** Run `npm install && npm run build`, then open `web/dist/onrecord.html` in any browser. Everything, fonts included, is inside that file, and its security policy (`connect-src 'none'`) makes the browser refuse any network request.
- **Chrome extension.** The same app, installed. See [extension/README.md](extension/README.md).

## What it reads

| App | File | How long it takes to get |
| --- | --- | --- |
| WhatsApp | One export per chat, `.txt` or `.zip` (iPhone or Android, any date format) | A minute |
| Calendar | `.ics`, or Google Calendar's `.zip` | A minute |
| Card or bank statement | `.csv` with date, description and amount | A minute |
| Netflix | Viewing activity `.csv`, or the full data download | A minute |
| ChatGPT | `conversations.json` or the export `.zip` | A link by email |
| Claude | `conversations.json` or the export `.zip` | A link by email |
| Spotify | `StreamingHistory*.json` or extended history | About 5 days, up to 30 for extended |

You can also type in places with dates, milestones, and numbers from recaps you already got (Spotify minutes, a Duolingo streak). Those are marked as typed.

## What it makes

A 9:16 story to play card by card, a square cover, a back cover with the tracklist, an A3 poster at 300 dpi, a time capsule `.ics` that reopens the record on Dec 1 next year, a record file `.json` to compare against next year, and a block of counted facts to paste into your own AI.

## How it decides

- **Same files, same record.** Parsers, rules and templates only. Every sentence on a card is a template filled with counted numbers, and the catalogue number is a hash of what was counted. `npm test` checks this.
- **Time zones.** ChatGPT, Claude, Spotify and Netflix's full export store UTC; everything is converted to your zone before it is counted, so a 7 PM session is not reported as 3 AM.
- **What each export leaves out is said out loud.** WhatsApp exports only a chat's most recent messages, about 40,000 without media; when a chat hits that, its ring starts where the file starts and the liner notes say so.
- **Dates read both ways.** A file's own dates settle day-first or month-first; when every date is ambiguous, the order that keeps the chat moving forward wins.
- **Calendars.** Repeating meetings are expanded date by date in their own time zone, exceptions and moved instances included. Meetings you declined, and meetings scheduled after today, are left out.
- **The optional AI path.** Paste [the recall prompt](prompts/recall.md) into your own ChatGPT, Claude or Grok and paste its answer back. Recalled projects are drawn in outline and never counted.

## Privacy

Nothing you drop in leaves the tab. There is no analytics, no server and no model call. ChatGPT and Claude conversation titles never appear on a card. From a statement, only date, amount and description are read. In saved images and files, other people's names become initials unless you tick the box.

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

## Also in this repo

`mac_wrapped.py` is the original Mac Screen Time year in review this repo started as. Its documentation is in [docs/mac-wrapped.md](docs/mac-wrapped.md); it still runs with `python3 mac_wrapped.py`.

## License

MIT. The Archivo typeface is used under the SIL Open Font License; see `web/assets/OFL-Archivo.txt`.
