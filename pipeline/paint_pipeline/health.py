"""``ptb-health``: schedule runway and calibration status of the published puzzles.

Reads ``web/public/puzzles`` (what players actually get) and re-runs the calibration checks
(``calibrate.check_puzzle``) on each puzzle's decoded brain/answer bitsets.
"""

from __future__ import annotations

import argparse
import datetime as dt
import itertools
import json
from zoneinfo import ZoneInfo

from paint_pipeline.calibrate import check_puzzle
from paint_pipeline.encode import decode_bitset
from paint_pipeline.paths import PUZZLES_DIR
from paint_pipeline.project import VIEWS

TZ = ZoneInfo("America/New_York")


def puzzle_views(p: dict):
    out = {}
    for v in VIEWS:
        g = p["views"][v]
        shape = (g["h"], g["w"])
        out[v] = (decode_bitset(g["brain"], shape), decode_bitset(g["answer"], shape))
    return out


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="ptb-health")
    ap.add_argument("--today", help="override today's ET date (YYYY-MM-DD)")
    args = ap.parse_args(argv)
    today = dt.date.fromisoformat(args.today) if args.today else dt.datetime.now(TZ).date()
    index = json.loads((PUZZLES_DIR / "index.json").read_text())["puzzles"]
    dates = sorted(dt.date.fromisoformat(e["date"]) for e in index)
    last = dates[-1]
    remaining = sum(d >= today for d in dates)
    todays = next((e for e in index if e["date"] == today.isoformat()), None)
    print(f"today (America/New_York): {today.isoformat()}")
    print(f"today's puzzle: {f'#{todays["number"]} {todays["id"]}' if todays else 'NONE'}")
    print(f"puzzles remaining from today (incl. today): {remaining}")
    print(f"last scheduled date: {last.isoformat()} ({(last - today).days} days from today)")
    gaps = [
        f"{a.isoformat()}..{b.isoformat()}"
        for a, b in itertools.pairwise(dates)
        if (b - a).days != 1
    ]
    if gaps:
        print(f"WARNING: schedule gaps: {', '.join(gaps)}")
    failing = []
    for e in index:
        p = json.loads((PUZZLES_DIR / f"{e['date']}.json").read_text())
        res = check_puzzle(p["id"], puzzle_views(p))
        if not res.passed:
            failing.append(f"{e['date']} #{e['number']} {p['id']}: {'; '.join(res.failures)}")
    print(f"puzzles failing calibration: {len(failing)} of {len(index)}")
    for f in failing:
        print(f"  - {f}")
    if remaining < 7:
        print("WARNING: fewer than 7 days of puzzles left; extend N_PUZZLES and re-run ptb-build")


if __name__ == "__main__":
    main()
