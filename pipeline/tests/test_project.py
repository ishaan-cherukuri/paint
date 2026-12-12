import numpy as np
import pytest

from paint_pipeline.project import (
    VIEWS,
    check_ras,
    mip,
    project_view,
    silhouette,
    top_fraction,
    view_index,
)


def blob(shape, ijk):
    v = np.zeros(shape)
    v[ijk] = 5.0
    return v


def test_sagittal_orientation(ras_shape):
    # voxel far anterior (high j) and superior (high k) -> top-right of sagittal
    _nx, ny, nz = ras_shape
    v = blob(ras_shape, (2, ny - 1, nz - 1))
    img = mip(v, "sagittal")
    assert img.shape == (nz, ny)
    assert img[0, ny - 1] == 5.0


def test_coronal_orientation(ras_shape):
    # subject-right (high i), inferior (low k) -> bottom-right of coronal
    nx, _ny, nz = ras_shape
    img = mip(blob(ras_shape, (nx - 1, 3, 0)), "coronal")
    assert img.shape == (nz, nx)
    assert img[nz - 1, nx - 1] == 5.0


def test_axial_orientation(ras_shape):
    # subject-left (low i), anterior (high j) -> top-left of axial
    nx, ny, _nz = ras_shape
    img = mip(blob(ras_shape, (0, ny - 1, 2)), "axial")
    assert img.shape == (ny, nx)
    assert img[0, 0] == 5.0
    # posterior -> bottom row
    img2 = mip(blob(ras_shape, (0, 0, 2)), "axial")
    assert img2[ny - 1, 0] == 5.0


@pytest.mark.parametrize("view", VIEWS)
def test_view_index_inverts_orientation(ras_shape, view):
    rng = np.random.default_rng(1)
    v = rng.random(ras_shape)
    img = mip(v, view)
    axis = VIEWS.index(view)
    for r in range(img.shape[0]):
        for c in range(img.shape[1]):
            a, b = view_index(view, ras_shape, r, c)
            sl = [a, b]
            sl.insert(axis, slice(None))
            assert img[r, c] == v[tuple(sl)].max()


def test_check_ras():
    check_ras(np.diag([2.0, 2.0, 2.0, 1.0]))
    with pytest.raises(ValueError):
        check_ras(np.diag([-2.0, 2.0, 2.0, 1.0]))


def test_top_fraction_exact_count_and_positive_only():
    vals = np.array([5.0, 4.0, 3.0, 2.0, 1.0, -1.0, -2.0, 0.0, 0.5, 6.0])
    sup = np.ones_like(vals, dtype=bool)
    m = top_fraction(vals, sup, 0.3)
    assert m.sum() == 3
    assert set(np.flatnonzero(m)) == {9, 0, 1}
    # fraction larger than number of positives -> only positives kept
    m2 = top_fraction(vals, sup, 1.0)
    assert set(np.flatnonzero(m2)) == {0, 1, 2, 3, 4, 8, 9}


def test_top_fraction_respects_support_and_ties():
    vals = np.ones(10)
    sup = np.zeros(10, dtype=bool)
    sup[4:] = True  # 6 supported -> k = round(0.5*6) = 3
    m = top_fraction(vals, sup, 0.5)
    assert list(np.flatnonzero(m)) == [4, 5, 6]  # ties -> lowest flat index


def test_project_methods(ras_shape):
    brain = np.ones(ras_shape, dtype=bool)
    brain[0] = False  # left-most slab outside brain
    z = np.zeros(ras_shape)
    z[3, 3, 2] = 9.0
    z[4, 4, 3] = 8.0
    mask3d = top_fraction(z, brain, 2 / brain.sum())
    for method in ("threshold_then_project", "project_then_threshold"):
        v = project_view(z, brain, mask3d, "coronal", method, 0.05)
        assert v.brain.shape == (ras_shape[2], ras_shape[0])
        assert not v.brain[:, 0].any()  # i=0 column outside brain
        assert v.answer[ras_shape[2] - 1 - 2, 3]
        assert not (v.answer & ~v.brain).any()
        assert v.zmip.max() == 9.0
    assert silhouette(brain, "axial").sum() == (ras_shape[0] - 1) * ras_shape[1]
