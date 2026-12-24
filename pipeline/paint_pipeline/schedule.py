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


# ------------------------------------------------------------------------------ Daily Dive
DIFFICULTY_ORDER = ("broad", "medium", "rare")
DIVE_VIEWS = ("sagittal", "coronal", "axial")
DIVE_SIZE = 7
DIVE_MIN_PER_VIEW = 2
DIVE_TERM_GAP = 3  # a term used on day d may not appear on days d+1 .. d+3


@dataclass(frozen=True)
class DiveTerm:
    id: str
    cluster: int
    difficulty: str
    rank: int
    views: tuple[str, ...]  # playable views (passed per-view calibration)


def _assign_views(terms: list[DiveTerm], free: dict[str, set[str]], left: dict[str, int]):
    """Best view per term with every view used >= DIVE_MIN_PER_VIEW times, else None.

    Prefers the views with the most unused pairs left in the pool (keeps views balanced).
    Brute force over at most 3**7 = 2187 combinations.
    """
    opts = [sorted(free[t.id], key=lambda v: (-left[v], DIVE_VIEWS.index(v))) for t in terms]
    best = None
    for combo in itertools.product(*opts):
        if all(combo.count(v) >= DIVE_MIN_PER_VIEW for v in DIVE_VIEWS):
            key = sum(left[v] for v in combo)
            if best is None or key > best[0]:
                best = (key, combo)
    return None if best is None else best[1]


def _pick_day(cands: list[DiveTerm], free, left):
    """First 7 candidates (in priority order) with distinct clusters whose views can be mixed.

    Depth-first, so it backtracks when a greedy choice leaves no valid view assignment."""
    chosen: list[DiveTerm] = []

    def dfs(i: int):
        if len(chosen) == DIVE_SIZE:
            return _assign_views(chosen, free, left)
        need = DIVE_SIZE - len(chosen)
        for v in DIVE_VIEWS:  # prune: each view needs enough possible providers
            have = sum(v in free[t.id] for t in chosen)
            if have + need < DIVE_MIN_PER_VIEW:
                return None
        for j in range(i, len(cands) - need + 1):
            t = cands[j]
            if any(c.cluster == t.cluster for c in chosen):
                continue
            chosen.append(t)
            res = dfs(j + 1)
            if res is not None:
                return res
            chosen.pop()
        return None

    views = dfs(0)
    return None if views is None else list(zip(chosen, views, strict=True))


def make_dives(terms: list[DiveTerm], start: dt.date) -> list[dict]:
    """Consecutive days of 7 (term, view) prompts until the pool cannot fill a valid day.

    Priority each day: within each difficulty, terms with the most unused views first (they
    need the most days to drain), then the longest since last use, then curated rank and id;
    difficulties are interleaved by their share of unused pairs. Deterministic."""
    free = {t.id: set(t.views) for t in terms}
    last: dict[str, int] = {}
    dives = []
    for day in itertools.count():
        left = {v: sum(v in f for f in free.values()) for v in DIVE_VIEWS}
        avail = sorted(
            (t for t in terms if free[t.id] and day - last.get(t.id, -99) > DIVE_TERM_GAP),
            key=lambda t: (-len(free[t.id]), last.get(t.id, -99), t.rank, t.id),
        )
        # interleave difficulties in proportion to their unused pairs, so each day mixes
        # broad, medium and rare instead of draining one tier at a time
        share = {
            k: sum(len(free[t.id]) for t in terms if t.difficulty == k) for k in DIFFICULTY_ORDER
        }
        pos: dict[str, int] = {}
        keyed = []
        for t in avail:
            i = pos[t.difficulty] = pos.get(t.difficulty, -1) + 1
            keyed.append(((i + 0.5) / share[t.difficulty], DIFFICULTY_ORDER.index(t.difficulty), t))
        cands = [t for *_, t in sorted(keyed, key=lambda x: x[:2])]
        picked = _pick_day(cands, free, left)
        if picked is None:
            return dives
        picked.sort(key=lambda tv: (DIFFICULTY_ORDER.index(tv[0].difficulty), tv[0].rank, tv[0].id))
        for t, v in picked:
            free[t.id].discard(v)
            last[t.id] = day
        dives.append(
            {
                "date": (start + dt.timedelta(days=day)).isoformat(),
                "number": day + 1,
                "prompts": [{"id": t.id, "view": v} for t, v in picked],
            }
        )


def check_dives(dives: list[dict], terms: dict[str, DiveTerm]) -> list[str]:
    """Every Daily Dive schedule rule (docs/DIVE.md); returns the violations."""
    problems = []
    seen_pairs: set[tuple[str, str]] = set()
    last: dict[str, dt.date] = {}
    for i, d in enumerate(dives):
        date = dt.date.fromisoformat(d["date"])
        tag = f"dive {d['number']} {d['date']}"
        if d["number"] != i + 1:
            problems.append(f"{tag}: number should be {i + 1}")
        if i and (date - dt.date.fromisoformat(dives[i - 1]["date"])).days != 1:
            problems.append(f"{tag}: not the day after the previous dive")
        ps = d["prompts"]
        ids = [p["id"] for p in ps]
        if len(ps) != DIVE_SIZE:
            problems.append(f"{tag}: {len(ps)} prompts, want {DIVE_SIZE}")
        if len(set(ids)) != len(ids):
            problems.append(f"{tag}: repeated term")
        unknown = [x for x in ids if x not in terms]
        if unknown:
            problems.append(f"{tag}: unknown terms {unknown}")
            continue
        clusters = [terms[x].cluster for x in ids]
        if len(set(clusters)) != len(clusters):
            problems.append(f"{tag}: cluster twice in a day")
        for v in DIVE_VIEWS:
            if sum(p["view"] == v for p in ps) < DIVE_MIN_PER_VIEW:
                problems.append(f"{tag}: view {v} used < {DIVE_MIN_PER_VIEW} times")
        diffs = [DIFFICULTY_ORDER.index(terms[x].difficulty) for x in ids]
        if diffs != sorted(diffs):
            problems.append(f"{tag}: not ordered broad -> medium -> rare")
        for p in ps:
            pair = (p["id"], p["view"])
            if p["view"] not in terms[p["id"]].views:
                problems.append(f"{tag}: {pair} is not a playable view")
            if pair in seen_pairs:
                problems.append(f"{tag}: {pair} repeated")
            seen_pairs.add(pair)
            if p["id"] in last and (date - last[p["id"]]).days <= DIVE_TERM_GAP:
                problems.append(f"{tag}: {p['id']} reused within {DIVE_TERM_GAP} days")
            last[p["id"]] = date
    return problems
