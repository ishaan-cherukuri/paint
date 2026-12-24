"""``ptb-build``: regenerate every puzzle and report offline from ``data/``.

Deterministic: sorted iteration everywhere, stable tie-breaking, no timestamps in outputs.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import re
import sys
from dataclasses import dataclass

import numpy as np

from paint_pipeline import config, vocab
from paint_pipeline.atlas import NONE_LABEL, Atlas, load_atlas
from paint_pipeline.calibrate import CalibResult, check_puzzle, check_views, project_views
from paint_pipeline.cluster import cluster_labels, dice_matrix
from paint_pipeline.encode import encode_bitset, encode_uint8
from paint_pipeline.explain import (
    INDEX_ATTRIBUTION,
    LICENSE,
    NQ_ATTRIBUTION,
    NQ_CAVEAT,
    NQ_CITATION,
    NQ_METHOD,
    NQ_TEMPLATE,
    NS_ATTRIBUTION,
    NS_CAVEAT,
    NS_CITATION,
    NS_METHOD,
    NS_TEMPLATE,
    REGIONS_SENTENCE,
    explainer,
    peak_region,
    region_shares,
    top_regions,
)
from paint_pipeline.filters import (
    FilterLog,
    degenerate_filter,
    fragmentation,
    study_filter,
    weak_filter,
    weak_z_threshold,
    word_filter,
)
from paint_pipeline.maps import (
    Grid,
    NeuroQueryMaps,
    association_z,
    build_matrices,
    grid_from_dataset,
    load_neurosynth_dataset,
    neuroquery_vocabulary,
)
from paint_pipeline.paths import (
    DERIVED_DIR,
    DIVES_PATH,
    NEUROQUERY_DIR,
    PUZZLES_DIR,
    REPORTS_DIR,
    TERMS_DIR,
)
from paint_pipeline.project import VIEWS, check_ras, project_view, top_fraction
from paint_pipeline.schedule import (
    DiveTerm,
    Pick,
    check_dives,
    check_schedule,
    make_dives,
    make_schedule,
)


@dataclass
class Candidate:
    term: str
    source: str  # neurosynth | neuroquery
    n_studies: int | None
    peak_z: float
    frag_share: float
    mask: np.ndarray  # bool [n_vox]


def slug(term: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", term.lower()).strip("-")


def log(msg: str) -> None:
    print(f"[build] {msg}", flush=True)


# ------------------------------------------------------------------------------ maps
def neurosynth_candidates(mats, grid: Grid, flog: FilterLog, zthr: float) -> list[Candidate]:
    n_per_term = mats.studies_per_term()
    keep_idx = []
    for i, term in sorted(enumerate(mats.terms), key=lambda x: x[1]):
        if not word_filter(term, "neurosynth", flog):
            continue
        if not study_filter(term, int(n_per_term[i]), flog):
            continue
        keep_idx.append(i)
    log(f"neurosynth: {len(mats.terms)} vocab terms, {len(keep_idx)} pass word/study filters")
    out = []
    brain = np.ones(grid.n_vox, dtype=bool)
    for i, z in association_z(mats, keep_idx):
        term = mats.terms[i]
        peak = float(z.max())
        if not weak_filter(term, "neurosynth", peak, zthr, flog):
            continue
        m = top_fraction(z, brain, config.TOP_FRACTION)
        if not degenerate_filter(term, "neurosynth", grid.unmask(m), flog):
            continue
        share, _ = fragmentation(grid.unmask(m))
        out.append(Candidate(term, "neurosynth", int(n_per_term[i]), peak, share, m))
    log(f"neurosynth: {len(out)} candidates survive map filters")
    return out


def neuroquery_candidates(
    nq: NeuroQueryMaps, ns_vocab: set[str], grid: Grid, flog: FilterLog, zthr: float
) -> list[Candidate]:
    nq_vocab = set(neuroquery_vocabulary()["term"])
    out = []
    brain = np.ones(grid.n_vox, dtype=bool)
    for term in sorted(vocab.NEUROQUERY_CANDIDATES):
        if term in ns_vocab:
            flog.add(term, "neuroquery", "in_neurosynth", "term in Neurosynth vocab", "", "")
            continue
        if term not in nq_vocab:
            flog.add(term, "neuroquery", "not_in_vocab", "not in NeuroQuery vocab", "", "")
            continue
        if not word_filter(term, "neuroquery", flog):
            continue
        z = nq.zmap(term)
        peak = float(z.max())
        if not weak_filter(term, "neuroquery", peak, zthr, flog):
            continue
        m = top_fraction(z, brain, config.TOP_FRACTION)
        if not degenerate_filter(term, "neuroquery", grid.unmask(m), flog):
            continue
        share, _ = fragmentation(grid.unmask(m))
        out.append(Candidate(term, "neuroquery", None, peak, share, m))
    log(f"neuroquery: {len(out)} of {len(vocab.NEUROQUERY_CANDIDATES)} candidates survive")
    return out


# ------------------------------------------------------------------------------ clusters
def rep_key(c: Candidate) -> tuple:
    return (vocab.familiarity_rank(c.term), -(c.n_studies or 0), c.term)


def build_clusters(cands: list[Candidate]) -> tuple[list[dict], np.ndarray, np.ndarray]:
    d = dice_matrix(np.stack([c.mask for c in cands]))
    labels = cluster_labels(d, config.CLUSTER_DICE)
    clusters = []
    for cid in range(1, int(labels.max()) + 1):
        idx = [i for i in range(len(cands)) if labels[i] == cid]
        members = sorted((cands[i] for i in idx), key=rep_key)
        sub = d[np.ix_(idx, idx)]
        mean_dice = float(sub[np.triu_indices(len(idx), 1)].mean()) if len(idx) > 1 else 1.0
        clusters.append(
            {
                "id": cid,
                "size": len(idx),
                "representative": members[0].term,
                "mean_pairwise_dice": round(mean_dice, 4),
                "members": [
                    {"term": m.term, "source": m.source, "n_studies": m.n_studies} for m in members
                ],
            }
        )
    return clusters, labels, d


def eligible(c: Candidate) -> str | None:
    """Difficulty if a cluster representative can be a puzzle, else None."""
    if c.source == "neuroquery":
        return "rare" if c.term in vocab.NEUROQUERY_CANDIDATES else None
    if c.term in vocab.FAMILIAR_TERMS:
        return vocab.FAMILIAR_TERMS[c.term][0]
    return None


# ------------------------------------------------------------------------------ puzzles
def make_views(z3d: np.ndarray, grid: Grid, mask3d: np.ndarray, atlas: Atlas, peak: float):
    region_names: set[str] = set()
    cell_names: list[str] = []  # one atlas label per answer cell, three views pooled
    raw = {}
    for view in VIEWS:
        v = project_view(
            z3d,
            grid.mask,
            mask3d,
            view,
            config.PROJECTION_METHOD,
            config.TOP_FRACTION,
            config.MIN_ANSWER_COMPONENT,
        )
        # atlas label of the max-z voxel along each answer ray
        h, w = v.answer.shape
        lab_names = np.full((h, w), "", dtype=object)
        rows, cols = np.nonzero(v.answer)
        axis = VIEWS.index(view)
        for r, c in zip(rows.tolist(), cols.tolist(), strict=True):
            a = c
            b = (h - 1) - r
            k = int(v.ray_argmax[r, c])
            ijk = [0, 0, 0]
            rem = [dd for dd in range(3) if dd != axis]
            ijk[axis] = k
            ijk[rem[0]] = a
            ijk[rem[1]] = b
            name = atlas.name_at(ijk)
            lab_names[r, c] = name
            region_names.add(name)
            cell_names.append(name)
        raw[view] = (v, lab_names)
    regions = [NONE_LABEL, *sorted(region_names)]
    if len(regions) > 255:
        raise RuntimeError("too many regions for uint8 labels")
    index = {n: i for i, n in enumerate(regions)}
    views = {}
    for view in VIEWS:
        v, lab_names = raw[view]
        h, w = v.answer.shape
        labels = np.zeros((h, w), dtype=np.uint8)
        for r, c in zip(*np.nonzero(v.answer), strict=True):
            labels[r, c] = index[lab_names[r, c]]
        overlay = np.where(v.brain, np.rint(255.0 * np.clip(v.zmip / peak, 0.0, 1.0)), 0.0).astype(
            np.uint8
        )
        views[view] = {
            "w": int(w),
            "h": int(h),
            "brain": encode_bitset(v.brain),
            "answer": encode_bitset(v.answer),
            "overlay": encode_uint8(overlay),
            "labels": encode_uint8(labels),
        }
    specks = {k: speck_fraction(raw[k][0].answer) for k in VIEWS}
    return regions, views, specks, cell_names


def speck_fraction(answer: np.ndarray, min_size: int = 5) -> float:
    """Share of answer cells in 8-connected 2D components smaller than ``min_size`` cells."""
    from scipy import ndimage

    lab, n = ndimage.label(answer, structure=np.ones((3, 3), dtype=bool))
    if n == 0:
        return 0.0
    sizes = np.bincount(lab.ravel())[1:]
    return round(float(sizes[sizes < min_size].sum() / sizes.sum()), 4)


def nq_corpus_size() -> int:
    import pandas as pd

    return len(pd.read_csv(NEUROQUERY_DIR / "neuroquery_model" / "corpus_metadata.csv"))


def puzzle_json(
    pick: Pick, cand: Candidate, z: np.ndarray, grid: Grid, atlas: Atlas, cluster: dict, nq_n: int
) -> tuple[dict, dict]:
    """Puzzle JSON without ``date``/``number`` (the term file shape) + report info."""
    z3d = grid.unmask(z.astype(np.float64))
    mask3d = grid.unmask(cand.mask)
    peak_flat = int(np.argmax(np.where(grid.mask, z3d, -np.inf)))
    peak_ijk = np.unravel_index(peak_flat, grid.shape)
    peak = float(z3d[peak_ijk])
    regions, views, specks, cell_names = make_views(z3d, grid, mask3d, atlas, peak)
    tops = top_regions(cell_names)
    shares = region_shares(cell_names)
    peak_name, peak_near = peak_region(atlas, peak_ijk, config.CELL_SIZE_MM)
    ns = cand.source == "neurosynth"
    definition = (
        vocab.FAMILIAR_TERMS[cand.term][1] if ns else vocab.NEUROQUERY_CANDIDATES[cand.term]
    )
    puzzle = {
        "schema_version": config.SCHEMA_VERSION,
        "id": slug(cand.term),
        "license": dict(LICENSE),
        "prompt": {"term": cand.term, "definition": definition, "kind": "term"},
        "source": {
            "dataset": cand.source,
            "method": NS_METHOD if ns else NQ_METHOD,
            "n_studies": cand.n_studies if ns else None,
            "attribution": NS_ATTRIBUTION if ns else NQ_ATTRIBUTION,
            "citation": NS_CITATION if ns else NQ_CITATION,
        },
        "threshold": {
            "projection": config.PROJECTION_METHOD,
            "top_fraction": config.TOP_FRACTION,
        },
        "regions": regions,
        "views": views,
        "peak": {
            "z": round(peak, 2),
            "mni": [round(v) for v in grid.vox_to_mm(peak_ijk)],
            "region": peak_name,
            "near": peak_near,
        },
        "explainer": explainer(cand.source, cand.term, cand.n_studies if ns else nq_n, tops),
        "cluster": {
            "id": cluster["id"],
            "size": cluster["size"],
            "members": [m["term"] for m in cluster["members"]],
        },
        "difficulty": pick.difficulty,
    }
    DERIVED_DIR.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        DERIVED_DIR / f"{puzzle['id']}.npz",
        z=z3d.astype(np.float32),
        mask3d=mask3d,
        brain=grid.mask,
        affine=grid.affine,
        peak_z=np.float32(peak),
    )
    info = {
        "top_regions": tops,
        "top_shares": [round(shares[t], 3) for t in tops],
        "peak_atlas_label": atlas.name_at(peak_ijk),
        "specks": specks,
        "peak": puzzle["peak"],
    }
    return puzzle, info


def dump_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"


# ------------------------------------------------------------------------------ reports
def write_clusters(clusters: list[dict], cands_by_term: dict[str, Candidate]) -> None:
    (REPORTS_DIR / "clusters.json").write_text(
        json.dumps({"n_clusters": len(clusters), "clusters": clusters}, indent=1) + "\n"
    )
    lines = [
        "# Clusters",
        "",
        f"Average-linkage agglomerative clustering on 1 - Dice of 3D top-"
        f"{config.TOP_FRACTION:.0%} masks, cut at mean Dice >= {config.CLUSTER_DICE}.",
        f"**{len(clusters)} distinct clusters** from {len(cands_by_term)} surviving terms.",
        "Representative = first by curated familiarity list, then most studies, then name.",
        "",
        "| id | size | representative | mean Dice | members |",
        "|---:|---:|---|---:|---|",
    ]
    for c in clusters:
        mem = ", ".join(
            f"{m['term']}{'*' if m['source'] == 'neuroquery' else ''}" for m in c["members"]
        )
        lines.append(
            f"| {c['id']} | {c['size']} | {c['representative']} | "
            f"{c['mean_pairwise_dice']:.3f} | {mem} |"
        )
    lines += ["", "`*` = NeuroQuery predicted map.", ""]
    (REPORTS_DIR / "clusters.md").write_text("\n".join(lines))


def write_review(puzzles: list[dict]) -> None:
    lines = [
        "# Human review list",
        "",
        "Everything below is hand-written (not generated from data) and is flagged until a",
        "human signs off. Every puzzle JSON has `explainer.flagged = true` for this reason.",
        "",
        "## Explainer templates (data fills `{...}`)",
        "",
        f"- Neurosynth text: {NS_TEMPLATE} {REGIONS_SENTENCE}",
        f"- Neurosynth caveat: {NS_CAVEAT}",
        f"- NeuroQuery text: {NQ_TEMPLATE} {REGIONS_SENTENCE}",
        f"- NeuroQuery caveat: {NQ_CAVEAT}",
        "",
        "## Per-puzzle definitions and explainers",
        "",
        "| # | date | term | source | definition (hand-written) | explainer (template-filled) |",
        "|---:|---|---|---|---|---|",
    ]
    for p in puzzles:
        lines.append(
            f"| {p['number']} | {p['date']} | {p['prompt']['term']} | {p['source']['dataset']} "
            f"| {p['prompt']['definition']} | {p['explainer']['text']} |"
        )
    lines += [
        "",
        "## Needs human review (not decided by the pipeline)",
        "",
        "From docs/REVIEW.md. These terms stay in the curated lists until a human decides.",
        "",
        "| term | scheduled | reasoning |",
        "|---|---|---|",
    ]
    sched = {p["prompt"]["term"]: p for p in puzzles}
    for term, why in vocab.HUMAN_REVIEW.items():
        when = f"#{sched[term]['number']} {sched[term]['date']}" if term in sched else "no"
        lines.append(f"| {term} | {when} | {why} |")
    lines += [
        "",
        "## Other hand-curated inputs",
        "",
        "- `paint_pipeline/vocab.py`: generic/methods word list, anatomical giveaway list,",
        "  layperson familiarity ranking and tiers (broad/medium), NeuroQuery rare candidates.",
        "",
    ]
    (REPORTS_DIR / "review_list.md").write_text("\n".join(lines))


def versions() -> dict[str, str]:
    import neuroquery
    import nibabel
    import nilearn
    import nimare
    import scipy
    import sklearn

    return {
        "python": sys.version.split()[0],
        "nimare": nimare.__version__,
        "nilearn": nilearn.__version__,
        "neuroquery": neuroquery.__version__,
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "nibabel": nibabel.__version__,
        "scikit-learn": sklearn.__version__,
    }


# ------------------------------------------------------------------------------ gate
def gated_schedule(picks, start, by_term, mats, nq, grid):
    """Schedule, run the calibration checks on every scheduled term, drop failing terms (their
    clusters) and reschedule until every slot passes. Deterministic: candidates are tried in
    schedule order and the schedule is a pure function of the remaining picks."""
    ns_idx = {t: i for i, t in enumerate(mats.terms)}
    zmaps: dict[str, np.ndarray] = {}
    gate: dict[str, CalibResult] = {}
    rejected: list[str] = []
    while True:
        remaining = [p for p in picks if p.term not in rejected]
        slots = make_schedule(remaining, start, config.N_PUZZLES)
        new_ns = sorted(
            s.pick.term
            for s in slots
            if s.pick.term not in zmaps and by_term[s.pick.term].source == "neurosynth"
        )
        for i, z in association_z(mats, [ns_idx[t] for t in new_ns]):
            zmaps[mats.terms[i]] = z
        for s in slots:
            if s.pick.term not in zmaps:
                zmaps[s.pick.term] = nq.zmap(s.pick.term)
        failed = False
        for s in slots:
            term = s.pick.term
            if term in gate:
                continue
            cand = by_term[term]
            views = project_views(
                grid.unmask(zmaps[term].astype(np.float64)),
                grid.mask,
                grid.unmask(cand.mask),
                config.PROJECTION_METHOD,
            )
            gate[term] = res = check_puzzle(slug(term), views)
            if not res.passed:
                log(f"calibration gate: EXCLUDED {term!r}: {'; '.join(res.failures)}")
                rejected.append(term)
                failed = True
        if not failed:
            log(f"calibration gate: {len(slots)} scheduled puzzles pass, {len(rejected)} excluded")
            return slots, zmaps, gate, rejected


# ------------------------------------------------------------------------------ Daily Dive
def per_view_gate(picks, by_term, zmaps, mats, nq, grid) -> dict[str, dict[str, CalibResult]]:
    """Per-view calibration (``check_views``) of every curated cluster representative."""
    ns_idx = {t: i for i, t in enumerate(mats.terms)}
    new_ns = sorted(
        p.term for p in picks if p.term not in zmaps and by_term[p.term].source == "neurosynth"
    )
    for i, z in association_z(mats, [ns_idx[t] for t in new_ns]):
        zmaps[mats.terms[i]] = z
    for p in picks:
        if p.term not in zmaps:
            zmaps[p.term] = nq.zmap(p.term)
    out = {}
    for p in sorted(picks, key=lambda p: p.term):
        views = project_views(
            grid.unmask(zmaps[p.term].astype(np.float64)),
            grid.mask,
            grid.unmask(by_term[p.term].mask),
            config.PROJECTION_METHOD,
        )
        out[p.term] = check_views(slug(p.term), views)
    return out


def write_terms_and_dives(
    dive_terms, dives, view_gate, by_term, zmaps, grid, atlas, cl_by_id, nq_n
) -> None:
    TERMS_DIR.mkdir(parents=True, exist_ok=True)
    for old in sorted(TERMS_DIR.glob("*.json")):
        old.unlink()
    term_info = {}
    for name, dt_ in sorted(dive_terms.items()):
        cand = by_term[name]
        pick = Pick(name, dt_.cluster, dt_.difficulty, dt_.rank)
        term, _ = puzzle_json(pick, cand, zmaps[name], grid, atlas, cl_by_id[dt_.cluster], nq_n)
        term["playable_views"] = list(dt_.views)
        (TERMS_DIR / f"{term['id']}.json").write_text(dump_json(term))
        term_info[term["id"]] = (name, dt_)
    DIVES_PATH.write_text(
        json.dumps(
            {
                "schema_version": config.SCHEMA_VERSION,
                "license": dict(LICENSE),
                "attribution": INDEX_ATTRIBUTION,
                "dives": dives,
            },
            indent=1,
        )
        + "\n"
    )
    with (REPORTS_DIR / "dives.csv").open("w", newline="") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["number", "date", "slot", "id", "term", "view", "difficulty", "cluster_id"])
        for d in dives:
            for k, p in enumerate(d["prompts"], 1):
                name, t = term_info[p["id"]]
                w.writerow(
                    [d["number"], d["date"], k, p["id"], name, p["view"], t.difficulty, t.cluster]
                )
    rows = [(name, v, r) for name, res in view_gate.items() for v, r in res.items()]
    with (REPORTS_DIR / "calibration_per_view.csv").open("w", newline="") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(
            [
                "id",
                "term",
                "view",
                "perfect",
                "dilated",
                "whole_brain",
                "random_blobs",
                "passed",
                "failures",
            ]
        )
        for name, v, r in rows:
            w.writerow(
                [
                    slug(name),
                    name,
                    v,
                    r.perfect,
                    r.dilated,
                    r.whole_brain,
                    r.random_blobs,
                    int(r.passed),
                    "; ".join(r.failures),
                ]
            )
    used = {(p["id"], p["view"]) for d in dives for p in d["prompts"]}
    n_pass = sum(r.passed for _, _, r in rows)
    md = [
        "# Per-view calibration (Daily Dive)",
        "",
        "Generated by `uv run ptb-build`. The `ptb-calibrate` cases (perfect = 100, dilated > 70,",
        "whole brain < 25, random blobs < 15) scored on one view at a time",
        "(`calibrate.check_views`): a (term, view) pair is playable only if that view passes.",
        "Random blobs: 20 draws, a fresh RNG per view seeded by sha256(term id).",
        "",
        f"Curated clusters checked: {len(view_gate)}. Passing pairs: **{n_pass} / {len(rows)}**. "
        f"Eligible terms (>= 1 passing view): **{len(dive_terms)}**. "
        f"Pairs scheduled in dives.json: {len(used)}.",
        "",
        "| view | passing | dilated fails | whole-brain fails | random-blob fails |",
        "|---|---:|---:|---:|---:|",
    ]
    for v in VIEWS:
        rs = [r for _, vv, r in rows if vv == v]
        md.append(
            f"| {v} | {sum(r.passed for r in rs)} / {len(rs)} "
            f"| {sum(any(f.startswith('dilated') for f in r.failures) for r in rs)} "
            f"| {sum(any(f.startswith('whole') for f in r.failures) for r in rs)} "
            f"| {sum(any(f.startswith('random') for f in r.failures) for r in rs)} |"
        )
    md += ["", "## Failing pairs", ""]
    md += [f"- `{slug(n)}` {v}: {'; '.join(r.failures)}" for n, v, r in rows if not r.passed]
    dropped = sorted(n for n in view_gate if n not in dive_terms)
    md += ["", f"Terms with no playable view (excluded): {', '.join(dropped) or 'none'}", ""]
    (REPORTS_DIR / "calibration_per_view.md").write_text("\n".join(md))


# ------------------------------------------------------------------------------ main
def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(prog="ptb-build")
    ap.add_argument("--no-cache", action="store_true", help="recompute cached inputs")
    args = ap.parse_args(argv)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    ds = load_neurosynth_dataset(use_cache=not args.no_cache)
    grid = grid_from_dataset(ds)
    check_ras(grid.affine)
    log(f"grid shape {grid.shape}, in-mask voxels {grid.n_vox}")
    log(f"affine {grid.affine.tolist()}")
    mats = build_matrices(ds, use_cache=not args.no_cache)
    log(f"studies {mats.n_studies}, terms {len(mats.terms)}, MA nnz {mats.ma.nnz}")
    zthr = weak_z_threshold(grid.n_vox)
    log(f"weak-map threshold: peak z >= {zthr:.3f} (Bonferroni alpha=0.05/{grid.n_vox} 2-sided)")

    flog = FilterLog()
    ns_c = neurosynth_candidates(mats, grid, flog, zthr)
    nq = NeuroQueryMaps(grid)
    nq_c = neuroquery_candidates(nq, set(mats.terms), grid, flog, zthr)
    flog.write(REPORTS_DIR / "filter_log.csv")
    cands = sorted(ns_c, key=lambda c: c.term) + sorted(nq_c, key=lambda c: c.term)
    by_term = {c.term: c for c in cands}

    clusters, _labels, _ = build_clusters(cands)
    write_clusters(clusters, by_term)
    print(f"DISTINCT CLUSTERS: {len(clusters)}", flush=True)

    picks = []
    for cl in clusters:
        rep = by_term[cl["representative"]]
        diff = eligible(rep)
        if diff is not None:
            picks.append(Pick(rep.term, cl["id"], diff, vocab.familiarity_rank(rep.term)))
    log(f"eligible clusters (familiar/rare representative): {len(picks)}")
    start = dt.date.fromisoformat(config.START_DATE)
    slots, zmaps, gate, rejected = gated_schedule(picks, start, by_term, mats, nq, grid)
    problems = check_schedule(slots)
    if problems:
        raise SystemExit("schedule violations: " + "; ".join(problems))
    if len(slots) < config.MIN_PUZZLES:
        raise SystemExit(f"only {len(slots)} puzzles schedulable (< {config.MIN_PUZZLES})")

    view_gate = per_view_gate(picks, by_term, zmaps, mats, nq, grid)
    dive_terms = {
        p.term: DiveTerm(
            slug(p.term),
            p.cluster,
            p.difficulty,
            p.rank,
            tuple(v for v in VIEWS if view_gate[p.term][v].passed),
        )
        for p in picks
        if any(r.passed for r in view_gate[p.term].values())
    }
    dive_start = dt.date.fromisoformat(config.DIVE_START_DATE)
    dives = make_dives(list(dive_terms.values()), dive_start)
    problems = check_dives(dives, {t.id: t for t in dive_terms.values()})
    if problems:
        raise SystemExit("dive schedule violations: " + "; ".join(problems))
    n_pairs = sum(len(t.views) for t in dive_terms.values())
    log(f"dives: {len(dive_terms)} eligible terms, {n_pairs} playable pairs, {len(dives)} days")
    if len(dives) < config.MIN_DIVE_DAYS:
        raise SystemExit(f"only {len(dives)} dive days schedulable (< {config.MIN_DIVE_DAYS})")

    atlas = load_atlas(grid)
    nq_n = nq_corpus_size()
    cl_by_id = {c["id"]: c for c in clusters}
    PUZZLES_DIR.mkdir(parents=True, exist_ok=True)
    for old in sorted(PUZZLES_DIR.glob("*.json")):
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}\.json|index\.json", old.name):
            old.unlink()
    # calibration caches are per scheduled puzzle; drop stale ones (e.g. gate-excluded terms)
    keep = {f"{slug(sl.pick.term)}.npz" for sl in slots} | {f"{slug(t)}.npz" for t in dive_terms}
    for old in sorted(DERIVED_DIR.glob("*.npz")):
        if old.name not in keep:
            old.unlink()
    puzzles, sched_rows = [], []
    for s in slots:
        cand = by_term[s.pick.term]
        z = zmaps[cand.term]
        if not np.array_equal(
            top_fraction(z, np.ones_like(cand.mask), config.TOP_FRACTION), cand.mask
        ):
            raise RuntimeError(f"mask mismatch on recompute for {cand.term}")
        term, info = puzzle_json(s.pick, cand, z, grid, atlas, cl_by_id[s.pick.cluster], nq_n)
        # dict merge keeps schema_version first, then date/number, then the term fields
        puzzle = {
            "schema_version": term["schema_version"],
            "date": s.date.isoformat(),
            "number": s.number,
            **term,
        }
        text = dump_json(puzzle)
        if len(text.encode()) > 150_000:
            raise RuntimeError(f"{puzzle['id']} JSON is {len(text)} bytes")
        (PUZZLES_DIR / f"{puzzle['date']}.json").write_text(text)
        puzzles.append(puzzle)
        sched_rows.append(
            {
                "number": s.number,
                "date": s.date.isoformat(),
                "weekday": s.date.strftime("%a"),
                "id": puzzle["id"],
                "term": cand.term,
                "source": cand.source,
                "difficulty": s.pick.difficulty,
                "cluster_id": s.pick.cluster,
                "cluster_size": cl_by_id[s.pick.cluster]["size"],
                "n_studies": cand.n_studies if cand.n_studies is not None else "",
                "peak_z": puzzle["peak"]["z"],
                "peak_mni": " ".join(str(v) for v in puzzle["peak"]["mni"]),
                "peak_region": ("near " if puzzle["peak"]["near"] else "")
                + puzzle["peak"]["region"],
                "peak_atlas_label": info["peak_atlas_label"],
                "top_regions": "; ".join(
                    f"{t} ({sh:.1%})"
                    for t, sh in zip(info["top_regions"], info["top_shares"], strict=True)
                ),
                "answer_speck_frac_max": max(info["specks"].values()),
                "calib_dilated": gate[cand.term].dilated,
                "calib_whole_brain": gate[cand.term].whole_brain,
                "calib_random_blobs": gate[cand.term].random_blobs,
                "bytes": len(text.encode()),
                "note": s.note,
            }
        )
    index = {
        "schema_version": config.SCHEMA_VERSION,
        "license": dict(LICENSE),
        "attribution": INDEX_ATTRIBUTION,
        "puzzles": [{"date": p["date"], "number": p["number"], "id": p["id"]} for p in puzzles],
    }
    (PUZZLES_DIR / "index.json").write_text(json.dumps(index, indent=1) + "\n")
    with (REPORTS_DIR / "schedule.csv").open("w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(sched_rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(sched_rows)
    write_review(puzzles)
    write_terms_and_dives(dive_terms, dives, view_gate, by_term, zmaps, grid, atlas, cl_by_id, nq_n)

    counts = flog.counts()
    n_ns_vocab = len(mats.terms)
    n_nq = len(vocab.NEUROQUERY_CANDIDATES)
    summ = [
        "# Build summary",
        "",
        "## Counts",
        "",
        f"- Candidates: {n_ns_vocab} Neurosynth v7 abstract terms + {n_nq} curated NeuroQuery "
        f"terms = {n_ns_vocab + n_nq}",
        *[f"- Filtered `{k}`: {v}" for k, v in counts.items()],
        f"- Survivors: {len(cands)} ({len(ns_c)} neurosynth, {len(nq_c)} neuroquery)",
        f"- **Distinct clusters (true pool size): {len(clusters)}** "
        f"({sum(c['size'] == 1 for c in clusters)} singletons, "
        f"{sum(c['size'] > 1 for c in clusters)} with 2+ members)",
        f"- Clusters whose representative is a curated familiar/rare term: {len(picks)}",
        f"- Puzzles written: {len(puzzles)} ({puzzles[0]['date']} .. {puzzles[-1]['date']})",
        "- Puzzles by difficulty: "
        + ", ".join(
            f"{k} {sum(p['difficulty'] == k for p in puzzles)}" for k in ("broad", "medium", "rare")
        ),
        f"- Max puzzle JSON size: {max(r['bytes'] for r in sched_rows):,} bytes",
        f"- Calibration gate (reports/calibration.md checks): {len(rejected)} excluded"
        + (
            ": " + "; ".join(f"{t} ({', '.join(gate[t].failures)})" for t in rejected)
            if rejected
            else ""
        ),
        f"- Daily Dive, per-view calibration of all {len(picks)} curated clusters: "
        f"{len(dive_terms)} eligible terms (>= 1 passing view), {n_pairs} playable "
        f"(term, view) pairs of {3 * len(picks)} (reports/calibration_per_view.md)",
        f"- Dive days written: {len(dives)} ({dives[0]['date']} .. {dives[-1]['date']}), "
        "7 prompts each (web/public/dives.json, reports/dives.csv)",
        "",
        "## Grid and mask",
        "",
        f"- Grid: MNI152 2 mm, shape {grid.shape}, affine {grid.affine.tolist()}",
        f"- Mask: NiMARE default `mni152_2mm` brain mask (Neurosynth Dataset masker), "
        f"{grid.n_vox} in-mask voxels",
        "- NeuroQuery maps: 4 mm model grid resampled to this grid (nilearn, continuous).",
        "- Atlas: Harvard-Oxford cort/sub maxprob thr25 2 mm (same grid).",
        "",
        "## Parameters",
        "",
        f"- tf-idf threshold {config.TFIDF_THRESHOLD}; min studies {config.MIN_STUDIES}; "
        f"MKDA kernel r = {config.MKDA_RADIUS_MM} mm",
        f"- Weak map: peak z < {zthr:.3f} (two-sided Bonferroni alpha 0.05 over in-mask voxels)",
        f"- Degenerate: < {config.FRAG_MIN_SHARE:.0%} of top-5% voxels in the "
        f"{config.FRAG_TOP_COMPONENTS} largest 26-connected components",
        f"- Top fraction {config.TOP_FRACTION}; projection `{config.PROJECTION_METHOD}`; "
        f"answer specks < {config.MIN_ANSWER_COMPONENT} cells removed; "
        f"cluster cut mean Dice >= {config.CLUSTER_DICE}",
        "",
        "## Versions",
        "",
        *[f"- {k} {v}" for k, v in versions().items()],
        "",
    ]
    val = REPORTS_DIR / "validation.json"
    if val.exists():
        summ += ["## Validation vs NiMARE MKDAChi2 (from `ptb-validate`)", ""]
        for r in json.loads(val.read_text()):
            summ.append(
                f"- {r['term']}: Pearson r = {r['pearson_r_in_mask']:.6f}, "
                f"max |diff| = {r['max_abs_diff']:.2e}"
            )
        summ.append("")
    (REPORTS_DIR / "build_summary.md").write_text("\n".join(summ))
    log(f"wrote {len(puzzles)} puzzles to {PUZZLES_DIR}")
    print("\n".join(summ[:16]))


if __name__ == "__main__":
    main()
