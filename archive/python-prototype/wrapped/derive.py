"""Source-agnostic slide derivation. Everything here works on any Doc."""
from __future__ import annotations
from collections import Counter, defaultdict
from datetime import timedelta
from .schema import Doc


def _vals(e, dim) -> list[str]:
    """A label may hold several values joined by '|': two foods on one order,
    three hashtags on one post. Count each one."""
    v = e.labels.get(dim)
    return [x for x in v.split("|") if x] if v else []


def headline(doc: Doc) -> dict:
    total = sum(e.value for e in doc.events)
    days = {e.at.date() for e in doc.events}
    return {
        "kind": "headline", "count": len(doc.events), "unit": doc.unit,
        "value": total if doc.value_unit else None, "value_unit": doc.value_unit,
        "active_days": len(days), "covered_days": doc.coverage.measured_days,
        "coverage_share": doc.coverage.share, "method": doc.coverage.method,
    }


def top(doc: Doc, dim: str, n: int = 6) -> dict:
    c: Counter = Counter()
    v: dict[str, float] = defaultdict(float)
    for e in doc.events:
        parts = _vals(e, dim)
        for part in parts:
            c[part] += 1
            v[part] += e.value / len(parts)
    rows = [{"label": k, "count": n_, "value": round(v[k], 2)} for k, n_ in c.most_common(n)]
    return {"kind": "top", "dim": dim, "rows": rows, "distinct": len(c), "total": sum(c.values())}


def clock(doc: Doc) -> dict:
    h = Counter(e.at.hour for e in doc.events)
    late = sum(n for hr, n in h.items() if hr >= 19)
    return {"kind": "clock", "hours": {hr: h.get(hr, 0) for hr in range(24)},
            "peak": max(h, key=h.get) if h else None, "late_share": late / max(len(doc.events), 1)}


def week(doc: Doc) -> dict:
    w = Counter(e.at.strftime("%a") for e in doc.events)
    order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    return {"kind": "week", "days": {d: w.get(d, 0) for d in order}}


def rhythm(doc: Doc) -> dict:
    """Longest consecutive run of active days, and the longest silence."""
    days = sorted({e.at.date() for e in doc.events})
    if not days:
        return {"kind": "rhythm"}
    best = cur = 1
    bs = be = cs = days[0]
    for a, b in zip(days, days[1:]):
        if (b - a).days == 1:
            cur += 1
            if cur > best:
                best, bs, be = cur, cs, b
        else:
            cur, cs = 1, b
    gaps = sorted((((b - a).days - 1), a, b) for a, b in zip(days, days[1:]))
    g = gaps[-1] if gaps else (0, days[0], days[0])
    return {"kind": "rhythm", "streak": best, "streak_from": bs.isoformat(), "streak_to": be.isoformat(),
            "gap": g[0], "gap_from": g[1].isoformat(), "gap_to": g[2].isoformat()}


def phases(doc: Doc, dim: str, min_n: int = 3, max_span: float = 0.45) -> dict:
    """Things that ran for a stretch and then stopped. Nobody else detects these."""
    span_days = max((doc.coverage.measured_end - doc.coverage.measured_start).days, 1)
    firstlast: dict[str, list] = {}
    for e in doc.events:
        d = e.at.date()
        for k in _vals(e, dim):
            if k not in firstlast:
                firstlast[k] = [d, d, 0]
            firstlast[k][0] = min(firstlast[k][0], d)
            firstlast[k][1] = max(firstlast[k][1], d)
            firstlast[k][2] += 1
    out = []
    for k, (f, l, n) in firstlast.items():
        span = (l - f).days + 1
        if n >= min_n and span / span_days <= max_span:
            out.append({"label": k, "n": n, "from": f.isoformat(), "to": l.isoformat(),
                        "span_days": span,
                        "silent_since": (doc.coverage.measured_end - l).days})
    out.sort(key=lambda r: -r["n"])
    return {"kind": "phases", "dim": dim, "rows": out}


def repeats(doc: Doc, dims: list[str]) -> dict:
    """The combination you keep returning to."""
    def key(e):
        return " + ".join(e.labels[d] for d in dims if d in e.labels)
    c = Counter(key(e) for e in doc.events)
    c.pop("", None)
    repeated = sum(n for n in c.values() if n > 1)
    return {"kind": "repeats", "rows": [{"label": k, "n": n} for k, n in c.most_common(8)],
            "distinct": len(c), "in_repeats": repeated, "total": len(doc.events)}


def convergence(doc: Doc, dims: list[str], window: int = 5) -> dict:
    """Did the behaviour narrow as the year went on?"""
    def key(e):
        return " + ".join(e.labels[d] for d in dims if d in e.labels)
    ev = sorted(doc.events, key=lambda e: e.at)
    if len(ev) < window * 2:
        return {"kind": "convergence", "enough": False}
    early = len(set(key(e) for e in ev[:window]))
    late = len(set(key(e) for e in ev[-window:]))
    return {"kind": "convergence", "enough": True, "early_variety": early, "late_variety": late,
            "narrowed": late < early, "settled_on": Counter(key(e) for e in ev[-window:]).most_common(1)[0][0]}


def build(doc: Doc) -> list[dict]:
    """The whole deck, chosen by what the source actually carries."""
    dims = doc.dims()
    deck = [headline(doc), clock(doc), week(doc), rhythm(doc)]
    for d in dims:
        deck.append(top(doc, d))
        ph = phases(doc, d)
        if ph["rows"]:
            deck.append(ph)
    if dims:
        deck.append(repeats(doc, dims[:2]))
        deck.append(convergence(doc, dims[:2]))
    return [s for s in deck if s]
