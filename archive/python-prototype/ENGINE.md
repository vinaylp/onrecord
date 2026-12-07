# The engine

`mac_wrapped.py` wraps one source. This package wraps any source.

An adapter turns an export into timestamped events with labels. Everything after
that is shared: the slides, the themes, the PNG export, and the coverage layer
that states what the data could not see.

## Run it

```bash
python3 -m wrapped x       ~/Downloads/twitter-archive --tz America/Los_Angeles --open
python3 -m wrapped git     ~/code --author "you@example.com" --open
python3 -m wrapped starbucks orders.json --theme forest --open
```

Output is one self-contained HTML file. No dependencies, no build step, no network:
slides are SVG, so "Save PNG" is a serialize-and-draw with no library behind it.

## The contract

An adapter returns a `Doc`. That is the whole interface.

```python
Event(at=datetime, value=float, labels={"item": "...", "place": "..."})
Coverage(year_start, year_end, measured_start, measured_end, method, gaps)
Doc(source, unit, subject, events, coverage, value_unit=None)
```

A label may hold several values joined by `|` ("loaf|brownie", "ai|shipit"), and the
engine counts each one. That matters for any source where one event carries more
than one thing.

## What the engine derives for free

| function | the slide |
|---|---|
| `headline()` | totals, active days, and what share of the year was visible |
| `top(dim)` | your most X, for every label dimension the source carries |
| `clock()` / `week()` | hour-of-day and weekday shape |
| `rhythm()` | longest run of active days, longest silence |
| `phases(dim)` | things that ran for a stretch and then stopped |
| `repeats()` | the combination you keep returning to |
| `convergence()` | whether behaviour narrowed as the year went on |

`phases()` and `convergence()` are the two that produce the line people screenshot,
and neither is in any other wrapped.

## Coverage is required

Every `Doc` declares the window it actually covers and how the data was obtained.
The last slide is always what the data could not see. Spotify's loudest complaint
in 2026 was a November 15 cutoff it never disclosed; this is the opposite of that,
by construction.

## Adding a source

One file. `adapters/starbucks.py` is 38 lines and is the worked example.

```python
from ..schema import Doc, Event, Coverage

def load(path, year=2026) -> Doc:
    events = [Event(at=..., value=..., labels={...}) for row in parse(path)]
    return Doc(source="Thing", unit="things", subject=str(year), events=events,
               coverage=Coverage(..., method="How this data was obtained."))
```

## On timezones

`knowledgeC.db` and the X archive both store UTC. Bucketing by UTC hour is how a
7pm session gets reported as 3am, which inverts every time-of-day slide. The X
adapter converts to a real zone with `zoneinfo` before anything is counted. The
same fix is still outstanding in `mac_wrapped.py`.
