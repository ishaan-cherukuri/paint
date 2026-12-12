"""Cautious, data-driven explainer text.

The sentence wording below is a human-written template (listed in review_list.md); the
numbers and region names are filled in from the data.
"""

from __future__ import annotations

import numpy as np

from paint_pipeline.atlas import UNLABELED, Atlas

NS_TEMPLATE = (
    "Across {n:,} published studies whose abstracts frequently use the term '{term}', "
    "reported activation was most strongly associated with {regions}."
)
NS_CAVEAT = (
    "This map shows statistical association from published studies (reverse inference), "
    "not proof that these regions 'do' {term}; many processes recruit the same areas."
)
NQ_TEMPLATE = (
    "The NeuroQuery model, trained on the text and reported coordinates of {n:,} published "
    "neuroimaging studies, predicts that studies mentioning '{term}' tend to report "
    "activation in {regions}."
)
NQ_CAVEAT = (
    "This is a predicted map of where activation is reported for this text, not a "
    "statistical test, and it cannot show that these regions 'do' {term}; many processes "
    "recruit the same areas."
)

NS_METHOD = (
    "Association test (MKDA chi-square, term-present vs term-absent studies; NiMARE MKDAChi2 "
    "z_desc-association equivalent) on Neurosynth v7 abstracts, tf-idf >= 0.001, 10 mm kernel"
)
NQ_METHOD = "NeuroQuery predictive model (NeuroQueryModel.transform) map for the query text"
NS_ATTRIBUTION = (
    "Contains information from Neurosynth (v7), made available under the ODbL 1.0. "
    "Map computed with NiMARE-equivalent MKDA chi-square; region names from the "
    "Harvard-Oxford atlas."
)
NQ_ATTRIBUTION = (
    "NeuroQuery model (Dockès et al., 2020), BSD-3-Clause. Region names from the "
    "Harvard-Oxford atlas."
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


def top_regions(z: np.ndarray, mask3d: np.ndarray, atlas: Atlas, k: int = 3) -> list[str]:
    """Atlas regions ranked by cluster mass (sum of z) inside the 3D top-fraction mask."""
    labs = atlas.labels[mask3d]
    mass = np.bincount(labs.astype(np.int64), weights=z[mask3d], minlength=len(atlas.names))
    order = sorted(range(len(mass)), key=lambda i: (-mass[i], i))
    out = [atlas.names[i] for i in order if mass[i] > 0]
    keep = [n for n in out if not any(e in n for e in _EXCLUDE)]
    return (keep or out)[:k]


def join_regions(names: list[str]) -> str:
    """'the A, the B and the C'; semicolons when a name itself contains a comma."""
    names = [f"the {n}" for n in names]
    if not names:
        return "no single labelled region"
    if len(names) == 1:
        return names[0]
    sep = "; " if any("," in n for n in names) else ", "
    last = "; and " if sep == "; " else " and "
    return sep.join(names[:-1]) + last + names[-1]


def explainer(source: str, term: str, n: int, regions: list[str]) -> dict:
    if source == "neurosynth":
        text = NS_TEMPLATE.format(n=n, term=term, regions=join_regions(regions))
        caveat = NS_CAVEAT.format(term=term)
    else:
        text = NQ_TEMPLATE.format(n=n, term=term, regions=join_regions(regions))
        caveat = NQ_CAVEAT.format(term=term)
    # flagged: the wording is a hand-written template and the caveat is fixed prose; every
    # puzzle stays flagged until a human signs off in review_list.md.
    return {"text": text, "caveat": caveat, "flagged": True}
