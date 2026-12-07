"""Every git repo on your machine -> Doc. No API, no login, private repos included."""
import subprocess, os
from datetime import datetime, date
from ..schema import Doc, Event, Coverage

def load(roots: list[str], author: str, year: int = 2026) -> Doc:
    events = []
    for root in roots:
        for dirpath, dirs, _ in os.walk(root):
            if ".git" not in dirs:
                continue
            dirs[:] = []
            repo = os.path.basename(dirpath)
            try:
                out = subprocess.run(
                    ["git", "-C", dirpath, "log", f"--since={year}-01-01", f"--until={year+1}-01-01",
                     f"--author={author}", "--pretty=%aI%x09%s", "--no-merges"],
                    capture_output=True, text=True, timeout=30).stdout
            except Exception:
                continue
            for line in out.splitlines():
                if "\t" not in line:
                    continue
                iso, subject = line.split("\t", 1)
                events.append(Event(at=datetime.fromisoformat(iso).replace(tzinfo=None), value=1.0,
                                    labels={"repo": repo, "kind": subject.split(":")[0][:18].lower()}))
    days = sorted({e.at.date() for e in events}) or [date(year,1,1)]
    return Doc(source="Git", unit="commits", subject=author, events=events,
               coverage=Coverage(date(year,1,1), date(year,12,31), days[0], days[-1],
                                 "Read from the git history on this machine, private repos included.", []))
