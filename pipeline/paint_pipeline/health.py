"""``ptb-health``: schedule runway and calibration status of the published Daily Dives.

Reads ``web/public/dives.json`` and ``web/public/terms`` (what players actually get) and
re-runs the single-view calibration check (``calibrate.check_views``) on every scheduled
(term, view) pair's decoded brain/answer bitsets and overlay.
"""

from __future__ import annotations

import argparse
import datetime as dt
import itertools
import json
from zoneinfo import ZoneInfo

from paint_pipeline.calibrate import check_views
from paint_pipeline.encode import decode_bitset, decode_uint8
from paint_pipeline.paths import DIVES_PATH, TERMS_DIR
from paint_pipeline.project import VIEWS

TZ = ZoneInfo("America/New_York")


def view_masks(p: dict, v: str):
    g = p["views"][v]
    shape = (g["h"], g["w"])
    return (
        decode_bitset(g["brain"], shape),
        decode_bitset(g["answer"], shape),
        decode_uint8(g["overlay"], shape),
    )


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="ptb-health")
    ap.add_argument("--today", help="override today's ET date (YYYY-MM-DD)")
    args = ap.parse_args(argv)
    today = dt.date.fromisoformat(args.today) if args.today else dt.datetime.now(TZ).date()
    dives = json.loads(DIVES_PATH.read_text())["dives"]
    dates = sorted(dt.date.fromisoformat(d["date"]) for d in dives)
    last = dates[-1]
    remaining = sum(d >= today for d in dates)
    todays = next((d for d in dives if d["date"] == today.isoformat()), None)
    print(f"today (America/New_York): {today.isoformat()}")
    print(f"today's dive: {f'#{todays["number"]}' if todays else 'NONE'}")
    print(f"dives remaining from today (incl. today): {remaining}")
    print(f"last scheduled date: {last.isoformat()} ({(last - today).days} days from today)")
    gaps = [
        f"{a.isoformat()}..{b.isoformat()}"
        for a, b in itertools.pairwise(dates)
        if (b - a).days != 1
    ]
    if gaps:
        print(f"WARNING: schedule gaps: {', '.join(gaps)}")
    failing, n, cache = [], 0, {}
    for d in dives:
        for pr in d["prompts"]:
            n += 1
            if pr["id"] not in cache:
                p = json.loads((TERMS_DIR / f"{pr['id']}.json").read_text())
                cache[pr["id"]] = check_views(p["id"], {v: view_masks(p, v) for v in VIEWS})
            res = cache[pr["id"]][pr["view"]]
            if not res.passed:
                failing.append(
                    f"{d['date']} #{d['number']} {pr['id']}/{pr['view']}: {'; '.join(res.failures)}"
                )
    print(f"prompts failing calibration: {len(failing)} of {n}")
    for f in failing:
        print(f"  - {f}")
    if remaining < 7:
        print("WARNING: fewer than 7 days of dives left; re-run ptb-build")


if __name__ == "__main__":
    main()
