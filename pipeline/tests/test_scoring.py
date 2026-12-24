import json

import numpy as np
import pytest

from paint_pipeline.calibrate import blob_radius, check_puzzle, check_views, random_blobs
from paint_pipeline.encode import decode_bitset, decode_uint8
from paint_pipeline.fixtures import FIXTURE_PATH, synthetic_cases
from paint_pipeline.project import top_fraction, top_fraction_despeckled
from paint_pipeline.scoring import VIEWS, dice, largest_missed_region, score, total_from_dices

FIXTURES = json.loads(FIXTURE_PATH.read_text())


def decode_case(case):
    brain, answer, painted, labels = {}, {}, {}, {}
    for v in VIEWS:
        g = case["views"][v]
        shape = (g["h"], g["w"])
        brain[v] = decode_bitset(g["brain"], shape)
        answer[v] = decode_bitset(g["answer"], shape)
        painted[v] = decode_bitset(g["painted"], shape)
        labels[v] = decode_uint8(g["labels"], shape)
    return brain, answer, painted, labels


def test_fixture_file_has_enough_cases():
    names = [c["name"] for c in FIXTURES["cases"]]
    assert len(names) >= 25
    assert sum(n.startswith("real_") for n in names) == 6


@pytest.mark.parametrize("case", FIXTURES["cases"], ids=lambda c: c["name"])
def test_parity_fixture(case):
    brain, answer, painted, labels = decode_case(case)
    s = score(painted, answer, brain)
    ex = case["expected"]
    for v in VIEWS:
        assert abs(s["views"][v] - ex["views"][v]) <= 1e-12
    assert s["total"] == ex["total"]
    assert largest_missed_region(painted, answer, labels, case["regions"]) == ex["missed"]


def test_synthetic_fixtures_up_to_date():
    current = {c["name"]: c for c in FIXTURES["cases"]}
    for c in synthetic_cases():
        assert current[c["name"]] == json.loads(json.dumps(c)), c["name"]


def test_dice_rules():
    t = np.array([[1, 1, 0, 0]], dtype=bool)
    assert dice(np.zeros_like(t), np.zeros_like(t)) == 1.0
    assert dice(t, t) == 1.0
    assert dice(np.zeros_like(t), t) == 0.0
    assert dice(np.array([[1, 0, 1, 0]], dtype=bool), t) == 0.5


def test_round_half_up():
    assert total_from_dices([0.5, 0.5, 0.5]) == 50
    assert total_from_dices([1.0, 1.0, 0.0]) == 67
    assert total_from_dices([0.125 * 3, 0.0, 0.0]) == 13  # 12.5 -> 13


def test_paint_outside_brain_ignored():
    brain = {v: np.array([[0, 1, 1, 0]], dtype=bool) for v in VIEWS}
    ans = {v: np.array([[0, 1, 0, 0]], dtype=bool) for v in VIEWS}
    p = {v: np.array([[1, 1, 0, 1]], dtype=bool) for v in VIEWS}
    assert score(p, ans, brain)["total"] == 100


def test_missed_region_none_when_all_found():
    a = {v: np.eye(3, dtype=bool) for v in VIEWS}
    lab = {v: a[v].astype(np.uint8) for v in VIEWS}
    assert largest_missed_region(a, a, lab, ["none", "X"]) is None


def test_despeckled_matches_top_fraction_when_min_size_1():
    rng = np.random.default_rng(0)
    v = rng.random((20, 30))
    sup = np.ones_like(v, dtype=bool)
    assert np.array_equal(top_fraction_despeckled(v, sup, 0.1, 1), top_fraction(v, sup, 0.1))


def test_despeckled_has_no_specks_and_keeps_size():
    from scipy import ndimage

    rng = np.random.default_rng(1)
    v = ndimage.gaussian_filter(rng.random((60, 60)), 1.5)
    sup = np.ones_like(v, dtype=bool)
    k = round(0.05 * sup.sum())
    m = top_fraction_despeckled(v, sup, 0.05, 5)
    lab, _ = ndimage.label(m, structure=np.ones((3, 3), dtype=bool))
    sizes = np.bincount(lab.ravel())[1:]
    assert sizes.min() >= 5
    assert k <= m.sum() <= k + 4


def test_random_blobs_exact_count_inside_brain():
    brain = np.zeros((40, 40), dtype=bool)
    brain[5:35, 5:35] = True
    rng = np.random.default_rng(3)
    for n in (1, 17, 200):
        b = random_blobs(brain, n, 3.0, rng)
        assert b.sum() == n
        assert not (b & ~brain).any()


def test_blob_radius_ignores_specks():
    a = np.zeros((30, 30), dtype=bool)
    a[5:15, 5:15] = True  # 100-cell blob
    a[25, 25] = a[27, 2] = True  # specks
    assert blob_radius(a) == pytest.approx(np.sqrt(100 / np.pi))


def test_check_puzzle_on_compact_answer_passes():
    brain = np.zeros((80, 80), dtype=bool)
    brain[5:75, 5:75] = True
    ans = np.zeros_like(brain)
    ans[30:46, 30:46] = True  # 256 cells ~ 5% of 4900
    views = {v: (brain, ans) for v in VIEWS}
    res = check_puzzle("synthetic", views)
    assert res.perfect == 100
    assert res.passed, res.failures


def test_check_views_gates_each_view_alone():
    brain = np.zeros((80, 80), dtype=bool)
    brain[5:75, 5:75] = True
    compact = np.zeros_like(brain)
    compact[30:46, 30:46] = True
    specks = np.zeros_like(brain)  # 256 isolated cells: one-cell slop wrecks the dilated case
    specks[8:72:4, 8:72:4] = True
    views = {"sagittal": (brain, compact), "coronal": (brain, specks), "axial": (brain, compact)}
    res = check_views("synthetic", views)
    assert res["sagittal"].passed and res["axial"].passed
    assert res["sagittal"].perfect == 100
    assert not res["coronal"].passed
    assert any(f.startswith("dilated") for f in res["coronal"].failures)
    assert check_views("synthetic", views)["sagittal"] == res["sagittal"]  # deterministic
