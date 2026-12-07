"""The Wrapped Document. Every adapter's only job is to emit one of these."""
from __future__ import annotations
from dataclasses import dataclass, field
from datetime import datetime, date


@dataclass
class Event:
    """One timestamped thing that happened. The universal atom."""
    at: datetime
    value: float = 1.0                      # money, minutes, bytes, or 1 for a plain count
    labels: dict[str, str] = field(default_factory=dict)   # {"item": "Flat White", "place": "Mariposa"}


@dataclass
class Gap:
    start: date
    end: date
    reason: str                              # stated, never guessed


@dataclass
class Coverage:
    """What the source could actually see. This is the part every other wrapped hides."""
    year_start: date
    year_end: date
    measured_start: date
    measured_end: date
    method: str                              # how the data was obtained, in one sentence
    gaps: list[Gap] = field(default_factory=list)

    @property
    def year_days(self) -> int:
        return (self.year_end - self.year_start).days + 1

    @property
    def measured_days(self) -> int:
        return (self.measured_end - self.measured_start).days + 1

    @property
    def share(self) -> float:
        return self.measured_days / self.year_days


@dataclass
class Doc:
    source: str                              # "Starbucks", "X", "LinkedIn"
    unit: str                                # "orders", "posts", "commits"
    subject: str
    events: list[Event]
    coverage: Coverage
    value_unit: str | None = None            # "$", "min", None
    value_name: str | None = None            # "spend", "time"

    def dims(self) -> list[str]:
        """Which label dimensions this source actually carries."""
        keys: dict[str, int] = {}
        for e in self.events:
            for k in e.labels:
                keys[k] = keys.get(k, 0) + 1
        return [k for k, _ in sorted(keys.items(), key=lambda kv: -kv[1])]
