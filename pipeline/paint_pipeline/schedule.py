"""Pick puzzles from distinct clusters and lay them out on consecutive dates.

Rules: one puzzle per cluster; never the same cluster on consecutive days; "broad" terms on
Mon-Wed; "medium"/"rare" on Thu-Sun (Thu/Sat prefer medium, Fri/Sun prefer rare).
"""

from __future__ import annotations

import datetime as dt
import itertools
from dataclasses import dataclass


@dataclass(frozen=True)
class Pick:
    term: str
    cluster: int
    difficulty: str  # broad | medium | rare
    rank: int  # lower = schedule earlier within its queue


@dataclass(frozen=True)
class Slot:
    number: int
    date: dt.date
    pick: Pick
    note: str


def slot_kind(d: dt.date) -> tuple[str, ...]:
    wd = d.weekday()  # Mon=0
    if wd <= 2:
        return ("broad", "medium", "rare")
    if wd in (3, 5):
        return ("medium", "rare", "broad")
    return ("rare", "medium", "broad")


def make_schedule(picks: list[Pick], start: dt.date, n: int) -> list[Slot]:
    queues: dict[str, list[Pick]] = {"broad": [], "medium": [], "rare": []}
    for p in sorted(picks, key=lambda p: (p.rank, p.term)):
        queues[p.difficulty].append(p)
    used: set[int] = set()
    slots: list[Slot] = []
    prev_cluster: int | None = None
    for i in range(n):
        d = start + dt.timedelta(days=i)
        prefs = slot_kind(d)
        chosen = None
        for kind in prefs:
            for p in queues[kind]:
                if p.cluster not in used and p.cluster != prev_cluster:
                    chosen = p
                    break
            if chosen:
                break
        if chosen is None:
            break
        queues[chosen.difficulty].remove(chosen)
        note = "" if chosen.difficulty == prefs[0] else f"fallback: wanted {prefs[0]}"
        used.add(chosen.cluster)
        prev_cluster = chosen.cluster
        slots.append(Slot(i + 1, d, chosen, note))
    return slots


def check_schedule(slots: list[Slot]) -> list[str]:
    problems = []
    for a, b in itertools.pairwise(slots):
        if a.pick.cluster == b.pick.cluster:
            problems.append(f"same cluster on {a.date} and {b.date}")
        if (b.date - a.date).days != 1:
            problems.append(f"gap between {a.date} and {b.date}")
    clusters = [s.pick.cluster for s in slots]
    if len(set(clusters)) != len(clusters):
        problems.append("cluster repeated")
    for s in slots:
        if s.pick.difficulty == "rare" and s.date.weekday() <= 2:
            problems.append(f"rare puzzle on Mon-Wed {s.date}")
        if s.pick.difficulty == "broad" and s.date.weekday() >= 3:
            problems.append(f"broad puzzle on Thu-Sun {s.date}")
    return problems
