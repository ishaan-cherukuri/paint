"""Region names from the Harvard-Oxford max-probability atlases (thr25, 2 mm).

Combined labelling per voxel:
1. a specific subcortical structure (thalamus, caudate, putamen, pallidum, hippocampus,
   amygdala, accumbens, brain-stem) from the subcortical atlas, else
2. the cortical atlas label, prefixed "Left"/"Right" by the sign of MNI x (the cortical
   maxprob atlas is not lateralised), else
3. the subcortical atlas' white matter / ventricle label, else
4. UNLABELED: the atlas has no cerebellum, and boundary grey matter below the 25%
   threshold gets no cortical label; such voxels fall here.
"""

from __future__ import annotations

from dataclasses import dataclass

import nibabel as nib
import numpy as np

from paint_pipeline.download import ATLAS_NAMES
from paint_pipeline.maps import Grid
from paint_pipeline.paths import ATLAS_DIR

NONE_LABEL = "none"
# In-brain voxels with no specific label: cerebellum (not in the atlas) and grey matter at
# atlas boundaries below the 25% max-probability threshold. Never named in explainers.
UNLABELED = "Unlabeled area (not in the atlas)"
_GENERIC_SUB = ("Cerebral White Matter", "Cerebral Cortex", "Lateral Ventricle")


@dataclass
class Atlas:
    names: list[str]  # index -> name; names[0] == UNLABELED
    labels: np.ndarray  # int16 volume on the grid, index into names

    def name_at(self, ijk) -> str:
        return self.names[int(self.labels[tuple(int(v) for v in ijk)])]


def _load(name: str, grid: Grid) -> tuple[np.ndarray, list[str]]:
    from nilearn.datasets import fetch_atlas_harvard_oxford
    from nilearn.image import resample_to_img

    a = fetch_atlas_harvard_oxford(name, data_dir=str(ATLAS_DIR), verbose=0)
    img = a.maps if isinstance(a.maps, nib.Nifti1Image) else nib.load(a.maps)
    if img.shape != grid.shape or not np.allclose(img.affine, grid.affine):
        img = resample_to_img(
            img, grid.mask_img, interpolation="nearest", force_resample=True, copy_header=True
        )
    return np.asarray(img.get_fdata()).round().astype(np.int16), list(a.labels)


def load_atlas(grid: Grid) -> Atlas:
    cort, cort_names = _load(ATLAS_NAMES[0], grid)
    sub, sub_names = _load(ATLAS_NAMES[1], grid)
    names = [UNLABELED]
    index: dict[str, int] = {}

    def idx(n: str) -> int:
        if n not in index:
            index[n] = len(names)
            names.append(n)
        return index[n]

    x_mm = grid.affine[0, 0] * np.arange(grid.shape[0]) + grid.affine[0, 3]
    xs = np.broadcast_to(x_mm[:, None, None], grid.shape)
    out = np.zeros(grid.shape, dtype=np.int16)
    # Iterate label ids in sorted order so name indices are deterministic.
    sub_specific = np.zeros(grid.shape, dtype=bool)
    for lab in range(1, len(sub_names)):
        n = sub_names[lab]
        if any(g in n for g in _GENERIC_SUB):
            continue
        sel = sub == lab
        out[sel] = idx(n)
        sub_specific |= sel
    for lab in range(1, len(cort_names)):
        base = cort_names[lab]
        sel = (cort == lab) & ~sub_specific
        for side, cond in (("Left", xs < 0), ("Right", xs > 0), ("", xs == 0)):
            s = sel & cond
            if s.any():
                out[s] = idx(f"{side} {base}".strip())
    rest = out == 0
    for lab in range(1, len(sub_names)):
        n = sub_names[lab]
        if ("White Matter" in n or "Ventricle" in n) and (s := rest & (sub == lab)).any():
            out[s] = idx(n)
    out[~grid.mask] = 0
    return Atlas(names, out)
