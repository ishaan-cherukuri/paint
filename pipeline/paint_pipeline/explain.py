"""Cautious, data-driven explainer text.

The sentence wording below is a human-written template (listed in review_list.md); the
numbers and region names are filled in from the data. Wording follows docs/REVIEW.md (T1-T5)
and docs/SOURCES.md:

- Neurosynth: a study "uses" a term if its abstract tf-idf is >= 0.001 (config.TFIDF_THRESHOLD).
  The smallest non-zero tf-idf in the v7 abstract matrix is 0.0114, so this is in effect "the
  word appears in the abstract" (SOURCES.md addendum). The association test compares those
  studies with all other studies in the database (SOURCES.md 2a, Neurosynth FAQ: activation
  "occurs *more* consistently for studies that mention the current term than for studies that
  don't"). The FAQ calls the old "reverse inference" label "a mistake on our part", so the
  caveat does not use it.
- NeuroQuery: a predictive model trained on 13,459 full-text studies (SOURCES.md table, eLife
  2020); "not a formal statistical test" (SOURCES.md 2c).
"""

from __future__ import annotations

import numpy as np

from paint_pipeline.atlas import UNLABELED, Atlas

NS_TEMPLATE = (
    "Compared with all other studies in the Neurosynth database, the {n:,} published studies "
    "whose abstracts use the term '{term}' reported activation more often in some areas."
)
NQ_TEMPLATE = (
    "NeuroQuery, a model trained on the text and reported brain coordinates of {n:,} "
    "published studies, predicts where studies about '{term}' and related words tend to "
    "report activation."
)
REGIONS_SENTENCE = "The largest named areas in the highlighted map are {regions}."
NO_REGIONS_SENTENCE = (
    "The highlighted map is spread over many small areas, none large enough to name."
)
NS_CAVEAT = (
    "This map shows a statistical association in published studies. It does not mean any "
    "of these areas has just one job: many different processes involve the same areas, and a "
    "word in an abstract is only a rough guide to what a study was about."
)
NQ_CAVEAT = (
    "This is a prediction from a model, not a statistical test. It does not mean any of "
    "these areas has just one job: many different processes involve the same areas."
)

NS_METHOD = (
    "Association test (MKDA chi-square, term-present vs term-absent studies; NiMARE MKDAChi2 "
    "z_desc-association equivalent) on Neurosynth v7 abstracts, tf-idf >= 0.001, 10 mm kernel"
)
NQ_METHOD = "NeuroQuery predictive model (NeuroQueryModel.transform) map for the query text"

ODBL_URI = "https://opendatacommons.org/licenses/odbl/1-0/"
LICENSE = {"data": "ODbL-1.0", "uri": ODBL_URI}
_ATLAS_CREDIT = (
    "Region names from the Harvard-Oxford atlas (Harvard Center for Morphometric Analysis, "
    "distributed with FSL), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)."
)
NS_ATTRIBUTION = (
    "Contains information from Neurosynth (https://github.com/neurosynth/neurosynth-data), "
    f"which is made available here under the Open Database License (ODbL) ({ODBL_URI}). "
    f"{_ATLAS_CREDIT}"
)
NQ_ATTRIBUTION = (
    "Map from the NeuroQuery model (Dockès et al., 2020; https://neuroquery.org), model data "
    "Copyright (c) 2020 Jérôme Dockès, BSD 3-Clause License (https://osf.io/598tj/; full "
    "notice in DATA_LICENSE). Part of the Paint the Brain puzzle database, made available "
    f"under the Open Database License (ODbL) ({ODBL_URI}). {_ATLAS_CREDIT}"
)
INDEX_ATTRIBUTION = (
    "Paint the Brain puzzle database, made available under the Open Database License (ODbL) "
    f"({ODBL_URI}). Contains information from Neurosynth "
    "(https://github.com/neurosynth/neurosynth-data), made available here under the ODbL. "
    "NeuroQuery puzzles use the NeuroQuery model (https://osf.io/598tj/), Copyright (c) 2020 "
    "Jérôme Dockès, BSD 3-Clause License. "
    f"{_ATLAS_CREDIT} Full notices: DATA_LICENSE."
)
NS_CITATION = (
    "Yarkoni T, Poldrack RA, Nichols TE, Van Essen DC, Wager TD (2011). Large-scale automated "
    "synthesis of human functional neuroimaging data. Nature Methods 8:665-670."
)
NQ_CITATION = (
    "Dockès J, Poldrack RA, Primet R, et al. (2020). NeuroQuery, comprehensive meta-analysis "
    "of human brain mapping. eLife 9:e53385."
)

_EXCLUDE = ("White Matter", "Ventricle", UNLABELED)
MIN_REGION_SHARE = 0.03  # a named region must cover >= 3% of the visible answer cells
PEAK_NEAR_MM = 6.0  # peak-region fallback radius


def is_named_region(name: str) -> bool:
    """True for a labelled grey-matter region (not white matter, ventricle or unlabeled)."""
    return bool(name) and name != "none" and not any(e in name for e in _EXCLUDE)


def region_shares(cell_names: list[str]) -> dict[str, float]:
    """Share of all visible answer cells (three views pooled) per atlas label."""
    total = len(cell_names)
    counts: dict[str, int] = {}
    for n in cell_names:
        counts[n] = counts.get(n, 0) + 1
    return {n: c / total for n, c in counts.items()} if total else {}


def top_regions(cell_names: list[str], k: int = 3) -> list[str]:
    """Named regions ranked by share of the visible 2D answer cells (ties by name).

    ``cell_names`` holds one atlas label per answer cell, pooled over the three views. White
    matter, ventricles, unlabeled cells and labels under ``MIN_REGION_SHARE`` are never named.
    """
    shares = region_shares(cell_names)
    ranked = sorted(shares.items(), key=lambda kv: (-kv[1], kv[0]))
    return [n for n, s in ranked if is_named_region(n) and s >= MIN_REGION_SHARE][:k]


def peak_region(atlas: Atlas, ijk, voxel_mm: float = 2.0) -> tuple[str, bool]:
    """(region, near) for the peak voxel.

    The atlas label at the peak if it is a named grey-matter region (near=False); else the
    nearest named region within ``PEAK_NEAR_MM`` (near=True; ties: smallest distance, then
    name); else the unlabeled label (near=False).
    """
    name = atlas.name_at(ijk)
    if is_named_region(name):
        return name, False
    r = int(PEAK_NEAR_MM // voxel_mm)
    best: tuple[float, str] | None = None
    shape = atlas.labels.shape
    for di in range(-r, r + 1):
        for dj in range(-r, r + 1):
            for dk in range(-r, r + 1):
                d = voxel_mm * float(np.sqrt(di * di + dj * dj + dk * dk))
                if d > PEAK_NEAR_MM:
                    continue
                p = (int(ijk[0]) + di, int(ijk[1]) + dj, int(ijk[2]) + dk)
                if not all(0 <= p[a] < shape[a] for a in range(3)):
                    continue
                n = atlas.name_at(p)
                if is_named_region(n) and (best is None or (d, n) < best):
                    best = (d, n)
    if best is not None:
        return best[1], True
    return UNLABELED, False


# Shorter names for explainer prose only (REVIEW.md T6). The data (`regions`, `labels`,
# `peak.region`) keeps the official Harvard-Oxford names.
DISPLAY_NAMES = {
    "Juxtapositional Lobule Cortex (formerly Supplementary Motor Cortex)": (
        "Supplementary Motor Cortex"
    ),
    "Heschl's Gyrus (includes H1 and H2)": "Heschl's Gyrus",
}


def display_name(name: str) -> str:
    for long, short in DISPLAY_NAMES.items():
        name = name.replace(long, short)
    return name


def join_regions(names: list[str]) -> str:
    """'the A, the B and the C'; semicolons when a name itself contains a comma."""
    names = [f"the {display_name(n)}" for n in names]
    if not names:
        return ""
    if len(names) == 1:
        return names[0]
    sep = "; " if any("," in n for n in names) else ", "
    last = "; and " if sep == "; " else " and "
    return sep.join(names[:-1]) + last + names[-1]


def explainer(source: str, term: str, n: int, regions: list[str]) -> dict:
    lead = NS_TEMPLATE if source == "neurosynth" else NQ_TEMPLATE
    where = (
        REGIONS_SENTENCE.format(regions=join_regions(regions)) if regions else NO_REGIONS_SENTENCE
    )
    text = lead.format(n=n, term=term) + " " + where
    caveat = NS_CAVEAT if source == "neurosynth" else NQ_CAVEAT
    # flagged: the wording is a hand-written template and the caveat is fixed prose; every
    # puzzle stays flagged until a human signs off in review_list.md.
    return {"text": text, "caveat": caveat, "flagged": True}
