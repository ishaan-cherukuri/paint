"""``ptb-glass``: convert nilearn's glass-brain schematics to SVG path data on our cell grid.

nilearn (BSD-3) ships vector brain outlines in ``nilearn/plotting/glass_brain_files``. Its
``plotting/glass_brain.py::_get_json_and_transform`` maps the JSON drawing coordinates to MNI
mm with a hand-tuned affine per view (``Affine2D.from_values(a, b, c, d, e, f)``, i.e.
``x_mm = a*px + c*py + e``, ``y_mm = b*px + d*py + f``; matplotlib y points up):

- sagittal ("x"): ``brain_schematics_side.json``,  horizontal = MNI y, vertical = MNI z
- coronal  ("y"): ``brain_schematics_back.json``,  horizontal = MNI x, vertical = MNI z
- axial    ("z"): ``brain_schematics_top.json``,   horizontal = MNI x, vertical = MNI y

nilearn's displays put subject-left on the left (MNI x increasing to the right) and the nose
on the right (sagittal) / at the top (axial), which is exactly our orientation (SCHEMA.md).

mm -> cell-grid units: the grid affine is diag(2,2,2), origin (-90,-126,-72); cell (c, r) has
its centre at SVG point (c + 0.5, r + 0.5) in a ``viewBox="0 0 w h"``, so e.g. sagittal
``u = (y + 126) / 2 + 0.5`` and ``v = 90 - (z + 72) / 2 + 0.5`` (rows count down from the top).

Writes ``web/src/generated/glass.ts`` (path strings per view: ``outline`` = the black outer
contours, ``detail`` = the grey internal structures). With ``--check`` it also reports how
closely the outline hugs the brain silhouette of a puzzle (distance in cells).
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from paint_pipeline.paths import PUZZLES_DIR, REPO_DIR

OUT_PATH = REPO_DIR / "web" / "src" / "generated" / "glass.ts"

# view -> (nilearn json name, nilearn affine params, horizontal mm axis, vertical mm axis)
NILEARN_VIEWS: dict[str, tuple[str, list[float]]] = {
    "sagittal": ("side", [0.38, 0, 0, 0.38, -108, -70]),
    "coronal": ("back", [0.39, 0, 0, 0.39, -73, -73]),
    "axial": ("top", [0.36, 0, 0, 0.37, -71, -107]),
}
GRID_ORIGIN = {"x": -90.0, "y": -126.0, "z": -72.0}
GRID_SHAPE = {"x": 91, "y": 109, "z": 91}
VIEW_AXES = {"sagittal": ("y", "z"), "coronal": ("x", "z"), "axial": ("x", "y")}


def schematics_dir() -> Path:
    import nilearn.plotting

    return Path(nilearn.plotting.__file__).resolve().parent / "glass_brain_files"


def view_dims(view: str) -> tuple[int, int]:
    h_ax, v_ax = VIEW_AXES[view]
    return GRID_SHAPE[h_ax], GRID_SHAPE[v_ax]


def to_cells(view: str, pts: np.ndarray) -> np.ndarray:
    """nilearn drawing coords (N, 2) -> SVG cell-grid coords (N, 2)."""
    _, (a, b, c, d, e, f) = NILEARN_VIEWS[view]
    mm_h = a * pts[:, 0] + c * pts[:, 1] + e
    mm_v = b * pts[:, 0] + d * pts[:, 1] + f
    h_ax, v_ax = VIEW_AXES[view]
    _, h = view_dims(view)
    u = (mm_h - GRID_ORIGIN[h_ax]) / 2 + 0.5
    v = (h - 1) - (mm_v - GRID_ORIGIN[v_ax]) / 2 + 0.5
    return np.stack([u, v], axis=1)


def _fmt(x: float) -> str:
    s = f"{x:.1f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def convert_view(view: str) -> dict[str, object]:
    name, _ = NILEARN_VIEWS[view]
    content = json.loads((schematics_dir() / f"brain_schematics_{name}.json").read_text())
    groups: dict[str, list[str]] = {"outline": [], "detail": []}
    samples: list[np.ndarray] = []
    for path in content["paths"]:
        group = "outline" if path["edgecolor"] == "#000000" else "detail"
        for item in path["items"]:
            pts = to_cells(view, np.asarray(item["pts"], dtype=float))
            p = [f"{_fmt(x)} {_fmt(y)}" for x, y in pts]
            if item["type"] == "segment" or len(pts) == 2:
                d = f"M{p[0]}L{p[1]}"
            elif len(pts) == 4:
                d = f"M{p[0]}C{p[1]} {p[2]} {p[3]}"
            elif len(pts) == 3:
                d = f"M{p[0]}Q{p[1]} {p[2]}"
            else:
                raise ValueError(f"unexpected bezier with {len(pts)} points")
            groups[group].append(d)
            if group == "outline":
                samples.append(_sample(pts))
    w, h = view_dims(view)
    return {
        "w": w,
        "h": h,
        "outline": "".join(groups["outline"]),
        "detail": "".join(groups["detail"]),
        "_samples": np.concatenate(samples) if samples else np.zeros((0, 2)),
    }


def _sample(pts: np.ndarray, n: int = 24) -> np.ndarray:
    """Points along a segment / bezier, for the alignment check."""
    t = np.linspace(0, 1, n)[:, None]
    if len(pts) == 2:
        return pts[0] * (1 - t) + pts[1] * t
    if len(pts) == 3:
        return (1 - t) ** 2 * pts[0] + 2 * (1 - t) * t * pts[1] + t**2 * pts[2]
    return (
        (1 - t) ** 3 * pts[0]
        + 3 * (1 - t) ** 2 * t * pts[1]
        + 3 * (1 - t) * t**2 * pts[2]
        + t**3 * pts[3]
    )


def check_alignment(view: str, samples: np.ndarray, puzzle: dict) -> dict[str, float]:
    """Distances (cells) between the silhouette boundary and the outline samples."""
    from scipy import ndimage

    from paint_pipeline.encode import decode_bitset

    g = puzzle["views"][view]
    brain = decode_bitset(g["brain"], g["w"] * g["h"]).reshape(g["h"], g["w"]).astype(bool)
    edge = brain & ~ndimage.binary_erosion(brain)
    rows, cols = np.nonzero(edge)
    edge_pts = np.stack([cols + 0.5, rows + 0.5], axis=1)
    # silhouette boundary -> nearest outline point (does the outline cover the silhouette?)
    d1 = np.sqrt(((edge_pts[:, None, :] - samples[None, :, :]) ** 2).sum(-1)).min(1)
    # outline point -> nearest boundary cell, only for outer-contour points (outline also has
    # inner contours such as the ventricles/cerebellum line, which are not on the boundary)
    d2 = np.sqrt(((samples[:, None, :] - edge_pts[None, :, :]) ** 2).sum(-1)).min(1)
    return {
        "boundary_to_outline_median": float(np.median(d1)),
        "boundary_to_outline_p90": float(np.percentile(d1, 90)),
        "outline_to_boundary_median": float(np.median(d2)),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", type=Path, default=OUT_PATH)
    ap.add_argument("--check", metavar="DATE", help="report alignment against a puzzle date")
    args = ap.parse_args()

    views = {v: convert_view(v) for v in NILEARN_VIEWS}
    payload = {
        v: {k: val for k, val in d.items() if not k.startswith("_")} for v, d in views.items()
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(payload, separators=(",", ":"))
    args.out.write_text(
        "// Generated by `cd pipeline && uv run ptb-glass` from nilearn's glass-brain schematics\n"
        "// (nilearn/plotting/glass_brain_files, BSD-3-Clause). Do not edit by hand.\n"
        "// Path coordinates are in cell units (0.1 cell precision): viewBox `0 0 w h`,\n"
        "// cell (c, r) spans [c, c+1] x [r, r+1].\n"
        "// `outline` = outer contours, `detail` = internal structures.\n"
        "export interface GlassView { w: number; h: number; outline: string; detail: string }\n"
        "export const GLASS: Record<'sagittal' | 'coronal' | 'axial', GlassView> = "
        f"{body}\n"
    )
    print(f"wrote {args.out} ({args.out.stat().st_size} bytes)")

    if args.check:
        puzzle = json.loads((PUZZLES_DIR / f"{args.check}.json").read_text())
        for v, d in views.items():
            stats = check_alignment(v, d["_samples"], puzzle)  # type: ignore[arg-type]
            print(v, " ".join(f"{k}={val:.2f}" for k, val in stats.items()))


if __name__ == "__main__":
    main()
