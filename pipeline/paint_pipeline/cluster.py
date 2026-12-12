"""Pairwise Dice of 3D masks and average-linkage clustering on 1 - Dice."""

from __future__ import annotations

import numpy as np
from scipy.cluster.hierarchy import fcluster, linkage
from scipy.spatial.distance import squareform


def dice(a: np.ndarray, b: np.ndarray) -> float:
    a = np.asarray(a, bool)
    b = np.asarray(b, bool)
    s = int(a.sum()) + int(b.sum())
    return 1.0 if s == 0 else 2.0 * int((a & b).sum()) / s


def dice_matrix(masks: np.ndarray) -> np.ndarray:
    """masks: bool [n, n_vox] -> Dice [n, n] (exact integer overlap counts)."""
    m = np.asarray(masks, dtype=np.float32)
    inter = (m @ m.T).astype(np.float64)  # integer counts < 2**24: exact in float32
    sizes = np.diag(inter).copy()
    den = sizes[:, None] + sizes[None, :]
    with np.errstate(divide="ignore", invalid="ignore"):
        d = np.where(den > 0, 2.0 * inter / den, 1.0)
    np.fill_diagonal(d, 1.0)
    return d.astype(np.float64)


def cluster_labels(d: np.ndarray, dice_cut: float) -> np.ndarray:
    """Average-linkage on distance 1 - Dice, cut so that merged groups have mean Dice >= cut.

    Returns 1-based labels renumbered by first appearance in input order (deterministic).
    """
    n = d.shape[0]
    if n == 1:
        return np.ones(1, dtype=int)
    dist = np.clip(1.0 - d, 0.0, None)
    dist = (dist + dist.T) / 2
    np.fill_diagonal(dist, 0.0)
    z = linkage(squareform(dist, checks=False), method="average")
    raw = fcluster(z, t=1.0 - dice_cut, criterion="distance")
    remap: dict[int, int] = {}
    return np.array([remap.setdefault(int(r), len(remap) + 1) for r in raw], dtype=int)
