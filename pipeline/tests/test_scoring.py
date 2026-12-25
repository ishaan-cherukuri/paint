import json

import numpy as np
import pytest
from scipy import ndimage

from paint_pipeline.calibrate import blob_radius, check_puzzle, check_views, random_blobs
from paint_pipeline.encode import decode_bitset, decode_uint8
from paint_pipeline.fixtures import FIXTURE_PATH, synthetic_cases
from paint_pipeline.paths import TERMS_DIR
from paint_pipeline.project import top_fraction, top_fraction_despeckled
from paint_pipeline.scoring import (
    VIEWS,
    dice,
    halo,
    largest_missed_region,
    points,
    score,
    total_from_dices,
    truth_levels,
    view_score,
)

FIXTURES = json.loads(FIXTURE_PATH.read_text())


def decode_case(case):
    brain, answer, painted, labels, overlay = {}, {}, {}, {}, {}
    for v in VIEWS:
        g = case["views"][v]
        shape = (g["h"], g["w"])
        brain[v] = decode_bitset(g["brain"], shape)
        answer[v] = decode_bitset(g["answer"], shape)
        painted[v] = decode_uint8(g["painted"], shape)
        overlay[v] = decode_uint8(g["overlay"], shape)
        labels[v] = decode_uint8(g["labels"], shape)
    return brain, answer, painted, labels, overlay


def test_fixture_file_has_enough_cases():
    names = [c["name"] for c in FIXTURES["cases"]]
    assert len(names) >= 25
    assert sum(n.startswith("real_") for n in names) == 6


@pytest.mark.parametrize("case", FIXTURES["cases"], ids=lambda c: c["name"])
def test_parity_fixture(case):
    brain, answer, painted, labels, overlay = decode_case(case)
    ex = case["expected"]
    for v in VIEWS:
        s = view_score(painted[v], answer[v], overlay[v], brain[v])
        assert s["d"] == ex["views"][v]["d"]
        assert s["points"] == ex["views"][v]["points"]
    hit = {v: painted[v] > 0 for v in VIEWS}
    assert largest_missed_region(hit, answer, labels, case["regions"]) == ex["missed"]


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
    ov = np.zeros(brain.shape, dtype=np.uint8)
    views = {
        "sagittal": (brain, compact, ov),
        "coronal": (brain, specks, ov),
        "axial": (brain, compact, ov),
    }
    res = check_views("synthetic", views)
    assert res["sagittal"].passed and res["axial"].passed
    assert res["sagittal"].perfect == 100
    assert not res["coronal"].passed
    assert any(f.startswith("dilated") for f in res["coronal"].failures)
    assert check_views("synthetic", views)["sagittal"] == res["sagittal"]  # deterministic


def test_truth_tercile_rule():
    a = np.ones((1, 6), dtype=bool)
    ov = np.array([[60, 10, 50, 20, 40, 30]], dtype=np.uint8)  # sorted v: q1 = v[2], q2 = v[4]
    assert truth_levels(a, ov).tolist() == [[3, 1, 3, 1, 2, 2]]
    assert truth_levels(a, np.full((1, 6), 9, np.uint8)).tolist() == [[3] * 6]  # ties -> top
    a[0, 0] = False  # non-answer cells are 0; n = 5: q1 = v[1] = 20, q2 = v[3] = 40
    assert truth_levels(a, ov).tolist() == [[0, 1, 3, 2, 3, 2]]
    assert truth_levels(np.zeros((2, 2), bool), np.zeros((2, 2), np.uint8)).sum() == 0


def test_halo_is_two_cells_8_connected_inside_brain():
    a = np.zeros((9, 9), dtype=bool)
    a[4, 4] = True
    brain = np.ones_like(a)
    brain[:, 0] = False
    h = halo(a, brain)
    assert h.sum() == 25 - 1  # 5x5 square minus the answer
    assert h[2, 2] and h[6, 6] and not h[1, 4] and not h[4, 4]
    a[4, 1] = True
    assert not halo(a, brain)[:, 0].any()  # clipped to the brain


def test_halo_paint_counts_a_quarter():
    a = np.zeros((1, 9), dtype=bool)
    a[0, 4] = True
    brain = np.ones_like(a)
    ov = np.zeros(a.shape, np.uint8)
    near = a * 3
    near[0, 2] = 3  # 2 cells away: halo, p = 0.25
    far = a * 3
    far[0, 1] = 3  # 3 cells away: full weight
    assert view_score(near, a, ov, brain)["d"] == 2 / 2.25
    assert view_score(far, a, ov, brain)["d"] == 2 / 3


def test_points_curve():
    assert points(0.0) == 0 and points(0.10) == 0
    assert points(0.40) == 50
    assert points(0.70) == 100 and points(1.0) == 100
    assert points(0.1031) == 1
    assert points(0.1029) == 0


def test_levels_weight_and_clip_to_brain():
    a = np.array([[1, 1, 0]], dtype=bool)
    brain = np.array([[1, 1, 0]], dtype=bool)
    ov = np.array([[0, 255, 0]], np.uint8)  # n = 2: q1 = v[0] = 0, q2 = v[1] = 255 -> 2, 3
    assert truth_levels(a, ov).tolist() == [[2, 3, 0]]
    perfect = np.array([[2, 3, 3]], np.uint8)  # level outside the brain ignored
    # soft weights: perfect shading is D = 2(.64 + 1) / 3.6 < 1, still 100 points
    assert view_score(perfect, a, ov, brain)["d"] == pytest.approx(3.28 / 3.6)
    assert view_score(perfect, a, ov, brain)["points"] == 100
    flat = np.array([[1, 1, 0]], np.uint8)  # p .6 .6, t .8 1: 2(.48+.6)/(1.2+1.8)
    assert view_score(flat, a, ov, brain)["d"] == pytest.approx(0.72)


@pytest.mark.skipif(not list(TERMS_DIR.glob("*.json")), reason="no term files")
def test_sanity_on_a_real_term():
    f = sorted(TERMS_DIR.glob("*.json"))[0]
    p = json.loads(f.read_text())
    sq = np.ones((3, 3), dtype=bool)
    for v in p["playable_views"]:
        g = p["views"][v]
        shape = (g["h"], g["w"])
        brain = decode_bitset(g["brain"], shape)
        ans = decode_bitset(g["answer"], shape)
        ov = decode_uint8(g["overlay"], shape)

        def pts(levels, ans=ans, ov=ov, brain=brain):
            return view_score(np.asarray(levels, np.uint8), ans, ov, brain)["points"]

        assert pts(truth_levels(ans, ov)) == 100
        assert pts(ans) >= 90  # exact answer painted once
        assert pts(ndimage.binary_dilation(ans, sq)) > 70
        assert pts(brain) == 0
        assert pts(brain * 3) == 0
        assert pts(np.zeros(shape)) == 0
