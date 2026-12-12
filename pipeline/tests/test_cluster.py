import numpy as np

from paint_pipeline.cluster import cluster_labels, dice, dice_matrix


def test_dice_basic():
    a = np.array([1, 1, 0, 0], bool)
    b = np.array([1, 0, 1, 0], bool)
    assert dice(a, b) == 0.5
    assert dice(a, a) == 1.0
    assert dice(np.zeros(3, bool), np.zeros(3, bool)) == 1.0


def test_dice_matrix_matches_pairwise():
    rng = np.random.default_rng(0)
    m = rng.random((5, 200)) > 0.7
    d = dice_matrix(m)
    for i in range(5):
        for j in range(5):
            assert abs(d[i, j] - dice(m[i], m[j])) < 1e-9


def test_clustering_toy_maps():
    n = 100
    base1 = np.zeros(n, bool)
    base1[:40] = True
    base2 = np.zeros(n, bool)
    base2[60:] = True
    a1 = base1.copy()
    a2 = base1.copy()
    a2[35:45] = ~a2[35:45]  # Dice with a1 ~0.875
    b1 = base2.copy()
    b2 = base2.copy()
    b2[55:65] = ~b2[55:65]
    lone = np.zeros(n, bool)
    lone[[1, 50, 99]] = True
    masks = np.stack([a1, b1, a2, lone, b2])
    labels = cluster_labels(dice_matrix(masks), 0.5)
    assert labels[0] == labels[2]
    assert labels[1] == labels[4]
    assert len({labels[0], labels[1], labels[3]}) == 3
    assert list(labels) == [1, 2, 1, 3, 2]  # first-appearance numbering


def test_cluster_cut_threshold():
    # two masks with Dice exactly 0.4 must not merge at cut 0.5, but merge at 0.4
    a = np.zeros(10, bool)
    a[:5] = True
    b = np.zeros(10, bool)
    b[3:8] = True
    d = dice_matrix(np.stack([a, b]))
    assert abs(d[0, 1] - 0.4) < 1e-12
    assert len(set(cluster_labels(d, 0.5))) == 2
    assert len(set(cluster_labels(d, 0.39))) == 1
