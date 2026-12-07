"""Starbucks order history -> Doc. 38 lines. This is what a source costs."""
import json
from datetime import datetime, date
from ..schema import Doc, Event, Coverage

def load(path: str, year: int = 2026) -> Doc:
    raw = json.load(open(path))
    events, DRINK = [], ("Flat White", "Hot Chocolate", "Tea")
    for o in raw:
        at = datetime.strptime(o["d"] + " " + o["t"], "%Y-%m-%d %H:%M")
        items = [i.replace(" (Not Warmed)", "") for i in o["items"]]
        drink = "|".join(dict.fromkeys(i for i in items if any(d in i for d in DRINK)))
        food  = "|".join(dict.fromkeys(i for i in items if not any(d in i for d in DRINK)))
        labels = {"place": o["store"], "mode": o["type"]}
        if drink: labels["drink"] = drink
        if food:  labels["food"] = food
        if any("Not Warmed" in i for i in o["items"]): labels["warmed"] = "no"
        events.append(Event(at=at, value=o["total"], labels=labels))   # one event per order
    days = sorted({e.at.date() for e in events})
    return Doc(
        source="Starbucks", unit="orders", subject="2026", value_unit="$", value_name="spend",
        events=[e for e in events if e.value > 0 or "item" in e.labels],
        coverage=Coverage(date(year,1,1), date(year,12,5), days[0], days[-1],
                          "Starbucks order history keeps 79 days. Gmail holds no order receipts.",
                          []))
