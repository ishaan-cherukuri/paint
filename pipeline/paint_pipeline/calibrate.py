"""``ptb-calibrate``: choose the projection method by checking that scoring behaves sensibly.

For every cached puzzle (``data/derived/<id>.npz``) and each projection method, the answer is
re-projected with ``project.py`` and four synthetic paintings are scored with
``scoring.score`` (total, 0-100):

1. perfect: painting = answer                                   -> must be 100
2. dilated: answer dilated by one cell (3x3 square), clipped to brain -> must be > 70
3. whole brain painted                                          -> must be < 25
4. random blobs: union of discs (radius = typical answer blob radius) placed uniformly inside
   the brain until the cell count equals the answer's, per view; mean total over 20 draws
   with a fixed per-puzzle seed                                 -> must be < 15

The same checks (``check_puzzle``) gate the legacy single-term schedule in ``ptb-build``. The
Daily Dive gate is ``check_views``: the same four cases per view, scored with the v2 points
(``scoring.view_score``).
"""

from __future__ import annotations

import argparse
import hashlib
import json
from dataclasses import asdict, dataclass, field

import numpy as np
from scipy import ndimage

from paint_pipeline import config
from paint_pipeline.paths import DERIVED_DIR, REPORTS_DIR
from paint_pipeline.project import VIEWS, overlay_u8, project_view
from paint_pipeline.scoring import score, truth_levels, view_score

METHODS = ("threshold_then_project", "project_then_threshold")
N_DRAWS = 20
TARGETS = {"perfect": 100, "dilated": 70, "whole_brain": 25, "random_blobs": 15}

# view -> (brain, answer, overlay): bool, bool, uint8 [h, w]
Views = dict[str, tuple[np.ndarray, np.ndarray, np.ndarray]]


@dataclass
class CalibResult:
    id: str
    perfect: int
    dilated: int
    whole_brain: int
    random_blobs: float
    blob_radius: dict[str, float]
    answer_cells: dict[str, int]
    failures: list[str] = field(default_factory=list)

    @property
    def passed(self) -> bool:
        return not self.failures


def puzzle_seed(pid: str) -> int:
    return int.from_bytes(hashlib.sha256(pid.encode()).digest()[:8], "little")


def blob_radius(answer: np.ndarray) -> float:
    """Radius of the equal-area disc of the typical answer blob.

    Typical blob = the 8-connected component containing the median answer cell when cells are
    ordered by the size of their component (area-weighted median component size), so a few
    one-cell specks do not shrink the radius. At least 1 cell.
    """
    lab, n = ndimage.label(answer, structure=np.ones((3, 3), dtype=bool))
    if n == 0:
        return 1.0
    sizes = np.bincount(lab.ravel())[1:]
    per_cell = np.sort(np.repeat(sizes, sizes))
    med = float(per_cell[(per_cell.size - 1) // 2])
    return max(1.0, float(np.sqrt(med / np.pi)))


def random_blobs(brain: np.ndarray, n_cells: int, radius: float, rng: np.random.Generator):
    """Union of discs centred on uniformly chosen brain cells, trimmed to exactly n_cells."""
    h, w = brain.shape
    out = np.zeros_like(brain, dtype=bool)
    target = min(n_cells, int(brain.sum()))
    if target == 0:
        return out
    centres = np.flatnonzero(brain)
    rr, cc = np.mgrid[0:h, 0:w]
    count = 0
    while count < target:
        r0, c0 = divmod(int(centres[rng.integers(centres.size)]), w)
        d2 = (rr - r0) ** 2 + (cc - c0) ** 2
        new = (d2 <= radius * radius) & brain & ~out
        n_new = int(new.sum())
        if count + n_new > target:  # keep the cells closest to this disc's centre
            idx = np.flatnonzero(new)
            keep = idx[np.argsort(d2.ravel()[idx], kind="stable")[: target - count]]
            new = np.zeros_like(new)
            new.ravel()[keep] = True
            n_new = target - count
        out |= new
        count += n_new
    return out


def check_puzzle(pid: str, views: Views) -> CalibResult:
    brain = {v: views[v][0] for v in VIEWS}
    answer = {v: views[v][1] for v in VIEWS}
    sq = np.ones((3, 3), dtype=bool)
    perfect = score(answer, answer, brain)["total"]
    dilated = {v: ndimage.binary_dilation(answer[v], structure=sq) & brain[v] for v in VIEWS}
    dil = score(dilated, answer, brain)["total"]
    whole = score(brain, answer, brain)["total"]
    radius = {v: blob_radius(answer[v]) for v in VIEWS}
    rng = np.random.default_rng(puzzle_seed(pid))
    totals = []
    for _ in range(N_DRAWS):
        paint = {v: random_blobs(brain[v], int(answer[v].sum()), radius[v], rng) for v in VIEWS}
        totals.append(score(paint, answer, brain)["total"])
    rand = round(float(np.mean(totals)), 2)
    res = CalibResult(
        pid,
        perfect,
        dil,
        whole,
        rand,
        {v: round(radius[v], 3) for v in VIEWS},
        {v: int(answer[v].sum()) for v in VIEWS},
    )
    return _gate(res)


def _gate(res: CalibResult) -> CalibResult:
    if res.perfect != TARGETS["perfect"]:
        res.failures.append(f"perfect {res.perfect} != 100")
    if not res.dilated > TARGETS["dilated"]:
        res.failures.append(f"dilated {res.dilated} <= {TARGETS['dilated']}")
    if not res.whole_brain < TARGETS["whole_brain"]:
        res.failures.append(f"whole-brain {res.whole_brain} >= {TARGETS['whole_brain']}")
    if not res.random_blobs < TARGETS["random_blobs"]:
        res.failures.append(f"random-blobs {res.random_blobs} >= {TARGETS['random_blobs']}")
    return res


def check_views(pid: str, views: Views) -> dict[str, CalibResult]:
    """The Daily Dive gate: each view scored alone with ``scoring.view_score`` (v2 points).

    perfect = each answer cell painted at the level of its truth weight (must be 100);
    dilated = answer dilated once (3x3) painted once (> 70); whole brain painted once (< 25);
    random blobs (as ``check_puzzle``, painted once; < 15). Random blobs use a fresh RNG per
    view seeded by sha256(puzzle id), so a view's result does not depend on the other views.
    """
    out = {}
    sq = np.ones((3, 3), dtype=bool)
    for v in VIEWS:
        brain, answer, overlay = views[v]

        def pts(levels, answer=answer, overlay=overlay, brain=brain):
            return view_score(levels.astype(np.uint8), answer, overlay, brain)["points"]

        radius = blob_radius(answer)
        rng = np.random.default_rng(puzzle_seed(pid))
        n = int(answer.sum())
        rand = [pts(random_blobs(brain, n, radius, rng)) for _ in range(N_DRAWS)]
        out[v] = _gate(
            CalibResult(
                pid,
                pts(truth_levels(answer, overlay)),
                pts(ndimage.binary_dilation(answer, structure=sq)),
                pts(brain),
                round(float(np.mean(rand)), 2),
                {v: round(radius, 3)},
                {v: n},
            )
        )
    return out


def project_views(
    z, brain, mask3d, method, min_component: int = config.MIN_ANSWER_COMPONENT
) -> Views:
    out = {}
    peak = float(np.max(np.where(brain, z, -np.inf)))  # as build.puzzle_json
    for v in VIEWS:
        vd = project_view(z, brain, mask3d, v, method, config.TOP_FRACTION, min_component)
        out[v] = (vd.brain, vd.answer, overlay_u8(vd.zmip, vd.brain, peak))
    return out


def load_cache(path):
    with np.load(path) as f:
        return f["z"].astype(np.float64), f["brain"].astype(bool), f["mask3d"].astype(bool)


def _stats(xs) -> dict:
    a = np.asarray(xs, dtype=float)
    return {"min": float(a.min()), "median": float(np.median(a)), "max": float(a.max())}


def summarize(results: list[CalibResult]) -> dict:
    return {
        "n": len(results),
        "n_pass": sum(r.passed for r in results),
        "stats": {
            k: _stats([getattr(r, k) for r in results])
            for k in ("perfect", "dilated", "whole_brain", "random_blobs")
        },
        "failures": {r.id: r.failures for r in results if not r.passed},
    }


def choose(summaries: dict[str, dict]) -> str:
    return max(
        METHODS,
        key=lambda m: (summaries[m]["n_pass"], summaries[m]["stats"]["dilated"]["median"]),
    )


def table(summary: dict) -> list[str]:
    lines = [
        f"Passing: **{summary['n_pass']} / {summary['n']}**",
        "",
        "| case | target | min | median | max |",
        "|---|---|---:|---:|---:|",
    ]
    tg = {"perfect": "= 100", "dilated": "> 70", "whole_brain": "< 25", "random_blobs": "< 15"}
    for k, s in summary["stats"].items():
        lines.append(f"| {k} | {tg[k]} | {s['min']:g} | {s['median']:g} | {s['max']:g} |")
    lines.append("")
    if summary["failures"]:
        lines.append("Failing puzzles:")
        lines.append("")
        lines += [f"- `{pid}`: {'; '.join(f)}" for pid, f in summary["failures"].items()]
    else:
        lines.append("No failing puzzles.")
    lines.append("")
    return lines


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="ptb-calibrate")
    ap.parse_args(argv)
    paths = sorted(DERIVED_DIR.glob("*.npz"))
    if not paths:
        raise SystemExit(f"no caches in {DERIVED_DIR}; run ptb-build first")
    caches = {p.stem: load_cache(p) for p in paths}
    results: dict[str, list[CalibResult]] = {}
    for m in METHODS:
        results[m] = [check_puzzle(pid, project_views(*c, m)) for pid, c in caches.items()]
    summaries = {m: summarize(results[m]) for m in METHODS}
    chosen = choose(summaries)
    # informational: project_then_threshold without speck removal (the pre-calibration rule)
    raw = [
        check_puzzle(pid, project_views(*c, "project_then_threshold", 1))
        for pid, c in caches.items()
    ]
    raw_summary = summarize(raw)

    out = {
        "targets": TARGETS,
        "n_draws": N_DRAWS,
        "chosen": chosen,
        "configured": config.PROJECTION_METHOD,
        "min_answer_component": config.MIN_ANSWER_COMPONENT,
        "project_then_threshold_no_speck_removal": raw_summary,
        "methods": {
            m: {"summary": summaries[m], "puzzles": [asdict(r) for r in results[m]]}
            for m in METHODS
        },
    }
    (REPORTS_DIR / "calibration.json").write_text(json.dumps(out, indent=1) + "\n")

    md = [
        "# Calibration",
        "",
        "Generated by `uv run ptb-calibrate` from the per-puzzle caches in `data/derived/`.",
        "Each puzzle's answer is re-projected with each method and four synthetic paintings",
        "are scored with `paint_pipeline/scoring.py` (total 0-100):",
        "",
        "1. **perfect**: painting = answer (must be 100)",
        "2. **dilated**: answer dilated by one cell (3x3 square), clipped to brain (> 70)",
        "3. **whole_brain**: every brain cell painted (< 25)",
        "4. **random_blobs**: per view, union of discs of the typical answer blob radius",
        "   (equal-area radius of the area-weighted median 8-connected answer component, >= 1",
        "   cell) centred uniformly in the brain until the answer's cell count is reached;",
        f"   mean total over {N_DRAWS} draws, RNG seeded by sha256(puzzle id) (< 15)",
        "",
        f"Puzzles: {len(caches)}. `project_then_threshold` uses speck removal with "
        f"`MIN_ANSWER_COMPONENT = {config.MIN_ANSWER_COMPONENT}` (`project.py`, "
        "`top_fraction_despeckled`); `threshold_then_project` is the plain OR-projection of "
        "the 3D top-5% mask.",
        "",
    ]
    for m in METHODS:
        md += [f"## `{m}`", "", *table(summaries[m])]
    md += [
        "## `project_then_threshold` without speck removal (informational)",
        "",
        "The original rule (plain top-5% of the MIP), shown to document the effect of the fix.",
        "",
        *table(raw_summary),
    ]
    md += [
        "## Choice",
        "",
        "The choice was first made on the original 40-puzzle schedule, before the calibration",
        "gate existed (`calibration_pre_gate.md`): `threshold_then_project` 0/40 (median",
        "whole-brain 43, random blobs 30.0) and `project_then_threshold` 29/40 without speck",
        "removal, 34/40 with it (all failures on the dilated case, 67-70).",
        "`threshold_then_project` fails structurally, not marginally: OR-ing 5% of the brain's",
        "voxels along each ray covers roughly a quarter of the silhouette (whole-brain Dice",
        "2a/(1+a) = 0.42 means a = 0.27), so painting everything or random blobs scores far too",
        "well. `project_then_threshold` keeps exactly 5% of the silhouette, so whole-brain",
        "painting scores 2(0.05)/1.05 = 10 for every puzzle. Its only weakness is fragmented",
        "maps, where one-cell slop around many small blobs costs a near-perfect painting more",
        "than 30 points; speck removal (`MIN_ANSWER_COMPONENT`, applied to every puzzle) fixes",
        "the worst of it and `ptb-build`'s calibration gate drops the rest.",
        "",
        f"Rule: most passing puzzles, tie -> higher median dilated score. **Chosen: "
        f"`{chosen}`** ({summaries[chosen]['n_pass']}/{len(caches)} pass, median dilated "
        f"{summaries[chosen]['stats']['dilated']['median']:g}).",
        "",
    ]
    if chosen != config.PROJECTION_METHOD:
        md.append(
            f"NOTE: `config.PROJECTION_METHOD` is `{config.PROJECTION_METHOD}`; set it to "
            f"`{chosen}` and re-run `ptb-build`."
        )
    else:
        md.append(f"`config.PROJECTION_METHOD` = `{chosen}` (matches).")
    md.append("")
    (REPORTS_DIR / "calibration.md").write_text("\n".join(md))

    for m in METHODS:
        print(f"== {m}")
        print("\n".join(table(summaries[m])))
    print("== project_then_threshold, no speck removal (informational)")
    print("\n".join(table(raw_summary)))
    print(f"CHOSEN: {chosen} (configured: {config.PROJECTION_METHOD})")


if __name__ == "__main__":
    main()
