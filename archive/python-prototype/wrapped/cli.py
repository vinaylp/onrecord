"""python -m wrapped <source> <path> [--out f.html] [--theme t] [--year Y] [--tz Z]"""
from __future__ import annotations
import argparse, importlib, sys, webbrowser, os
from . import derive, render
from .themes import THEMES, DEFAULT

SOURCES = {"starbucks": "starbucks", "x": "x_archive", "git": "git_local"}


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="wrapped", description="Turn a year of anything into a wrapped.")
    p.add_argument("source", choices=sorted(SOURCES))
    p.add_argument("path", help="export file, archive folder, or a folder of repos")
    p.add_argument("--out", default=None)
    p.add_argument("--theme", default=DEFAULT, choices=sorted(THEMES))
    p.add_argument("--year", type=int, default=2026)
    p.add_argument("--tz", default="America/Los_Angeles", help="your local zone, for X")
    p.add_argument("--author", default=None, help="git author name or email")
    p.add_argument("--open", action="store_true")
    a = p.parse_args(argv)

    mod = importlib.import_module(f".adapters.{SOURCES[a.source]}", __package__)
    if a.source == "x":
        doc = mod.load(a.path, year=a.year, tz=a.tz)
    elif a.source == "git":
        doc = mod.load([a.path], author=a.author or os.environ.get("USER", ""), year=a.year)
    else:
        doc = mod.load(a.path, year=a.year)

    deck = derive.build(doc)
    html = render.render(doc, deck, theme=a.theme)
    out = a.out or f"{a.source}-wrapped-{a.year}.html"
    open(out, "w", encoding="utf-8").write(html)

    c = doc.coverage
    print(f"{doc.source}: {len(doc.events)} {doc.unit}, {len(deck)} derived slides")
    print(f"coverage: {c.measured_days}/{c.year_days} days ({c.share:.0%}) "
          f"{c.measured_start} to {c.measured_end}")
    print(f"wrote {out}")
    if a.open:
        webbrowser.open("file://" + os.path.abspath(out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
