"""Your official X archive -> Doc.

Settings and privacy -> Your account -> Download an archive. 24 to 48 hours.
The archive holds your whole history. The public API that every competing tool
reads stops at roughly 3,200 posts, so this sees years they cannot.

Timestamps in the archive are UTC. They are converted to a real local zone here,
because bucketing by UTC hour is how you end up reporting someone's 7pm as 3am.
"""
from __future__ import annotations
import json, os, re, glob
from datetime import datetime, date
from zoneinfo import ZoneInfo
from ..schema import Doc, Event, Coverage, Gap

_PREFIX = re.compile(r"^\s*window\.YTD\.[A-Za-z_]+\.part\d+\s*=\s*")


def _load_js(path: str):
    """The archive ships JSON behind a JS assignment. Strip it, parse the rest."""
    raw = open(path, encoding="utf-8").read()
    return json.loads(_PREFIX.sub("", raw, count=1))


def _parts(archive_dir: str, stem: str) -> list[str]:
    hits = sorted(glob.glob(os.path.join(archive_dir, "data", f"{stem}*.js")))
    return [p for p in hits if re.search(rf"{stem}(-part\d+)?\.js$", os.path.basename(p))]


def _handle(archive_dir: str) -> str:
    try:
        acct = _load_js(os.path.join(archive_dir, "data", "account.js"))
        return "@" + acct[0]["account"]["username"]
    except Exception:
        return "@you"


def load(archive_dir: str, year: int = 2026, tz: str = "America/Los_Angeles") -> Doc:
    zone = ZoneInfo(tz)
    files = _parts(archive_dir, "tweets") or _parts(archive_dir, "tweet")
    if not files:
        raise FileNotFoundError(
            f"No tweets.js under {archive_dir}/data. Point this at the unzipped archive folder.")

    events, seen_any = [], False
    for path in files:
        for row in _load_js(path):
            tw = row.get("tweet", row)
            seen_any = True
            at = datetime.strptime(tw["created_at"], "%a %b %d %H:%M:%S %z %Y").astimezone(zone).replace(tzinfo=None)
            if at.year != year:
                continue
            body = tw.get("full_text", "")
            ents = tw.get("entities", {}) or {}
            tags = [h["text"].lower() for h in ents.get("hashtags", []) if h.get("text")]
            mentions = [m["screen_name"] for m in ents.get("user_mentions", []) if m.get("screen_name")]
            reply_to = tw.get("in_reply_to_screen_name")

            if body.startswith("RT @"):
                kind = "retweet"
            elif reply_to:
                kind = "reply"
            elif tw.get("is_quote_status") or "quoted_status_id_str" in tw:
                kind = "quote"
            else:
                kind = "post"

            labels = {"kind": kind, "length": "long" if len(body) > 180 else "short"}
            if tags:
                labels["topic"] = tags[0]
            person = reply_to or (mentions[0] if mentions else None)
            if person:
                labels["person"] = "@" + person
            if ents.get("media") or (tw.get("extended_entities", {}) or {}).get("media"):
                labels["media"] = "yes"

            events.append(Event(at=at, value=float(tw.get("favorite_count") or 0), labels=labels))

    if not events:
        raise ValueError(f"Archive parsed, but it holds no posts from {year}." if seen_any
                         else "Archive parsed, but no posts were found at all.")

    days = sorted({e.at.date() for e in events})
    gaps = []
    if os.path.exists(os.path.join(archive_dir, "data", "like.js")):
        gaps.append(Gap(date(year, 1, 1), date(year, 12, 31),
                        "Your likes are in the archive but carry no timestamps, so they cannot be placed in time."))

    return Doc(
        source="X", unit="posts", subject=_handle(archive_dir),
        value_unit="", value_name="likes received",
        events=events,
        coverage=Coverage(
            year_start=date(year, 1, 1), year_end=min(date(year, 12, 31), days[-1]),
            measured_start=days[0], measured_end=days[-1],
            method=f"Your official X archive, read locally and converted to {tz}. "
                   f"Complete, unlike the public API that stops at about 3,200 posts.",
            gaps=gaps))
