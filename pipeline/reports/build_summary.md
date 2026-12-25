# Build summary

## Counts

- Candidates: 3228 Neurosynth v7 abstract terms + 42 curated NeuroQuery terms = 3270
- Filtered `anatomical`: 405
- Filtered `degenerate`: 219
- Filtered `generic`: 898
- Filtered `weak`: 379
- Survivors: 1369 (1328 neurosynth, 41 neuroquery)
- **Distinct clusters (true pool size): 1093** (1003 singletons, 90 with 2+ members)
- Clusters whose representative is a curated familiar/rare term: 88
- Single-term schedule (reports only, not published): 40 (2026-12-12 .. 2027-01-20)
- Puzzles by difficulty: broad 16, medium 13, rare 11
- Max puzzle JSON size: 87,554 bytes
- Calibration gate (reports/calibration.md checks): 15 excluded: smell (dilated 70 <= 70); empathy (dilated 67 <= 70); taste (dilated 67 <= 70); walking (dilated 70 <= 70); social (dilated 68 <= 70); hypnosis (dilated 68 <= 70); shame (dilated 68 <= 70); loneliness (dilated 69 <= 70); food (dilated 70 <= 70); curiosity (dilated 67 <= 70); craving (dilated 65 <= 70); anger (dilated 70 <= 70); sad (dilated 70 <= 70); stress (dilated 65 <= 70); sleep (dilated 68 <= 70)
- Daily Dive, per-view calibration of all 88 curated clusters: 88 eligible terms (>= 1 passing view), 264 playable (term, view) pairs of 264 (reports/calibration_per_view.md)
- Dive days written: 37 (2026-12-23 .. 2027-01-28), 7 prompts each (web/public/dives.json, reports/dives.csv)

## Grid and mask

- Grid: MNI152 2 mm, shape (91, 109, 91), affine [[2.0, 0.0, 0.0, -90.0], [0.0, 2.0, 0.0, -126.0], [0.0, 0.0, 2.0, -72.0], [0.0, 0.0, 0.0, 1.0]]
- Mask: NiMARE default `mni152_2mm` brain mask (Neurosynth Dataset masker), 228483 in-mask voxels
- NeuroQuery maps: 4 mm model grid resampled to this grid (nilearn, continuous).
- Atlas: Harvard-Oxford cort/sub maxprob thr25 2 mm (same grid).

## Parameters

- tf-idf threshold 0.001; min studies 60; MKDA kernel r = 10 mm
- Weak map: peak z < 5.183 (two-sided Bonferroni alpha 0.05 over in-mask voxels)
- Degenerate: < 70% of top-5% voxels in the 10 largest 26-connected components
- Top fraction 0.05; projection `project_then_threshold`; answer specks < 5 cells removed; cluster cut mean Dice >= 0.5

## Versions

- python 3.12.11
- nimare 0.22.1
- nilearn 0.13.1
- neuroquery 1.1.0
- numpy 2.5.5
- scipy 1.18.1
- nibabel 5.5.0
- scikit-learn 1.10.0

## Validation vs NiMARE MKDAChi2 (from `ptb-validate`)

- fear: Pearson r = 1.000000, max |diff| = 0.00e+00
- pain: Pearson r = 1.000000, max |diff| = 0.00e+00
- reward: Pearson r = 1.000000, max |diff| = 0.00e+00
- language: Pearson r = 1.000000, max |diff| = 0.00e+00
