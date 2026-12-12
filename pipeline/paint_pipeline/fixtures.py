"""``ptb-fixtures``: write ``shared/fixtures/scoring.json``, the Python/TS scoring parity cases.

Every case stores its inputs (per-view dims, ``brain``/``answer``/``painted`` as base64
bitsets, ``labels`` as base64 uint8, ``regions``) and the outputs of ``scoring.score`` and
``scoring.largest_missed_region``. ``pipeline/tests/test_scoring.py`` and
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
from paint_pipeline.paths import PUZZLES_DIR, REPO_DIR
from paint_pipeline.scoring import VIEWS, largest_missed_region, score

FIXTURE_PATH = REPO_DIR / "shared" / "fixtures" / "scoring.json"
REAL_PUZZLES = 6

Grid = dict[str, np.ndarray]


def make_case(name, desc, brain: Grid, answer: Grid, painted: Grid, labels=None, regions=None):
    if regions is None:
        regions = ["none", "Region A", "Region B", "Region C"]
    if labels is None:  # default: every answer cell labelled 1
        labels = {v: np.where(answer[v], 1, 0).astype(np.uint8) for v in VIEWS}
    views = {}
    for v in VIEWS:
        h, w = brain[v].shape
        assert answer[v].shape == painted[v].shape == labels[v].shape == (h, w)
        assert not (answer[v] & ~brain[v]).any(), "answer must be inside brain"
        views[v] = {
            "w": int(w),
            "h": int(h),
            "brain": encode_bitset(brain[v]),
            "answer": encode_bitset(answer[v]),
            "painted": encode_bitset(painted[v]),
            "labels": encode_uint8(np.asarray(labels[v], dtype=np.uint8)),
        }
    s = score(painted, answer, brain)
    missed = largest_missed_region(painted, answer, labels, regions)
    return {
        "name": name,
        "description": desc,
        "regions": list(regions),
        "views": views,
        "expected": {"views": s["views"], "total": s["total"], "missed": missed},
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
    cases.append(counts_case("round_345", "mean 0.345 -> 34.5", [(69, 100, 100)] * 3))
    cases.append(counts_case("round_335", "mean 0.335 -> 33.5", [(67, 100, 100)] * 3))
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
    index = json.loads((PUZZLES_DIR / "index.json").read_text())["puzzles"]
    picks = index[:: max(1, len(index) // REAL_PUZZLES)][:REAL_PUZZLES]
    kinds = ["dilated", "random_blobs", "random_cells", "top_half", "shifted", "shifted_union"]
    cases = []
    for e, kind in zip(picks, kinds, strict=True):
        p = json.loads((PUZZLES_DIR / f"{e['date']}.json").read_text())
        rng = np.random.default_rng(puzzle_seed(p["id"]) ^ 0xF1C7)
        brain, answer, labels, painted = {}, {}, {}, {}
        for v in VIEWS:
            g = p["views"][v]
            shape = (g["h"], g["w"])
            brain[v] = decode_bitset(g["brain"], shape)
            answer[v] = decode_bitset(g["answer"], shape)
            labels[v] = decode_uint8(g["labels"], shape)
            a = answer[v]
            if kind == "dilated":
                painted[v] = ndimage.binary_dilation(a, structure=np.ones((3, 3), dtype=bool))
            elif kind == "random_blobs":
                painted[v] = random_blobs(brain[v], int(a.sum()), blob_radius(a), rng)
            elif kind == "random_cells":
                painted[v] = rng.random(shape) < 0.08  # includes cells outside the brain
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
                f"puzzle {p['date']} ({p['id']}), painting: {kind}",
                brain,
                answer,
                painted,
                labels,
                p["regions"],
            )
        )
    return cases


def build() -> dict:
    cases = synthetic_cases() + real_cases()
    names = [c["name"] for c in cases]
    assert len(set(names)) == len(names)
    return {
        "schema": "paint-the-brain scoring parity fixtures v1",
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
        print(f"  {c['name']}: total {ex['total']}, missed {ex['missed']}")


if __name__ == "__main__":
    main()
