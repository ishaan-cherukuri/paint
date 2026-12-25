"""3D (RAS voxel grid) -> 2D view projections with the puzzle orientation convention.

Input volumes are indexed [i, j, k] on a grid whose affine has a positive diagonal, i.e.
i increases toward subject-right, j toward anterior, k toward superior (RAS). This is the
NiMARE MNI152 2 mm grid (affine diag(2, 2, 2), origin (-90, -126, -72)); ``check_ras``
asserts it.

Output images are [row, col] with row 0 at the top (neurological convention):
* sagittal: collapse i; cols posterior->anterior (j up), rows superior->inferior (k down)
* coronal:  collapse j; cols subject-left->right (i up), rows superior->inferior (k down)
* axial:    collapse k; cols subject-left->right (i up), rows anterior->posterior (j down)
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from paint_pipeline.config import ProjectionMethod

VIEWS = ("sagittal", "coronal", "axial")
_AXIS = {"sagittal": 0, "coronal": 1, "axial": 2}


def check_ras(affine: np.ndarray) -> None:
    rot = np.asarray(affine)[:3, :3]
    if not (np.allclose(rot, np.diag(np.diag(rot))) and np.all(np.diag(rot) > 0)):
        raise ValueError(f"expected positive-diagonal (RAS) affine, got\n{affine}")


def orient(plane: np.ndarray, view: str) -> np.ndarray:
    """Turn the 2D array left after collapsing the view axis into display orientation.

    For every view the remaining axes are (a, b) = (horizontal axis, vertical axis) in RAS
    order: sagittal (j, k), coronal (i, k), axial (i, j). Display cols = a ascending,
    rows = b descending (top = superior for sagittal/coronal, anterior for axial).
    """
    if view not in _AXIS:
        raise ValueError(view)
    return plane.T[::-1, :]


def view_index(view: str, shape3d: tuple[int, int, int], row: int, col: int) -> tuple[int, int]:
    """Inverse of ``orient``: display (row, col) -> the two remaining 3D indices (a, b)."""
    axis = _AXIS[view]
    rem = [s for d, s in enumerate(shape3d) if d != axis]
    return col, rem[1] - 1 - row


def silhouette(brain: np.ndarray, view: str) -> np.ndarray:
    return orient(brain.any(axis=_AXIS[view]), view)


def mip(values: np.ndarray, view: str) -> np.ndarray:
    return orient(values.max(axis=_AXIS[view]), view)


def argmax_along(values: np.ndarray, view: str) -> np.ndarray:
    """Index along the view axis of the max value on each ray, in display orientation."""
    return orient(values.argmax(axis=_AXIS[view]), view)


def top_fraction(values: np.ndarray, support: np.ndarray, fraction: float) -> np.ndarray:
    """Binary mask of the top ``fraction`` of ``support`` elements by value, positives only.

    Exactly ``round(fraction * support.sum())`` elements are chosen (fewer if not enough
    positive values); ties are broken by flat index (C order) for determinism.
    """
    support = np.asarray(support, dtype=bool)
    v = np.asarray(values, dtype=np.float64)
    k = round(fraction * int(support.sum()))
    flat_idx = np.flatnonzero(support.ravel() & (v.ravel() > 0))
    out = np.zeros(v.size, dtype=bool)
    if k > 0 and flat_idx.size:
        vals = v.ravel()[flat_idx]
        order = np.argsort(-vals, kind="stable")[:k]
        out[flat_idx[order]] = True
    return out.reshape(v.shape)


def top_fraction_despeckled(
    values: np.ndarray, support: np.ndarray, fraction: float, min_size: int
) -> np.ndarray:
    """``top_fraction`` without specks: 2D answer components (8-connected) smaller than
    ``min_size`` cells are dropped and the mask is refilled from the next-highest cells.

    Formally: cells are ranked as in ``top_fraction`` (value desc, ties by flat index); we take
    the shortest prefix of that ranking whose cells, restricted to 8-connected components of
    >= ``min_size`` cells, number at least ``k = round(fraction * support.sum())``, and keep
    exactly those cells. The result therefore has between k and k + min_size - 1 cells (fewer
    only if the map runs out of positive values) and contains no component < ``min_size``.
    ``min_size <= 1`` is identical to ``top_fraction``.

    Rationale (see reports/calibration.md): isolated 1-4 cell specks of a projected
    meta-analytic map are noise a player cannot be expected to paint, and each one costs a
    near-perfect painting disproportionately (a one-cell speck dilated by one cell is 9 cells).
    The rule is applied uniformly to every puzzle.
    """
    from scipy import ndimage

    if min_size <= 1:
        return top_fraction(values, support, fraction)
    support = np.asarray(support, dtype=bool)
    v = np.asarray(values, dtype=np.float64)
    k = round(fraction * int(support.sum()))
    flat_idx = np.flatnonzero(support.ravel() & (v.ravel() > 0))
    order = flat_idx[np.argsort(-v.ravel()[flat_idx], kind="stable")]
    structure = np.ones((3,) * v.ndim, dtype=bool)

    def kept(m: int) -> np.ndarray:
        msk = np.zeros(v.size, dtype=bool)
        msk[order[:m]] = True
        msk = msk.reshape(v.shape)
        lab, _ = ndimage.label(msk, structure=structure)
        sizes = np.bincount(lab.ravel())
        sizes[0] = 0
        return msk & (sizes[lab] >= min_size)

    lo, hi = min(k, order.size), order.size  # kept(m).sum() is non-decreasing in m
    while lo < hi:
        mid = (lo + hi) // 2
        if int(kept(mid).sum()) >= k:
            hi = mid
        else:
            lo = mid + 1
    return kept(lo)


@dataclass(frozen=True)
class ViewData:
    brain: np.ndarray  # bool [h, w]
    answer: np.ndarray  # bool [h, w]
    zmip: np.ndarray  # float [h, w], positive z MIP (0 outside brain)
    ray_argmax: np.ndarray  # int [h, w], index along collapsed axis of max z


def overlay_u8(zmip: np.ndarray, sil: np.ndarray, peak: float) -> np.ndarray:
    """The term file's ``overlay``: positive MIP z scaled to 0-255 by the map's peak z."""
    return np.where(sil, np.rint(255.0 * np.clip(zmip / peak, 0.0, 1.0)), 0.0).astype(np.uint8)


def project_view(
    z: np.ndarray,
    brain: np.ndarray,
    mask3d: np.ndarray,
    view: str,
    method: ProjectionMethod,
    fraction: float,
    min_component: int = 1,
) -> ViewData:
    """Project one view. ``min_component`` (> 1) removes answer specks and refills, see
    ``top_fraction_despeckled``; it applies to ``project_then_threshold`` only."""
    pos = np.where(brain, np.clip(z, 0, None), 0.0)
    sil = silhouette(brain, view)
    zm = mip(pos, view)
    if method == "threshold_then_project":
        ans = orient(mask3d.any(axis=_AXIS[view]), view)
    elif method == "project_then_threshold":
        ans = top_fraction_despeckled(zm, sil, fraction, min_component)
    else:
        raise ValueError(method)
    return ViewData(sil, ans & sil, zm, argmax_along(pos, view))
