"""Reference scoring for Paint the Brain (numpy only; mirrored exactly by web/src/lib/scoring.ts).

Rules (any change here must be made identically in TypeScript and the parity fixtures
regenerated with ``ptb-fixtures``):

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

VIEWS = ("sagittal", "coronal", "axial")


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
