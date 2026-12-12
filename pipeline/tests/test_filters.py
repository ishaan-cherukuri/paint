import numpy as np
import pytest

from paint_pipeline import vocab
from paint_pipeline.filters import (
    FilterLog,
    degenerate_filter,
    fragmentation,
    study_filter,
    weak_filter,
    weak_z_threshold,
    word_filter,
)


@pytest.mark.parametrize(
    "term", ["participants", "fmri", "results", "controls", "task", "scan", "3t", "100"]
)
def test_generic_words_rejected(term):
    log = FilterLog()
    assert not word_filter(term, "neurosynth", log)
    assert log.rows[0]["rule"] == "generic"


@pytest.mark.parametrize(
    "term",
    ["amygdala", "insula", "hippocampal", "visual cortex", "superior temporal", "dlpfc", "acc"],
)
def test_anatomical_words_rejected(term):
    log = FilterLog()
    assert not word_filter(term, "neurosynth", log)
    assert log.rows[0]["rule"] == "anatomical"


@pytest.mark.parametrize("term", ["fear", "reward", "music", "working memory", "faces"])
def test_good_words_kept(term):
    log = FilterLog()
    assert word_filter(term, "neurosynth", log)
    assert log.rows == []


def test_familiar_terms_never_word_filtered():
    for term in list(vocab.FAMILIAR_TERMS) + list(vocab.NEUROQUERY_CANDIDATES):
        assert vocab.anatomy_hit(term) is None, term
        assert vocab.is_generic(term) is None, term


def test_study_and_weak_filters():
    log = FilterLog()
    assert not study_filter("x", 59, log)
    assert study_filter("y", 60, log)
    thr = weak_z_threshold(228483)
    assert 5.0 < thr < 5.5
    assert not weak_filter("x", "neurosynth", thr - 0.01, thr, log)
    assert weak_filter("y", "neurosynth", thr, thr, log)
    assert [r["rule"] for r in log.rows] == ["few_studies", "weak"]


def test_degenerate_filter():
    solid = np.zeros((20, 20, 20), bool)
    solid[5:10, 5:10, 5:10] = True
    assert fragmentation(solid) == (1.0, 1)
    log = FilterLog()
    assert degenerate_filter("solid", "neurosynth", solid, log)
    speckle = np.zeros((20, 20, 20), bool)
    speckle[::2, ::2, ::2] = True  # 1000 isolated voxels
    share, n = fragmentation(speckle)
    assert n == 1000 and share < 0.05
    assert not degenerate_filter("speckle", "neurosynth", speckle, log)
    assert log.rows[-1]["rule"] == "degenerate"


def test_filter_log_csv(tmp_path):
    log = FilterLog()
    log.add("b", "neurosynth", "weak", "r", 1.0, 2.0)
    log.add("a", "neurosynth", "generic", "r", "x", "list")
    p = tmp_path / "f.csv"
    log.write(p)
    lines = p.read_text().splitlines()
    assert lines[0] == "term,source,rule,reason,value,threshold"
    assert lines[1].startswith("a,")
    assert log.counts() == {"generic": 1, "weak": 1}
