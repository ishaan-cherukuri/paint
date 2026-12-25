"""``ptb-fixtures``: write ``shared/fixtures/scoring.json``, the Python/TS scoring parity cases.

Every case stores its inputs (per-view dims, ``brain``/``answer`` as base64 bitsets,
``painted`` paint levels 0..3 and ``overlay``/``labels`` as base64 uint8, ``regions``) and the
outputs of ``scoring.view_score`` (per view: weighted Dice ``d`` and ``points``) and
``scoring.largest_missed_region`` (on painted > 0). ``pipeline/tests/test_scoring.py`` and
``web/src/lib/scoring.test.ts`` both replay the file and must match exactly. Deterministic:
synthetic cases are hand-built, real-puzzle paintings use fixed RNG seeds.
"""

from __future__ import annotations

import argparse
import json

import numpy as np
from scipy import ndimage

from paint_pipeline.calibrate import blob_radius, puzzle_seed, random_blobs
from paint_pipeline.encode import decode_bitset, decode_uint8, encode_bitset, encode_uint8
from paint_pipeline.paths import REPO_DIR, TERMS_DIR
from paint_pipeline.scoring import VIEWS, largest_missed_region, truth_levels, view_score

FIXTURE_PATH = REPO_DIR / "shared" / "fixtures" / "scoring.json"
REAL_PUZZLES = 6

Grid = dict[str, np.ndarray]


def make_case(
    name, desc, brain: Grid, answer: Grid, painted: Grid, labels=None, regions=None, overlay=None
):
    """``painted``: bool (= level 1) or paint levels 0..3. ``overlay`` defaults to all zeros
    (every answer cell then has truth weight 1.0)."""
    painted = {v: np.asarray(painted[v]).astype(np.uint8) for v in VIEWS}
    if overlay is None:
        overlay = {v: np.zeros(brain[v].shape, dtype=np.uint8) for v in VIEWS}
    if regions is None:
        regions = ["none", "Region A", "Region B", "Region C"]
    if labels is None:  # default: every answer cell labelled 1
        labels = {v: np.where(answer[v], 1, 0).astype(np.uint8) for v in VIEWS}
    views = {}
    for v in VIEWS:
        h, w = brain[v].shape
        assert answer[v].shape == painted[v].shape == labels[v].shape == overlay[v].shape == (h, w)
        assert painted[v].max(initial=0) <= 3
        assert not (answer[v] & ~brain[v]).any(), "answer must be inside brain"
        views[v] = {
            "w": int(w),
            "h": int(h),
            "brain": encode_bitset(brain[v]),
            "answer": encode_bitset(answer[v]),
            "painted": encode_uint8(painted[v]),
            "overlay": encode_uint8(np.asarray(overlay[v], dtype=np.uint8)),
            "labels": encode_uint8(np.asarray(labels[v], dtype=np.uint8)),
        }
    scores = {v: view_score(painted[v], answer[v], overlay[v], brain[v]) for v in VIEWS}
    missed = largest_missed_region({v: painted[v] > 0 for v in VIEWS}, answer, labels, regions)
    return {
        "name": name,
        "description": desc,
        "regions": list(regions),
        "views": views,
        "expected": {"views": scores, "missed": missed},
    }


def grids(shape=(5, 7), fill=False) -> Grid:
    return {v: np.full(shape, fill, dtype=bool) for v in VIEWS}


def counts_case(name, desc, ipt: list[tuple[int, int, int]], side=30):
    """Full-brain square grids with prescribed (intersection, |P|, |T|) per view, so the
    Dice values are exact rationals (used for the round-half-up boundary cases)."""
    brain = grids((side, side), True)
    answer, painted = grids((side, side)), grids((side, side))
    for v, (i, p, t) in zip(VIEWS, ipt, strict=True):
        assert i <= min(p, t) and p + t - i <= side * side
        answer[v].ravel()[:t] = True
        painted[v].ravel()[t - i : t - i + p] = True
    return make_case(name, desc, brain, answer, painted)


def synthetic_cases() -> list[dict]:
    cases = []
    b = grids(fill=True)
    b_round = grids()
    for v in VIEWS:  # brain with corners outside
        b_round[v][1:4, :] = True
        b_round[v][:, 1:6] = True
    ans = grids()
    for v in VIEWS:
        ans[v][1:3, 2:5] = True
    empty = grids()

    cases.append(make_case("empty_paint", "nothing painted", b_round, ans, empty))
    cases.append(
        make_case(
            "all_painted", "every cell painted incl. outside brain", b_round, ans, grids(fill=True)
        )
    )
    cases.append(
        make_case("perfect", "painting == answer", b_round, ans, {v: ans[v].copy() for v in VIEWS})
    )
    outside = grids()
    for v in VIEWS:
        outside[v][0, 0] = outside[v][4, 6] = outside[v][0, 6] = True
    cases.append(
        make_case(
            "paint_outside_brain_only", "only corner cells outside brain", b_round, ans, outside
        )
    )
    p = {v: ans[v] | outside[v] for v in VIEWS}
    cases.append(
        make_case(
            "perfect_plus_outside", "answer + outside-brain cells -> still 100", b_round, ans, p
        )
    )
    cases.append(
        make_case("both_empty", "empty answer and empty paint -> dice 1 per view", b, empty, empty)
    )
    p = grids()
    for v in VIEWS:
        p[v][2, 3] = True
    cases.append(make_case("empty_answer_some_paint", "empty answer, paint -> dice 0", b, empty, p))
    mixed_ans = {"sagittal": ans["sagittal"], "coronal": empty["coronal"], "axial": ans["axial"]}
    mixed_p = {"sagittal": ans["sagittal"], "coronal": empty["coronal"], "axial": empty["axial"]}
    cases.append(
        make_case("mixed_empty_views", "1.0 / empty-empty 1.0 / 0.0", b, mixed_ans, mixed_p)
    )
    p = grids()
    for v in VIEWS:
        p[v][1, 2:5] = True  # top row of the answer
    cases.append(make_case("half_found", "top row of a 2x3 answer", b, ans, p))

    # round-half-up boundaries (exact rationals; whatever IEEE gives, both sides must agree)
    cases.append(counts_case("round_50", "mean exactly 0.5", [(1, 2, 2), (1, 2, 2), (1, 2, 2)]))
    cases.append(counts_case("round_705", "mean 0.705 -> 70.5", [(141, 200, 200)] * 3))
    cases.append(counts_case("round_125", "mean 0.125 -> 12.5", [(3, 8, 8), (0, 1, 1), (0, 1, 1)]))
    cases.append(counts_case("round_025", "mean 0.025 -> 2.5", [(3, 40, 40), (0, 1, 1), (0, 1, 1)]))
    cases.append(
        counts_case("round_005", "mean 0.005 -> 0.5", [(3, 200, 200), (0, 1, 1), (0, 1, 1)])
    )
    cases.append(
        counts_case(
            "round_995", "mean 0.995 -> 99.5", [(197, 200, 200), (200, 200, 200), (200, 200, 200)]
        )
    )
    cases.append(counts_case("round_345", "mean 0.345 -> 34.5", [(69, 200, 200)] * 3))
    cases.append(counts_case("round_335", "mean 0.335 -> 33.5", [(67, 200, 200)] * 3))
    cases.append(counts_case("round_third", "mean 1/3", [(1, 1, 1), (0, 1, 1), (0, 1, 1)]))
    cases.append(counts_case("round_two_thirds", "mean 2/3", [(1, 1, 1), (1, 1, 1), (0, 1, 1)]))

    # missed-region rules
    a = grids((6, 8))
    bb = grids((6, 8), True)
    for v in VIEWS:  # two separate 2-cell components in each view
        a[v][1, 1:3] = True
        a[v][4, 5:7] = True
    cases.append(
        make_case(
            "missed_tie_same_view_and_across_views",
            "equal comps -> sagittal, first index",
            bb,
            a,
            grids((6, 8)),
        )
    )
    a2 = {v: a[v].copy() for v in VIEWS}
    a2["axial"][4, 4] = True  # axial second comp now 3 cells
    cases.append(
        make_case(
            "missed_largest_in_axial", "axial has the biggest component", bb, a2, grids((6, 8))
        )
    )
    p = {v: a[v].copy() for v in VIEWS}
    p["sagittal"][1, 1:3] = False  # only sagittal first comp missed, plus coronal second
    p["coronal"][4, 5:7] = False
    cases.append(
        make_case("missed_tie_partial_paint", "sagittal comp beats equal coronal", bb, a, p)
    )
    d = grids((6, 8))
    for v in VIEWS:
        d[v][1, 1] = d[v][2, 2] = d[v][3, 3] = True  # diagonal: three 1-cell 4-components
    d["coronal"][0, 6] = d["coronal"][1, 6] = True
    cases.append(
        make_case("missed_diagonal_is_not_connected", "4-connectivity", bb, d, grids((6, 8)))
    )
    lab = {v: np.zeros((6, 8), dtype=np.uint8) for v in VIEWS}
    blk = grids((6, 8))
    for v in VIEWS:
        blk[v][1:3, 1:4] = True  # 6 cells
    lab["sagittal"][1, 1:4] = 3
    lab["sagittal"][2, 1:4] = 2  # 3 vs 3 -> tie -> smallest index 2
    for v in ("coronal", "axial"):
        lab[v][blk[v]] = 1
    cases.append(
        make_case("missed_label_tie", "label tie -> smallest index", bb, blk, grids((6, 8)), lab)
    )
    lab2 = {v: np.zeros((6, 8), dtype=np.uint8) for v in VIEWS}
    lab2["sagittal"][1, 1] = 0
    lab2["sagittal"][1, 2:4] = 3
    lab2["sagittal"][2, 1:4] = 0  # zeros ignored: majority nonzero label is 3
    cases.append(
        make_case("missed_label_ignores_zero", "zeros not counted", bb, blk, grids((6, 8)), lab2)
    )
    lab3 = {v: np.zeros((6, 8), dtype=np.uint8) for v in VIEWS}
    cases.append(
        make_case(
            "missed_unlabelled", "no nonzero label -> region null", bb, blk, grids((6, 8)), lab3
        )
    )
    cases.append(
        make_case(
            "missed_none", "everything found -> null", bb, blk, {v: blk[v].copy() for v in VIEWS}
        )
    )
    # v2: truth terciles, paint levels, halo
    tb = grids((9, 11), True)
    ta = grids((9, 11))
    tov = {v: np.zeros((9, 11), dtype=np.uint8) for v in VIEWS}
    for v in VIEWS:
        ta[v][3:5, 3:6] = True  # 6 cells
    tov["sagittal"][3:5, 3:6] = [[10, 20, 30], [40, 50, 60]]  # q1 = 30, q2 = 50 -> 1 1 2 2 3 3
    tov["coronal"][3:5, 3:6] = [[7, 7, 7], [7, 7, 9]]  # ties: q1 = q2 = 7 -> all level 3
    tov["axial"][3:5, 3:6] = [[200, 0, 5], [5, 5, 200]]  # q1 = 5, q2 = 5
    truth = {v: truth_levels(ta[v], tov[v]) for v in VIEWS}

    def tcase(name, desc, painted, brain=tb):
        return make_case(name, desc, brain, ta, painted, overlay=tov)

    cases.append(tcase("v2_perfect_shading", "levels == truth levels -> 100", truth))
    cases.append(tcase("v2_answer_level1", "answer painted once", ta))
    cases.append(tcase("v2_answer_level3", "answer painted dark", {v: ta[v] * 3 for v in VIEWS}))
    cases.append(
        tcase(
            "v2_inverted_shading",
            "dark on the weak cells",
            {v: np.where(ta[v], 4 - truth[v], 0) for v in VIEWS},
        )
    )
    ring1 = {
        v: ndimage.binary_dilation(ta[v], structure=np.ones((3, 3), dtype=bool)) for v in VIEWS
    }
    ring2 = {
        v: ndimage.binary_dilation(ring1[v], structure=np.ones((3, 3), dtype=bool)) for v in VIEWS
    }
    cases.append(tcase("v2_halo1", "answer + 1-cell overpaint (halo, x0.25)", ring1))
    cases.append(tcase("v2_halo2", "answer + 2-cell overpaint (all halo)", ring2))
    far = {v: ta[v] | (ndimage.binary_dilation(ring2[v]) & ~ring2[v]) for v in VIEWS}
    cases.append(tcase("v2_beyond_halo", "answer + a ring 3 cells out (full weight)", far))
    mixed = {v: np.where(ring2[v], 1, 0) + np.where(ring1[v], 1, 0) + ta[v] for v in VIEWS}
    cases.append(tcase("v2_mixed_levels", "levels 3 / 2 / 1 from the centre out", mixed))
    cases.append(tcase("v2_whole_dark", "every cell at level 3", {v: tb[v] * 3 for v in VIEWS}))
    tround = {v: tb[v].copy() for v in VIEWS}
    for v in VIEWS:
        tround[v][0, :] = tround[v][:, 0] = False
    cases.append(
        tcase(
            "v2_levels_outside_brain",
            "level 3 outside the brain is ignored",
            {v: np.where(tround[v], truth[v], 3) for v in VIEWS},
            tround,
        )
    )

    # non-square, differently sized views
    shapes = {"sagittal": (4, 9), "coronal": (5, 5), "axial": (7, 3)}
    nb = {v: np.ones(s, dtype=bool) for v, s in shapes.items()}
    na = {v: np.zeros(s, dtype=bool) for v, s in shapes.items()}
    npnt = {v: np.zeros(s, dtype=bool) for v, s in shapes.items()}
    na["sagittal"][0, 6:9] = na["sagittal"][3, 0] = True
    na["coronal"][2:4, 2] = True
    na["axial"][6, 0:3] = na["axial"][0:3, 2] = True
    npnt["sagittal"][0, 8] = npnt["coronal"][2, 2] = npnt["axial"][6, 1] = True
    cases.append(
        make_case("odd_dims", "different non-square dims per view (bit padding)", nb, na, npnt)
    )
    return cases


def real_cases() -> list[dict]:
    index = sorted(TERMS_DIR.glob("*.json"))
    picks = index[:: max(1, len(index) // REAL_PUZZLES)][:REAL_PUZZLES]
    kinds = ["dilated", "random_blobs", "random_cells", "top_half", "shifted", "shifted_union"]
    cases = []
    for f, kind in zip(picks, kinds, strict=True):
        p = json.loads(f.read_text())
        rng = np.random.default_rng(puzzle_seed(p["id"]) ^ 0xF1C7)
        brain, answer, labels, painted, overlay = {}, {}, {}, {}, {}
        for v in VIEWS:
            g = p["views"][v]
            shape = (g["h"], g["w"])
            brain[v] = decode_bitset(g["brain"], shape)
            answer[v] = decode_bitset(g["answer"], shape)
            labels[v] = decode_uint8(g["labels"], shape)
            overlay[v] = decode_uint8(g["overlay"], shape)
            a = answer[v]
            if kind == "dilated":  # once over a 3-cell margin, the hot core dark
                sq = np.ones((3, 3), dtype=bool)
                dil = ndimage.binary_dilation(a, structure=sq, iterations=3) & brain[v]
                core = truth_levels(a, overlay[v]) == 3
                painted[v] = np.where(core, 3, dil.astype(np.uint8))
            elif kind == "random_blobs":
                painted[v] = random_blobs(brain[v], int(a.sum()), blob_radius(a), rng)
            elif kind == "random_cells":
                # random levels 1..3, includes cells outside the brain
                painted[v] = (rng.random(shape) < 0.08) * rng.integers(1, 4, shape)
            elif kind == "top_half":
                painted[v] = a.copy()
                painted[v][: shape[0] // 2] = False
            elif kind == "shifted":
                painted[v] = np.roll(
                    a, (int(rng.integers(-4, 5)), int(rng.integers(-4, 5))), (0, 1)
                )
            else:
                painted[v] = np.roll(a, (3, -2), (0, 1)) | (rng.random(shape) < 0.02)
        cases.append(
            make_case(
                f"real_{p['id']}_{kind}",
                f"term {p['id']}, painting: {kind}",
                brain,
                answer,
                painted,
                labels,
                p["regions"],
                overlay,
            )
        )
    return cases


def build() -> dict:
    cases = synthetic_cases() + real_cases()
    names = [c["name"] for c in cases]
    assert len(set(names)) == len(names)
    return {
        "schema": "paint-the-brain scoring parity fixtures v2",
        "generated_by": "cd pipeline && uv run ptb-fixtures",
        "view_order": list(VIEWS),
        "cases": cases,
    }


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="ptb-fixtures")
    ap.parse_args(argv)
    data = build()
    FIXTURE_PATH.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE_PATH.write_text(json.dumps(data, indent=1) + "\n")
    print(f"wrote {len(data['cases'])} cases to {FIXTURE_PATH}")
    for c in data["cases"]:
        ex = c["expected"]
        pts = [ex["views"][v]["points"] for v in VIEWS]
        print(f"  {c['name']}: points {pts}, missed {ex['missed']}")


if __name__ == "__main__":
    main()
