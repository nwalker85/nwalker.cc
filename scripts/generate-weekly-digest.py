#!/usr/bin/env python3
"""
Generate a weekly digest of wins from src/data/wins.md.

Reads the append-only wins log, filters entries to a target ISO week, and
emits a markdown digest. Intended to run on a schedule (e.g. every Monday
covering the previous week) so Nate gets a "what shipped" summary without
having to self-assemble it.

Usage:
    python3 scripts/generate-weekly-digest.py [--week YYYY-Www] [--out digests/YYYY-Www.md]

Defaults to the previous ISO week relative to today.
"""

from __future__ import annotations

import argparse
import re
import sys
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WINS = ROOT / "src/data/wins.md"
OUT_DIR = ROOT / "digests"

ENTRY_RE = re.compile(r"^-\s*(\d{4}-\d{2}-\d{2})\s*—\s*(.+?)\s*→\s*(.+?)\s*\.?\s*$")


def monday_of(iso_week: str) -> date:
    """`YYYY-Www` -> the Monday date of that ISO week."""
    year, week = iso_week.split("-W")
    return date.fromisoformat(f"{year}-W{week}-1")


def previous_week(today: date) -> str:
    """ISO week string (`YYYY-Www`) for the week just completed."""
    last_monday = today - timedelta(days=today.weekday() + 7)
    return last_monday.strftime("%G-W%V")


def parse_wins(path: Path) -> list[dict]:
    entries: list[dict] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.rstrip()
        em = ENTRY_RE.match(line)
        if not em:
            continue
        d = date.fromisoformat(em.group(1))
        week_monday = d - timedelta(days=d.weekday())
        entries.append({
            "date": em.group(1),
            "week": week_monday.strftime("%G-W%V"),
            "shipped": em.group(2).strip(),
            "impact": em.group(3).strip(),
        })
    return entries


def render_digest(entries: list[dict], week: str) -> str:
    monday = monday_of(week)
    sunday = monday + timedelta(days=6)
    if not entries:
        return f"""# Weekly Digest — {week} ({monday:%b %d} – {sunday:%b %d})

No shippable wins logged this week.
"""
    lines = [
        f"# Weekly Digest — {week} ({monday:%b %d} – {sunday:%b %d})",
        "",
        f"{len(entries)} shippable win{'s' if len(entries) != 1 else ''} logged:",
        "",
    ]
    for e in entries:
        d = date.fromisoformat(e["date"])
        lines.append(f"- {d:%a %b %d} — {e['shipped']} → {e['impact']}.")
    lines.append("")
    lines.append("---")
    lines.append("_Generated from src/data/wins.md. Add wins to the log; this digest is produced automatically._")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate a weekly wins digest")
    parser.add_argument("--week", help="ISO week string (e.g. 2026-W50). Defaults to previous week")
    parser.add_argument("--out", help="Output markdown path. Defaults to digests/<week>.md")
    args = parser.parse_args()

    today = date.today()
    week = args.week or previous_week(today)
    out = Path(args.out) if args.out else OUT_DIR / f"{week}.md"

    entries = parse_wins(WINS)
    week_entries = [e for e in entries if e["week"] == week]

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render_digest(week_entries, week), encoding="utf-8")
    print(f"wrote {out} ({len(week_entries)} entries for week {week})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
