import datetime as dt

from paint_pipeline.schedule import Pick, check_schedule, make_schedule

START = dt.date(2026, 12, 12)  # a Saturday


def picks(nb=20, nm=20, nr=10):
    out = []
    c = 0
    for kind, n in (("broad", nb), ("medium", nm), ("rare", nr)):
        for i in range(n):
            c += 1
            out.append(Pick(f"{kind}{i}", c, kind, i))
    return out


def test_start_is_saturday():
    assert START.weekday() == 5


def test_schedule_constraints():
    slots = make_schedule(picks(), START, 40)
    assert len(slots) == 40
    assert check_schedule(slots) == []
    assert [s.number for s in slots] == list(range(1, 41))
    assert slots[0].date == START
    for s in slots:
        wd = s.date.weekday()
        if wd <= 2:
            assert s.pick.difficulty == "broad"
        else:
            assert s.pick.difficulty in ("medium", "rare")
    # Fri/Sun prefer rare
    fri = [s for s in slots if s.date.weekday() == 4]
    assert all(s.pick.difficulty == "rare" for s in fri[:3])


def test_no_repeat_clusters_and_fallback():
    p = picks(nb=2, nm=40, nr=0)
    slots = make_schedule(p, START, 30)
    assert len({s.pick.cluster for s in slots}) == len(slots)
    assert any(s.note.startswith("fallback") for s in slots)


def test_check_schedule_detects_consecutive_cluster():
    a = Pick("a", 1, "medium", 0)
    b = Pick("b", 1, "medium", 1)
    from paint_pipeline.schedule import Slot

    slots = [Slot(1, START, a, ""), Slot(2, START + dt.timedelta(days=1), b, "")]
    probs = check_schedule(slots)
    assert any("same cluster" in p for p in probs)


# ------------------------------------------------------------------------------ Daily Dive
import json  # noqa: E402

from paint_pipeline.paths import DIVES_PATH, TERMS_DIR  # noqa: E402
from paint_pipeline.schedule import DiveTerm, check_dives, make_dives  # noqa: E402

DIVE_START = dt.date(2026, 12, 23)
ALL = ("sagittal", "coronal", "axial")


def dive_pool(n=40):
    kinds = ("broad", "medium", "rare")
    out = []
    for i in range(n):
        views = ALL if i % 3 else ("sagittal", "coronal")
        out.append(DiveTerm(f"t{i:02d}", i // 2 if i < 10 else i, kinds[i % 3], i, views))
    return out


def test_make_dives_satisfies_every_rule():
    pool = dive_pool()
    dives = make_dives(pool, DIVE_START)
    assert len(dives) >= 10
    assert dives[0]["date"] == "2026-12-23"
    assert check_dives(dives, {t.id: t for t in pool}) == []
    assert make_dives(pool, DIVE_START) == dives  # deterministic


def test_make_dives_stops_when_pool_runs_out():
    pool = [DiveTerm(f"t{i}", i, "medium", i, ALL) for i in range(7)]
    # 7 terms: day 2 would reuse terms within 3 days
    dives = make_dives(pool, DIVE_START)
    assert len(dives) == 1


def _day(prompts, date="2026-12-23", number=1):
    return {"date": date, "number": number, "prompts": [{"id": i, "view": v} for i, v in prompts]}


GOOD = [
    ("t00", "sagittal"),
    ("t03", "coronal"),
    ("t06", "axial"),
    ("t01", "sagittal"),
    ("t04", "coronal"),
    ("t02", "axial"),
    ("t05", "sagittal"),
]


def test_check_dives_detects_each_violation():
    terms = {
        f"t{i:02d}": DiveTerm(f"t{i:02d}", i, ("broad", "medium", "rare")[i % 3], i, ALL)
        for i in range(12)
    }
    # reorder GOOD broad -> medium -> rare
    good = sorted(GOOD, key=lambda p: int(p[0][1:]) % 3)
    assert check_dives([_day(good)], terms) == []

    def probs(dives, t=terms):
        return " | ".join(check_dives(dives, t))

    assert "prompts" in probs([_day(good[:6])])
    assert "repeated term" in probs([_day([*good[:6], good[0]])])
    same_cluster = dict(terms, t03=DiveTerm("t03", 0, "broad", 3, ALL))
    assert "cluster twice" in probs([_day(good)], same_cluster)
    one_view = [(i, "sagittal") for i, _ in good]
    assert "view coronal used" in probs([_day(one_view)])
    assert "ordered" in probs([_day(list(reversed(good)))])
    no_axial = dict(terms, t06=DiveTerm("t06", 6, "broad", 6, ("sagittal",)))
    assert "not a playable view" in probs([_day(good)], no_axial)
    later = [_day(good), _day(good, "2026-12-28", 2)]
    assert "repeated" in probs(later)
    swapped = [
        (i, {"sagittal": "coronal", "coronal": "axial", "axial": "sagittal"}[v]) for i, v in good
    ]
    assert "within 3 days" in probs([_day(good), _day(swapped, "2026-12-26", 2)])
    assert "within" not in probs([_day(good), _day(swapped, "2026-12-27", 2)])
    assert "day after" in probs([_day(good), _day(swapped, "2026-12-28", 2)])
    assert "number" in probs([_day(good, number=3)])
    assert "unknown" in probs([_day([*good[:6], ("nope", "axial")])])


def test_generated_dives_follow_every_rule():
    data = json.loads(DIVES_PATH.read_text())
    assert {"schema_version", "license", "attribution", "dives"} <= data.keys()
    dives = data["dives"]
    assert dives[0]["date"] == "2026-12-23"
    assert len(dives) >= 14
    terms = {}
    for f in sorted(TERMS_DIR.glob("*.json")):
        t = json.loads(f.read_text())
        assert f.stem == t["id"]
        assert "date" not in t and "number" not in t
        assert t["license"]["data"] == "ODbL-1.0"
        assert t["playable_views"] and set(t["playable_views"]) <= set(t["views"])
        terms[t["id"]] = DiveTerm(
            t["id"], t["cluster"]["id"], t["difficulty"], 0, tuple(t["playable_views"])
        )
    assert check_dives(dives, terms) == []
