# Recall prompt (optional AI path)

Paste this into your own ChatGPT, Claude or Grok, then paste the whole answer into On Record. Whatever comes back is drawn in outline and labelled as recalled; it is never counted. The app fills in the year.

```
From what you remember of our conversations, list what I worked on or went through in 2026.

Reply with only this JSON, no other text:
{
  "projects": [ { "name": "short name, 1 to 4 words", "start": "2026-MM", "end": "2026-MM" } ],
  "milestones": [ { "date": "2026-MM-DD", "label": "short label, 1 to 5 words" } ]
}

Rules: at most 8 projects and 6 milestones. Only include what you actually remember from our chats; leave a list empty rather than guess. Use my words for names. No health, relationship or money details.
```

The source of truth is `RECALL_PROMPT` in `engine/src/parsers/recall.ts`.
