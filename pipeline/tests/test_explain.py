import json

import numpy as np
import pytest

from paint_pipeline.atlas import UNLABELED, Atlas
from paint_pipeline.explain import (
    LICENSE,
    explainer,
    is_named_region,
    join_regions,
    peak_region,
    top_regions,
)
from paint_pipeline.paths import PUZZLES_DIR


def test_join_regions():
    assert join_regions(["A"]) == "the A"
    assert join_regions(["A", "B", "C"]) == "the A, the B and the C"
    assert join_regions(["A, x", "B"]) == "the A, x; and the B"
    long = "Left Juxtapositional Lobule Cortex (formerly Supplementary Motor Cortex)"
    assert join_regions([long]) == "the Left Supplementary Motor Cortex"


def test_explainer_wording_is_cautious():
    ns = explainer("neurosynth", "fear", 363, ["Left Amygdala"])
    nq = explainer("neuroquery", "humor", 13459, ["Left Amygdala"])
    for e in (ns, nq):
        assert e["flagged"] is True
        for bad in ("lives in", "reverse inference", "'do'", "frequently"):
            assert bad not in e["text"] + e["caveat"]
        assert "just one job" in e["caveat"]
        assert "the Left Amygdala" in e["text"]
    assert "363 published studies" in ns["text"]
    assert "Compared with all other studies" in ns["text"]
    assert "association" in ns["caveat"]
    assert "predicts" in nq["text"] and "13,459" in nq["text"]
    assert "not a statistical test" in nq["caveat"]


def test_explainer_without_regions():
    e = explainer("neurosynth", "fear", 10, [])
    assert "none large enough to name" in e["text"]
    assert "the ." not in e["text"]


def test_top_regions_ranks_visible_share_and_excludes_catch_alls():
    cells = (
        [UNLABELED] * 40
        + ["Left Cerebral White Matter"] * 30
        + ["Right Insular Cortex"] * 15
        + ["Brain-Stem"] * 2  # < 3%
        + ["Left Amygdala"] * 5
        + ["Right Amygdala"] * 5
        + ["Left Lateral Ventricle"] * 3
    )
    assert top_regions(cells) == ["Right Insular Cortex", "Left Amygdala", "Right Amygdala"]


def _atlas(names, labels):
    return Atlas(names, np.asarray(labels, dtype=np.int16))


def test_peak_region_fallbacks():
    names = [UNLABELED, "Left Cerebral White Matter", "Left Insular Cortex"]
    lab = np.ones((9, 9, 9), dtype=np.int16)  # all white matter
    assert peak_region(_atlas(names, lab), (4, 4, 4)) == (UNLABELED, False)
    lab[4, 4, 7] = 2  # 6 mm away on a 2 mm grid
    assert peak_region(_atlas(names, lab), (4, 4, 4)) == ("Left Insular Cortex", True)
    assert peak_region(_atlas(names, lab), (4, 4, 7)) == ("Left Insular Cortex", False)
    lab[4, 4, 7] = 1
    lab[4, 4, 8] = 2  # 8 mm away: too far
    assert peak_region(_atlas(names, lab), (4, 4, 4)) == (UNLABELED, False)


def _puzzles():
    idx = PUZZLES_DIR / "index.json"
    if not idx.exists():
        pytest.skip("no built puzzles")
    index = json.loads(idx.read_text())
    return index, [
        json.loads((PUZZLES_DIR / f"{e['date']}.json").read_text()) for e in index["puzzles"]
    ]


def test_built_puzzles_explainers_and_license():
    index, puzzles = _puzzles()
    assert index["license"] == LICENSE
    assert "https://" in index["attribution"]
    for p in puzzles:
        assert p["license"] == LICENSE
        att = p["source"]["attribution"]
        assert LICENSE["uri"] in att and "creativecommons.org" in att
        if p["source"]["dataset"] == "neuroquery":
            assert "BSD 3-Clause" in att
        else:
            assert "github.com/neurosynth/neurosynth-data" in att
        text = p["explainer"]["text"] + " " + p["explainer"]["caveat"]
        for bad in (
            "lives in",
            "reverse inference",
            "Unlabeled",
            "White Matter",
            "Ventricle",
            "(formerly",
            "(includes",
        ):
            assert bad not in text, (p["id"], bad)
        if p["source"]["dataset"] == "neurosynth":
            assert "association" in p["explainer"]["caveat"]
        peak = p["peak"]
        assert isinstance(peak["near"], bool)
        assert is_named_region(peak["region"]) or (peak["region"] == UNLABELED and not peak["near"])
        assert "Unlabeled (outside" not in json.dumps(p["regions"])
