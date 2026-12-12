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
