"""Validate the vectorized association z maps against NiMARE's MKDAChi2 (``ptb-validate``).

Writes reports/validation.json and prints Pearson r within the brain mask per term.
"""

from __future__ import annotations

import json
import sys

import numpy as np

from paint_pipeline.config import MKDA_RADIUS_MM, TFIDF_THRESHOLD
from paint_pipeline.maps import (
    NS_PREFIX,
    association_z,
    build_matrices,
    grid_from_dataset,
    load_neurosynth_dataset,
)
from paint_pipeline.paths import REPORTS_DIR

DEFAULT_TERMS = ("fear", "pain", "reward", "language")


def nimare_association_z(ds, term: str) -> np.ndarray:
    from nimare.meta.cbma.mkda import MKDAChi2
    from nimare.meta.kernel import MKDAKernel

    ids_in = ds.get_studies_by_label(NS_PREFIX + term, label_threshold=TFIDF_THRESHOLD)
    ids_out = sorted(set(ds.ids) - set(ids_in))
    est = MKDAChi2(kernel_transformer=MKDAKernel(r=MKDA_RADIUS_MM, value=1))
    res = est.fit(ds.slice(ids_in), ds.slice(ids_out))
    return np.asarray(res.get_map("z_desc-association", return_type="array")).ravel()


def main(argv: list[str] | None = None) -> None:
    terms = list(argv if argv is not None else sys.argv[1:]) or list(DEFAULT_TERMS)
    ds = load_neurosynth_dataset()
    grid = grid_from_dataset(ds)
    mats = build_matrices(ds)
    out = []
    ours = dict(association_z(mats, [mats.terms.index(t) for t in terms]))
    for t in terms:
        ref = nimare_association_z(ds, t)
        mine = ours[mats.terms.index(t)].astype(np.float64)
        r = float(np.corrcoef(ref, mine)[0, 1])
        maxdiff = float(np.max(np.abs(ref - mine)))
        rec = {
            "term": t,
            "pearson_r_in_mask": r,
            "max_abs_diff": maxdiff,
            "n_vox": grid.n_vox,
            "nimare_peak_z": float(ref.max()),
            "ours_peak_z": float(mine.max()),
        }
        print(json.dumps(rec), flush=True)
        out.append(rec)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (REPORTS_DIR / "validation.json").write_text(json.dumps(out, indent=2) + "\n")
    worst = min(r["pearson_r_in_mask"] for r in out)
    print(f"min r = {worst:.6f} ({'PASS' if worst > 0.98 else 'FAIL'} r > 0.98)")


if __name__ == "__main__":
    main()
