"""``ptb-brainpoints``: a small point cloud of the brain's outer surface for the landing page.

Samples points from the surface of NiMARE's default ``mni152_2mm`` brain mask (the same mask
SCHEMA.md uses): mask voxels with at least one 6-neighbour outside the mask. Coordinates are
voxel centres in MNI mm, shifted so the cloud's bounding box is centred on 0, with a fixed-seed
sub-voxel jitter (so the lattice does not show as moire when the cloud rotates), rounded to
whole mm.

Output ``web/public/brain-points.bin``: N x 3 signed bytes, row-major ``x, y, z`` in mm
(x = subject's right, y = anterior, z = superior). Offline and deterministic: the same mask
always gives the same bytes.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np

from paint_pipeline.paths import REPO_DIR

OUT_PATH = REPO_DIR / "web" / "public" / "brain-points.bin"
N_POINTS = 4000
SEED = 20261213


def surface_voxels(mask: np.ndarray) -> np.ndarray:
    """(K, 3) integer indices of mask voxels that touch a non-mask 6-neighbour."""
    m = np.pad(mask.astype(bool), 1)
    inner = m[1:-1, 1:-1, 1:-1]
    interior = inner.copy()
    for axis in range(3):
        for shift in (-1, 1):
            interior &= np.roll(m, shift, axis=axis)[1:-1, 1:-1, 1:-1]
    return np.argwhere(inner & ~interior)


def brain_points(mask: np.ndarray, affine: np.ndarray, n: int = N_POINTS, seed: int = SEED):
    """Sampled, centred, jittered surface points in mm as an (n, 3) int8 array."""
    vox = surface_voxels(mask)
    rng = np.random.default_rng(seed)
    if len(vox) > n:
        vox = vox[np.sort(rng.choice(len(vox), size=n, replace=False))]
    mm = vox @ affine[:3, :3].T + affine[:3, 3]
    mm -= (mm.min(axis=0) + mm.max(axis=0)) / 2
    voxel_mm = np.abs(np.diag(affine)[:3])
    mm += rng.uniform(-0.5, 0.5, size=mm.shape) * voxel_mm
    out = np.rint(mm)
    if np.abs(out).max() > 127:
        raise ValueError("brain extends past +-127 mm; int8 output would overflow")
    return out.astype(np.int8)


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", type=Path, default=OUT_PATH)
    ap.add_argument("-n", type=int, default=N_POINTS)
    args = ap.parse_args(argv)

    from nimare.utils import get_template

    img = get_template("mni152_2mm", mask="brain")
    mask = np.asarray(img.dataobj) > 0
    pts = brain_points(mask, img.affine, args.n)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(pts.tobytes())
    print(f"wrote {len(pts)} points ({args.out.stat().st_size} bytes) to {args.out}")


if __name__ == "__main__":
    main()
