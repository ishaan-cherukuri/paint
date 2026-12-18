import numpy as np

from paint_pipeline.brainpoints import brain_points, surface_voxels


def toy_mask() -> np.ndarray:
    m = np.zeros((7, 7, 7), bool)
    m[1:6, 1:6, 1:6] = True  # a 5x5x5 cube: 125 voxels, 27 interior
    return m


def test_surface_is_mask_minus_interior():
    vox = surface_voxels(toy_mask())
    assert len(vox) == 125 - 27
    assert not any((v == 3).all() for v in vox)  # the centre voxel is interior


def test_points_are_centred_int8_and_deterministic():
    aff = np.diag([2.0, 2.0, 2.0, 1.0])
    aff[:3, 3] = [-10, -20, -30]
    a = brain_points(toy_mask(), aff, n=50, seed=1)
    b = brain_points(toy_mask(), aff, n=50, seed=1)
    assert a.dtype == np.int8 and a.shape == (50, 3)
    assert np.array_equal(a, b)
    assert np.abs(a).max() <= 5  # cube spans 8 mm, centred, jitter <= 1 mm
