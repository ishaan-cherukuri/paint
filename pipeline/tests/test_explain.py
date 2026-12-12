from paint_pipeline.explain import explainer, join_regions


def test_join_regions():
    assert join_regions(["A"]) == "the A"
    assert join_regions(["A", "B", "C"]) == "the A, the B and the C"
    assert join_regions(["A, x", "B"]) == "the A, x; and the B"


def test_explainer_wording_is_cautious():
    ns = explainer("neurosynth", "fear", 363, ["Left Amygdala"])
    nq = explainer("neuroquery", "humor", 13459, ["Left Amygdala"])
    for e in (ns, nq):
        assert e["flagged"] is True
        assert "lives in" not in e["text"]
        assert "not" in e["caveat"]
    assert "363 published studies" in ns["text"]
    assert "reverse inference" in ns["caveat"]
    assert "predicts" in nq["text"] and "not a statistical test" in nq["caveat"]
