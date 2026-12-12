"""Candidate filters. Every rejection is logged with its rule, reason and threshold."""

from __future__ import annotations

import csv
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from scipy import ndimage, stats

from paint_pipeline import vocab
from paint_pipeline.config import FRAG_MIN_SHARE, FRAG_TOP_COMPONENTS, MIN_STUDIES, WEAK_ALPHA


@dataclass
class FilterLog:
    rows: list[dict] = field(default_factory=list)

    def add(self, term: str, source: str, rule: str, reason: str, value, threshold) -> None:
        self.rows.append(
            {
                "term": term,
                "source": source,
                "rule": rule,
                "reason": reason,
                "value": value,
                "threshold": threshold,
            }
        )

    def counts(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for r in self.rows:
            out[r["rule"]] = out.get(r["rule"], 0) + 1
        return dict(sorted(out.items()))

    def write(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        keys = ["term", "source", "rule", "reason", "value", "threshold"]
        rows = sorted(self.rows, key=lambda r: (r["source"], r["term"]))
        with path.open("w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=keys, lineterminator="\n")
            w.writeheader()
            w.writerows(rows)


def word_filter(term: str, source: str, log: FilterLog) -> bool:
    """Methods/generic and anatomical-giveaway rules. Returns True if the term survives."""
    if (hit := vocab.anatomy_hit(term)) is not None:
        log.add(term, source, "anatomical", f"contains anatomical word '{hit}'", hit, "list")
        return False
    if (hit := vocab.is_generic(term)) is not None:
        log.add(term, source, "generic", f"methods/generic token '{hit}'", hit, "list")
        return False
    return True


def study_filter(term: str, n_studies: int, log: FilterLog) -> bool:
    if n_studies < MIN_STUDIES:
        log.add(term, "neurosynth", "few_studies", "too few studies", n_studies, MIN_STUDIES)
        return False
    return True


def weak_z_threshold(n_vox: int, alpha: float = WEAK_ALPHA) -> float:
    """Two-sided Bonferroni z for ``alpha`` over ``n_vox`` voxels."""
    return float(stats.norm.isf(alpha / (2 * n_vox)))


def weak_filter(term: str, source: str, peak_z: float, thr: float, log: FilterLog) -> bool:
    if not peak_z >= thr:
        log.add(term, source, "weak", "peak z below threshold", round(peak_z, 3), round(thr, 3))
        return False
    return True


_STRUCT26 = np.ones((3, 3, 3), dtype=bool)


def fragmentation(mask3d: np.ndarray) -> tuple[float, int]:
    """(share of mask voxels in the FRAG_TOP_COMPONENTS largest components, n components)."""
    lab, n = ndimage.label(mask3d, structure=_STRUCT26)
    if n == 0:
        return 0.0, 0
    sizes = np.bincount(lab.ravel())[1:]
    top = np.sort(sizes)[::-1][:FRAG_TOP_COMPONENTS].sum()
    return float(top / sizes.sum()), int(n)


def degenerate_filter(term: str, source: str, mask3d: np.ndarray, log: FilterLog) -> bool:
    if mask3d.sum() == 0:
        log.add(term, source, "degenerate", "no positive voxels", 0, ">0")
        return False
    share, n = fragmentation(mask3d)
    if share < FRAG_MIN_SHARE:
        log.add(
            term,
            source,
            "degenerate",
            f"top-5% mask fragmented ({n} components)",
            round(share, 3),
            f">={FRAG_MIN_SHARE} in {FRAG_TOP_COMPONENTS} largest",
        )
        return False
    return True
