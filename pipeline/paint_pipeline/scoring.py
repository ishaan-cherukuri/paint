"""Reference scoring for Paint the Brain (mirrored exactly by web/src/lib/scoring.ts).

Daily Dive scoring v2 (``view_score``; any change here must be made identically in TypeScript
and the parity fixtures regenerated with ``ptb-fixtures``). One view at a time:

* Paint levels 0..3 per cell (each stroke adds 1), paint weight p = 0, 0.6, 0.8, 1.0. Paint
  outside the brain silhouette is ignored.
* Truth weight t of an answer cell from its ``overlay`` value: sort the answer cells' overlay
  values ascending into v (n cells), q1 = v[n // 3], q2 = v[2n // 3]; t = 1.0 if overlay >= q2,
  0.8 if >= q1, else 0.6. Non-answer cells t = 0.
* Halo = answer dilated twice by a 3x3 square (8-connected, 2 cells), minus the answer, inside
  the brain. Paint weight there is multiplied by 0.25.
* ``D = 2 sum(p t) / (sum p + sum t)``, 1.0 if the denominator is 0.
* ``points = floor(100 * clamp((D - 0.10) / 0.60, 0, 1) + 0.5)``.
* Weights are summed as integers in units of 1/40 (p in {0, 24, 32, 40}, halo {0, 6, 8, 10})
  with one final division, so Python and TS agree bit for bit.

Legacy three-view Dice rules (``dice``, ``score``; still used by ``ptb-calibrate``'s
projection choice and the unpublished single-term schedule):

* ``dice(P, T) = 2|P & T| / (|P| + |T|)``; if ``|P| + |T| == 0`` (nothing painted and nothing
  to find) the view scores 1.0, i.e. a perfect match of two empty sets.
* Before scoring, the painting is clipped to the brain silhouette: painting outside the brain
  is ignored (neither rewarded nor penalised). The answer is always a subset of the brain.
* ``total = floor(100 * mean(view dices) + 0.5)`` (round half up), with the mean computed as
  ``(d_sagittal + d_coronal + d_axial) / 3`` in that order so floating point matches TS.
* Largest missed region: per view, 4-connected components of ``T & ~P``; the largest
  component over all views wins; ties -> view order (sagittal, coronal, axial), then the
  smallest first (lowest flat, row-major) cell index. Its region is the most frequent nonzero
  label in the component (ties -> smallest label index); ``None`` if it has no nonzero label.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence

import numpy as np
from scipy import ndimage

VIEWS = ("sagittal", "coronal", "axial")

W40 = np.array([0, 24, 32, 40], dtype=np.int64)  # weights 0, 0.6, 0.8, 1.0 in 1/40 units
HALO_W40 = W40 // 4  # x 0.25
SQ3 = np.ones((3, 3), dtype=bool)


def truth_levels(answer: np.ndarray, overlay: np.ndarray) -> np.ndarray:
    """Answer cells -> 1/2/3 by overlay tercile (integer rule), 0 elsewhere."""
    a = np.asarray(answer, dtype=bool)
    o = np.asarray(overlay)
    out = np.zeros(a.shape, dtype=np.uint8)
    v = np.sort(o[a])
    n = v.size
    if n:
        q1, q2 = v[n // 3], v[2 * n // 3]
        out[a] = np.where(o[a] >= q2, 3, np.where(o[a] >= q1, 2, 1))
    return out


def halo(answer: np.ndarray, brain: np.ndarray) -> np.ndarray:
    a = np.asarray(answer, dtype=bool)
    return ndimage.binary_dilation(a, SQ3, iterations=2) & ~a & np.asarray(brain, dtype=bool)


def weighted_dice(levels, answer, overlay, brain) -> float:
    lv = np.where(np.asarray(brain, dtype=bool), np.clip(np.asarray(levels), 0, 3), 0)
    p = np.where(halo(answer, brain), HALO_W40[lv], W40[lv])
    t = W40[truth_levels(answer, overlay)]
    den = 40 * (int(p.sum()) + int(t.sum()))
    return 1.0 if den == 0 else 2 * int((p * t).sum()) / den


def points(d: float) -> int:
    return int(np.floor(100 * min(1.0, max(0.0, (d - 0.10) / 0.60)) + 0.5))


def view_score(levels, answer, overlay, brain) -> dict:
    d = weighted_dice(levels, answer, overlay, brain)
    return {"d": d, "points": points(d)}


def dice(painted: np.ndarray, answer: np.ndarray) -> float:
    p = np.asarray(painted, dtype=bool)
    t = np.asarray(answer, dtype=bool)
    n_p = int(p.sum())
    n_t = int(t.sum())
    if n_p + n_t == 0:
        return 1.0
    return 2 * int((p & t).sum()) / (n_p + n_t)


def total_from_dices(dices: Sequence[float]) -> int:
    mean = (dices[0] + dices[1] + dices[2]) / 3
    return int(np.floor(100 * mean + 0.5))


def score(
    painted: Mapping[str, np.ndarray],
    answer: Mapping[str, np.ndarray],
    brain: Mapping[str, np.ndarray],
) -> dict:
    views = {}
    for v in VIEWS:
        p = np.asarray(painted[v], dtype=bool) & np.asarray(brain[v], dtype=bool)
        views[v] = dice(p, answer[v])
    return {"views": views, "total": total_from_dices([views[v] for v in VIEWS])}


def components4(mask: np.ndarray) -> list[np.ndarray]:
    """4-connected components of a 2D bool mask, each as sorted flat indices.

    Components are returned in order of their first (lowest) flat index.
    """
    m = np.asarray(mask, dtype=bool)
    h, w = m.shape
    flat = m.ravel()
    seen = np.zeros(flat.size, dtype=bool)
    out = []
    for start in np.flatnonzero(flat).tolist():
        if seen[start]:
            continue
        seen[start] = True
        stack = [start]
        comp = []
        while stack:
            i = stack.pop()
            comp.append(i)
            r, c = divmod(i, w)
            for nb, ok in ((i - w, r > 0), (i + w, r < h - 1), (i - 1, c > 0), (i + 1, c < w - 1)):
                if ok and flat[nb] and not seen[nb]:
                    seen[nb] = True
                    stack.append(nb)
        out.append(np.array(sorted(comp), dtype=np.int64))
    return out


def largest_missed_region(
    painted: Mapping[str, np.ndarray],
    answer: Mapping[str, np.ndarray],
    labels: Mapping[str, np.ndarray],
    region_names: Sequence[str],
) -> dict | None:
    best = None  # (size, view, first index, component)
    for v in VIEWS:
        missed = np.asarray(answer[v], dtype=bool) & ~np.asarray(painted[v], dtype=bool)
        for comp in components4(missed):
            # strict ">" keeps the earlier view / earlier first index on ties
            if best is None or comp.size > best[0]:
                best = (comp.size, v, int(comp[0]), comp)
    if best is None:
        return None
    size, view, _, comp = best
    labs = np.asarray(labels[view]).ravel()[comp].astype(np.int64)
    labs = labs[labs > 0]
    region = None
    if labs.size:
        counts = np.bincount(labs)
        region = region_names[int(np.argmax(counts))]  # argmax -> smallest index on ties
    return {"view": view, "region": region, "cells": int(size)}
