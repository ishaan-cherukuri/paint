"""Brain maps: Neurosynth association-test z maps (vectorized MKDA chi-square) and
NeuroQuery predicted maps, all on NiMARE's MNI152 2 mm grid inside its brain mask.

The association z map reproduces NiMARE's ``MKDAChi2`` ``z_desc-association`` output
(nimare 0.22.1, nimare/meta/cbma/mkda.py): for each voxel, a 2x2 chi-square of independence
between "term present in study" and "study has a focus within r mm" (MKDA binary sphere
kernel), computed by ``nimare.stats.two_way_counts``; z = sqrt(chi2) * sign(p(A|F) - p(A|~F)).
Validated against NiMARE itself by ``ptb-validate``.
"""

from __future__ import annotations

import gzip
import pickle
from dataclasses import dataclass
from pathlib import Path

import nibabel as nib
import numpy as np
import pandas as pd
import scipy.sparse as sp

from paint_pipeline.config import MKDA_RADIUS_MM, TFIDF_THRESHOLD
from paint_pipeline.paths import CACHE_DIR, NEUROQUERY_DIR, NEUROSYNTH_DIR

NS_PREFIX = "terms_abstract_tfidf__"
NS_FILES = {
    "coordinates": "data-neurosynth_version-7_coordinates.tsv.gz",
    "metadata": "data-neurosynth_version-7_metadata.tsv.gz",
    "features": "data-neurosynth_version-7_vocab-terms_source-abstract_type-tfidf_features.npz",
    "vocabulary": "data-neurosynth_version-7_vocab-terms_vocabulary.txt",
}


def ns_path(key: str) -> Path:
    return NEUROSYNTH_DIR / "neurosynth" / NS_FILES[key]


def load_neurosynth_dataset(use_cache: bool = True):
    """Neurosynth v7 as a NiMARE Dataset on the MNI152 2 mm template (cached pickle)."""
    from nimare.dataset import Dataset
    from nimare.io import convert_neurosynth_to_dataset

    cache = CACHE_DIR / "neurosynth_v7_dataset.pkl.gz"
    if use_cache and cache.exists():
        return Dataset.load(str(cache))
    ds = convert_neurosynth_to_dataset(
        coordinates_file=str(ns_path("coordinates")),
        metadata_file=str(ns_path("metadata")),
        annotations_files={
            "features": str(ns_path("features")),
            "vocabulary": str(ns_path("vocabulary")),
        },
        target="mni152_2mm",
    )
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    ds.save(str(cache))
    return ds


@dataclass
class Grid:
    mask_img: nib.Nifti1Image
    mask: np.ndarray  # bool [91,109,91]
    affine: np.ndarray

    @property
    def shape(self) -> tuple[int, int, int]:
        return tuple(int(s) for s in self.mask.shape)  # type: ignore[return-value]

    @property
    def n_vox(self) -> int:
        return int(self.mask.sum())

    def unmask(self, vec: np.ndarray, fill: float = 0.0) -> np.ndarray:
        out = np.full(self.shape, fill, dtype=np.asarray(vec).dtype)
        out[self.mask] = vec
        return out

    def vox_to_mm(self, ijk) -> list[float]:
        return [float(v) for v in nib.affines.apply_affine(self.affine, ijk)]


def grid_from_dataset(ds) -> Grid:
    img = ds.masker.mask_img
    return Grid(img, np.asarray(img.get_fdata()) > 0, np.asarray(img.affine))


@dataclass
class NeurosynthMatrices:
    ids: np.ndarray  # study ids (rows of both matrices), sorted
    terms: list[str]  # vocabulary terms
    term_study: sp.csr_matrix  # [n_terms, n_studies] int32 0/1 (tf-idf >= threshold)
    ma: sp.csr_matrix  # [n_studies, n_vox] int32 0/1 MKDA modeled activation
    total_active: np.ndarray  # [n_vox] number of studies active per voxel

    @property
    def n_studies(self) -> int:
        return len(self.ids)

    def studies_per_term(self) -> np.ndarray:
        return np.asarray(self.term_study.sum(axis=1)).ravel()


def build_matrices(ds, use_cache: bool = True) -> NeurosynthMatrices:
    from nimare.meta.kernel import MKDAKernel

    cache = CACHE_DIR / f"ns_matrices_r{MKDA_RADIUS_MM}_t{TFIDF_THRESHOLD}.pkl.gz"
    if use_cache and cache.exists():
        with gzip.open(cache, "rb") as fh:
            return pickle.load(fh)

    coords = ds.coordinates
    ids = np.unique(coords["id"].to_numpy())
    # KDAKernel._transform returns rows in np.unique(coordinates["id"]) order (nimare 0.22.1).
    ma = MKDAKernel(r=MKDA_RADIUS_MM, value=1).transform(ds, return_type="sparse")
    if ma.shape[0] != len(ids):
        raise RuntimeError(f"MA rows {ma.shape[0]} != unique ids {len(ids)}")
    ma = sp.csr_matrix(ma, dtype=np.int32)
    ma.data[:] = 1
    ma.eliminate_zeros()

    ann = ds.annotations.set_index("id").reindex(ids)
    cols = sorted(c for c in ann.columns if c.startswith(NS_PREFIX))
    vals = ann[cols].to_numpy(dtype=np.float64)
    vals = np.nan_to_num(vals, nan=0.0)
    term_study = sp.csr_matrix((vals >= TFIDF_THRESHOLD).T.astype(np.int32))
    terms = [c[len(NS_PREFIX) :] for c in cols]
    total = np.asarray(ma.sum(axis=0)).ravel().astype(np.int64)
    out = NeurosynthMatrices(ids, terms, term_study, ma, total)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    with gzip.open(cache, "wb", compresslevel=1) as fh:
        pickle.dump(out, fh, protocol=pickle.HIGHEST_PROTOCOL)
    return out


def chi2_z(
    sel_active: np.ndarray, unsel_active: np.ndarray, n_sel: int, n_unsel: int
) -> np.ndarray:
    """Signed association z, same formula as nimare.stats.two_way_counts + MKDAChi2 sign.

    Arrays may be [..., n_vox]. Voxels with a zero denominator get chi2 = 2.0 exactly as
    NiMARE does; their sign is 0 there (p(A|F) == p(A|~F)), so z = 0.
    """
    a = np.asarray(sel_active, dtype=np.float64)
    b = np.asarray(unsel_active, dtype=np.float64)
    total = n_sel + n_unsel
    row0 = a + b
    row1 = total - row0
    with np.errstate(divide="ignore", invalid="ignore"):
        num = total * (a * n_unsel - b * n_sel) ** 2
        den = row0 * row1 * n_sel * n_unsel
        chi = num / den
    chi[den == 0] = 2.0
    sign = np.sign(a / n_sel - b / n_unsel)
    return np.sqrt(chi) * sign


def association_z(mats: NeurosynthMatrices, term_idx: list[int], chunk: int = 128):
    """Yield (term_idx, z[n_vox] float32) for each requested term, in input order."""
    n = mats.n_studies
    ma = mats.ma
    for start in range(0, len(term_idx), chunk):
        idx = term_idx[start : start + chunk]
        sub = mats.term_study[idx]
        n_sel = np.asarray(sub.sum(axis=1)).ravel()
        counts = (sub @ ma).toarray()  # exact integer counts [chunk, n_vox]
        for row, t in enumerate(idx):
            sel = counts[row]
            z = chi2_z(sel, mats.total_active - sel, int(n_sel[row]), int(n - n_sel[row]))
            yield t, z.astype(np.float32)


def neurosynth_vocabulary() -> list[str]:
    return [ln.strip() for ln in ns_path("vocabulary").read_text().splitlines() if ln.strip()]


def neuroquery_vocabulary() -> pd.DataFrame:
    return pd.read_csv(
        NEUROQUERY_DIR / "neuroquery_model" / "vocabulary.csv",
        header=None,
        names=["term", "doc_freq"],
        keep_default_na=False,
    )


class NeuroQueryMaps:
    """NeuroQuery predicted maps, resampled from its 4 mm grid to the 2 mm grid."""

    def __init__(self, grid: Grid):
        from neuroquery import NeuroQueryModel

        self.grid = grid
        self.model = NeuroQueryModel.from_data_dir(str(NEUROQUERY_DIR / "neuroquery_model"))

    def zmap(self, term: str) -> np.ndarray:
        from nilearn.image import resample_to_img

        img = self.model.transform([term])["brain_map"][0]
        res = resample_to_img(
            img,
            self.grid.mask_img,
            interpolation="continuous",
            force_resample=True,
            copy_header=True,
        )
        vol = np.asarray(res.get_fdata(), dtype=np.float64)
        return np.nan_to_num(vol[self.grid.mask]).astype(np.float32)

    def tfidf_nnz(self, term: str) -> int:
        """Number of vocabulary features the query maps onto (0 = unknown text)."""
        return int(self.model.transform([term])["raw_tfidf"].nnz)
