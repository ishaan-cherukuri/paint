"""Pipeline-wide constants. Change here, then re-run ``ptb-build``."""

from __future__ import annotations

from typing import Literal

SCHEMA_VERSION = 1

# Projection method used to produce each view's answer mask. The scoring engineer may switch
# this after calibration. "project_then_threshold" = maximum-intensity projection of the
# positive z map, then keep the top fraction of in-silhouette pixels.
# "threshold_then_project" = threshold the 3D map at the top fraction of in-brain voxels, then
# take the max (logical OR) along each ray.
ProjectionMethod = Literal["project_then_threshold", "threshold_then_project"]
PROJECTION_METHOD: ProjectionMethod = "project_then_threshold"

# Answer speck removal (project_then_threshold only, see project.top_fraction_despeckled):
# 2D answer components (8-connected) smaller than this many cells are dropped and the answer
# is refilled from the next-highest cells. 5 is the same "speck" size used by the build's
# answer_speck_frac report column. Chosen by calibration (reports/calibration.md).
MIN_ANSWER_COMPONENT = 5

TOP_FRACTION = 0.05  # fraction of in-brain voxels (3D) / in-silhouette pixels (2D) kept
CELL_SIZE_MM = 2.0  # one puzzle cell = one native 2 mm voxel

# Neurosynth term-study assignment: a study "uses" a term if its abstract tf-idf weight is
# >= 0.001. This is NiMARE's default ``label_threshold`` in Dataset.get_studies_by_label
# ("Default value for label_threshold changed to 0.001", nimare 0.22.1 dataset.py) and the
# ``frequency_threshold=0.001`` default of NiMARE's Neurosynth-style decoders
# (nimare.decode.discrete / continuous), which follow the original Neurosynth convention.
TFIDF_THRESHOLD = 0.001
MIN_STUDIES = 60

# MKDA kernel: NiMARE's MKDAKernel defaults (r=10 mm binary sphere, value=1), verified from
# nimare.meta.kernel.MKDAKernel.__init__ signature (r=10, value=1) in nimare 0.22.1.
MKDA_RADIUS_MM = 10

# Weak-map rule: peak association z must reach the two-sided Bonferroni threshold for
# alpha = 0.05 over all in-brain voxels (computed at run time from the mask size; ~5.2 for
# 228,483 voxels). Rationale: a map whose single best voxel does not survive the most
# conservative whole-brain correction has no reliable "where" for players to find.
WEAK_ALPHA = 0.05

# Degenerate-map rule on the 3D top-5% mask (26-connected components): the mask is too
# fragmented to be a fair painting target if fewer than this share of its voxels sit in its
# 10 largest components. Among the 1,581 word-filtered Neurosynth terms that pass the weak-map
# rule the share has median 0.86 (10th pct 0.67); the tail below 0.70 (~14%) is dominated by
# function words with no localised signal ("initially" 0.48, "subserve" 0.52, "serves",
# "focus", "links" ...), so 0.70 is used.
FRAG_TOP_COMPONENTS = 10
FRAG_MIN_SHARE = 0.70

# Clustering: average-linkage agglomerative on distance 1 - Dice; clusters are cut at
# distance 0.5, i.e. groups whose average pairwise Dice is >= 0.5.
CLUSTER_DICE = 0.5

N_PUZZLES = 40
MIN_PUZZLES = 30
START_DATE = "2026-12-12"

# Daily Dive (docs/DIVE.md): 7 (term, view) prompts a day from the per-view calibrated pool.
DIVE_START_DATE = "2026-12-23"
MIN_DIVE_DAYS = 14
# No step uses randomness (all ties are broken by index/name), so no RNG seed is needed.
