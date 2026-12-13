# Explainer and definition review (puzzles 1-40)

Reviewed 2026-12-12 against `docs/SOURCES.md`, the puzzle JSONs in `web/public/puzzles/`,
`pipeline/reports/schedule.csv`, and these data checks run on the local copies in `data/`:

- **Neurosynth term assignment.** In the v7 abstract tf-idf matrix the smallest non-zero value is
  0.0114, so the pipeline's threshold (tf-idf >= 0.001) keeps every study whose abstract contains
  the term at all. For arithmetic, fear, pain, happy, memory, self, foot, visual and attention the
  count of non-zero studies equals the JSON's `n_studies` exactly.
- **What the player sees vs what the explainer names.** I counted the answer cells per atlas label
  across all three views (`views[*].labels`) and compared them with the three regions in the
  explainer. The explainer ranks regions by summed z inside the 3D top-5% mask
  (`pipeline/paint_pipeline/explain.py:58`, `top_regions`).
- **NeuroQuery composition.** For drawing, trust, sadness, guilt and cooperation I ran
  `NeuroQueryModel(term)` on the local model and read `similar_words` (`weight_in_brain_map`) and
  `similar_documents`.

The JSONs are generated, so I did not edit them. Every fix below is a proposed edit to a pipeline
source file. After a fix, rebuild with `uv run ptb-build`, then run `ptb-calibrate` and `ptb-health`.

## Verdict counts (per puzzle, assuming the template fixes T1-T3 below are applied)

| Verdict | Count |
|---|---:|
| OK | 22 |
| NEEDS EDIT | 16 (all are region-list problems; fix T4 fixes all of them at once) |
| NEEDS HUMAN REVIEW | 2 (self, trust) |

The template fixes T1-T3 are **NEEDS EDIT for all 40 puzzles**. They are counted once here, not
in each row.

Nothing in the 40 scheduled puzzles is inappropriate for minors. Addiction, gambling, money and
guilt are all worded neutrally. A few *unscheduled* pool terms need a decision before they could
ever be scheduled (see "Minor-appropriateness" below).

---

## Template-level fixes (apply to every puzzle)

### T1. "whose abstracts frequently use the term" is inaccurate (NEEDS EDIT, 26 Neurosynth puzzles)

File: `pipeline/paint_pipeline/explain.py:13-16` (`NS_TEMPLATE`).
The threshold actually keeps any study whose abstract contains the word at least once (data check
above). The Neurosynth FAQ also describes the method as comparing "articles containing the term"
with "those that don't" (SOURCES.md 2a).

### T2. "Across N studies ... most strongly associated with" hides the comparison (NEEDS EDIT, 26 Neurosynth puzzles)

The association test compares the N studies with all the other studies in the database
(SOURCES.md 2a: activation "occurs *more* consistently for studies that mention the current term
than for studies that don't").

Proposed `NS_TEMPLATE`:

> Compared with other studies in the Neurosynth database, the {n:,} studies whose abstracts use
> the word '{term}' reported activation more often in some areas, most strongly the {regions}.

(`join_regions` already adds "the" before each name. If you use this wording, drop the leading
"the" in the template or in `join_regions`.)

### T3. Caveats: "(reverse inference)" and "'do' {term}" (NEEDS EDIT, all 40)

Files: `explain.py:17-20` (`NS_CAVEAT`), `explain.py:26-30` (`NQ_CAVEAT`).

- The Neurosynth FAQ says it "was a mistake on our part to have used the forward and reverse
  inference labels" for these z maps (SOURCES.md 2a; re-checked at <https://neurosynth.org/faq/>
  on 2026-12-12). Calling the association map "reverse inference" contradicts the source.
- "'do' {term}" reads badly for most terms: "do happy", "do faces", "do olfactory", "do visual",
  "do self", "do foot", "do motor".
- The FAQ's own "lexical assumption" warning (a word in a paper is a rough proxy, e.g. 'pain' used
  for emotional pain) is worth one short clause.

Proposed `NS_CAVEAT`:

> This map shows where activation was reported more often in studies that use this word. It does
> not prove these areas are "for" {term}: the same areas show up in many different tasks, and a
> word in an abstract is only a rough guide to what a study was about.

Proposed `NQ_CAVEAT`:

> This is a prediction of where studies mentioning '{term}' tend to report activation, built
> partly from related words. It is not a statistical test, and it does not prove these areas are
> "for" {term}.

("Not a statistical test" and "does not support definite conclusions" are from Dockès et al. 2020,
SOURCES.md 2c. "Built partly from related words" is supported by the model's `similar_words`
output; see T7.)

### T4. Named regions often barely appear in the answer the player sees (root cause of all 16 NEEDS EDIT rows)

`top_regions` (`explain.py:58-65`) ranks atlas regions by summed z in the **3D** mask. That
favours big parcels (Brain-Stem, Lateral Occipital Cortex) and regions hidden behind stronger
voxels in the **2D** projection. In 16 of 40 puzzles, either a named region covers less than 3% of
the answer cells, or the first-named region ranks below 5th. The worst case is addiction: the
explainer names the Brain-Stem, which covers 0 answer cells.

Proposed change: rank by the share of answer cells per label across the three `labels` grids
(computed in `build.py` after `make_views`). Exclude White Matter, Ventricle and Unlabeled, as now.
The "Suggested replacement" column below is exactly that ranking, computed from the current JSONs.

### T5. "Unlabeled (outside Harvard-Oxford atlas)" is misleading (NEEDS EDIT, UI-visible)

File: `pipeline/paint_pipeline/atlas.py:24` (`UNLABELED`).
Voxels get this label if they are in the brain mask but have no specific subcortical label, no
cortical label above the 25% max-probability threshold, and no white-matter or ventricle label. The
subcortical "Cerebral Cortex" label is skipped in step 1 and not used as a fallback. So this label
covers cerebellum **and** in-brain grey matter at atlas boundaries, not only areas "outside" the
atlas. It makes up 37% of the drawing answer, 27% of addiction, 21% of olfactory and 19% of reward.
Suggested name: `"No atlas label (e.g. cerebellum or a boundary area)"`.

Also, `peak.region` is a white-matter label for arithmetic, hunger, olfactory, swallowing and
learning, and Unlabeled for disgust. If the reveal shows the peak's region, either skip it in that
case or show the most common grey-matter label near the peak. The 10 mm MKDA kernel and the 9 mm
NeuroQuery smoothing (SOURCES.md 2c) spread reported points into white matter.

### T6. Kid-friendly display names (optional)

The atlas names "Heschl's Gyrus (includes H1 and H2)" (music) and "Juxtapositional Lobule Cortex
(formerly Supplementary Motor Cortex)" (motor) are long. A display alias table in the web app, or
in `atlas.py`, could show "Heschl's Gyrus" and "Supplementary Motor Cortex". Keep the official
names in the data.

### T7. NeuroQuery explainers could say what built the map (optional, recommended)

NeuroQuery's map for a word is driven by related vocabulary. For "drawing", the largest
`weight_in_brain_map` values are visual 17.0, face 16.4, cerebellum 11.9 and parietal 11.0, against
motor 2.9. Its similar documents really are drawing studies (for example "The Neural Basis of Mark
Making: A Functional MRI Study of Drawing"). Adding "Related words that shaped this map: visual,
face, cerebellum" from `similar_words` would make the NeuroQuery puzzles more honest and more
interesting.

---

## Per-puzzle table

Shares are the percentage of answer cells, summed over the three views. "Template" means only fixes
T1-T3 are needed. Every definition is in `pipeline/paint_pipeline/vocab.py` at the line given.

| # | Date | Term (source, vocab.py line) | Verdict | Issue | Suggested replacement |
|---:|---|---|---|---|---|
| 1 | 2026-12-12 | arithmetic (NS, 630) | OK | Regions match the answer (L LOC sup 29%, R LOC sup 24%, R SPL 14%). Definition fine. | Template only. |
| 2 | 2026-12-13 | sadness (NQ, 718) | OK | L Precuneous is only 6% (5th) but acceptable. Similar documents are sadness-emotion studies; the map is weighted by amygdala, precuneus and face. | Template only. Optional definition: "Feeling down or unhappy, or seeing sad faces." (matches `sad`, line 654). |
| 3 | 2026-12-14 | fear (NS, 603) | NEEDS EDIT | "Left Frontal Orbital Cortex" covers 1.1% of the answer (16th). | Regions: the Right Amygdala, the Left Amygdala and the Right Hippocampus. |
| 4 | 2026-12-15 | reward (NS, 604) | OK | Named regions are 4th/7th/9th because Unlabeled (19%) and white matter dominate. Peak is the Left Accumbens, which is not named. | Template only. Optional regions: the Right Putamen, the Left Accumbens and the Left Putamen. |
| 5 | 2026-12-16 | pain (NS, 608) | NEEDS EDIT | Names the "Brain-Stem" first, but it covers 0.8% (15th). R Insula is 27%. | Regions: the Right Insular Cortex, the Right Central Opercular Cortex and the Left Postcentral Gyrus. |
| 6 | 2026-12-17 | navigation (NS, 633) | NEEDS EDIT | Names "Right Lateral Occipital Cortex, superior division" first, but it covers 1.7% (14th). | Regions: the Right Precuneous Cortex, the Right Lingual Gyrus and the Left Lingual Gyrus. |
| 7 | 2026-12-18 | hunger (NQ, 719) | OK | Regions match (R/L Insula 27%/26%). Peak is in white matter (T5). | Template only. |
| 8 | 2026-12-19 | disgust (NS, 634) | NEEDS EDIT | "Right Insular Cortex" covers 2.2% (13th). Peak is Unlabeled (T5). | Regions: the Left Amygdala, the Right Frontal Orbital Cortex and the Right Amygdala. |
| 9 | 2026-12-20 | humor (NQ, 721) | OK | Regions are the top 3. | Template only. |
| 10 | 2026-12-21 | faces (NS, 609) | OK | Regions match. | Template only. |
| 11 | 2026-12-22 | language (NS, 610) | NEEDS EDIT | "Left Precentral Gyrus" covers 2.1% (8th). | Regions: the Left Inferior Frontal Gyrus, pars opercularis; the Left Superior Temporal Gyrus, posterior division; and the Left Inferior Frontal Gyrus, pars triangularis. |
| 12 | 2026-12-23 | reading (NS, 611) | NEEDS EDIT | Names "Left Precentral Gyrus" first (4.1%, 8th). The top region, L Inferior Temporal temporooccipital (22%), is named last. | Regions: the Left Inferior Temporal Gyrus, temporooccipital part; the Left Inferior Frontal Gyrus, pars opercularis; and the Left Temporal Occipital Fusiform Cortex. |
| 13 | 2026-12-24 | olfactory (NS, 637) | NEEDS EDIT | Names "Right Frontal Pole" first (5.6%, 9th). Unlabeled is 21% (T5). | Regions: the Left Amygdala, the Right Frontal Orbital Cortex and the Left Insular Cortex. |
| 14 | 2026-12-25 | creativity (NQ, 723) | OK | Regions match (precuneus 37%/28%). | Template only. |
| 15 | 2026-12-26 | touch (NS, 638) | NEEDS EDIT | "Right Postcentral Gyrus" covers 1.4% (12th). | Regions: the Left Postcentral Gyrus, the Right Central Opercular Cortex and the Left Superior Parietal Lobule. |
| 16 | 2026-12-27 | dance (NQ, 725) | OK | Regions match. | Template only. |
| 17 | 2026-12-28 | music (NS, 612) | NEEDS EDIT | "Left Superior Temporal Gyrus, posterior division" covers 1.8% (13th). | Regions: the Right Superior Temporal Gyrus, posterior division; the Left Heschl's Gyrus; and the Left Planum Temporale (T6 for the name). |
| 18 | 2026-12-29 | memory (NS, 613) | OK | L LOC sup is 5.8% (5th), acceptable. L Hippocampus (28%) is the top region but named last. | Template only. Optional order: the Left Hippocampus, the Left Middle Frontal Gyrus and the Right Hippocampus. |
| 19 | 2026-12-30 | working memory (NS, 614) | NEEDS EDIT | "Left Lateral Occipital Cortex, superior division" covers 1.7% (13th). | Regions: the Right Middle Frontal Gyrus, the Right Frontal Pole and the Left Middle Frontal Gyrus. |
| 20 | 2026-12-31 | eye movements (NS, 639) | OK | Regions are in the top 4. | Template only. |
| 21 | 2027-01-01 | swallowing (NQ, 726) | OK | R Insula is 11.7% (5th), fine. Peak is in white matter (T5). | Template only. |
| 22 | 2027-01-02 | grasping (NS, 641) | OK | Regions are the top 3. | Template only. |
| 23 | 2027-01-03 | mental rotation (NQ, 730) | OK | Regions are the top 3. | Template only. |
| 24 | 2027-01-04 | motor (NS, 618) | OK | R Precentral is 4.2% (7th), acceptable. Supplementary motor cortex (21%/16%) is not named (T4, T6). | Template only. |
| 25 | 2027-01-05 | visual (NS, 619) | NEEDS EDIT | "Right Lateral Occipital Cortex, superior division" covers 1.0% (11th). | Regions: the Left Lateral Occipital Cortex, inferior division; the Right Lateral Occipital Cortex, inferior division; and the Left Lateral Occipital Cortex, superior division. |
| 26 | 2027-01-06 | attention (NS, 620) | OK | L LOC sup is 4.5% (7th), borderline. | Template only. Optional: swap in the Left Superior Parietal Lobule (10%). |
| 27 | 2027-01-07 | foot (NS, 643) | OK | Regions match. Peak region "Precentral Gyrus" has no side because it sits exactly at x = 0 (atlas.py gives midline voxels no Left/Right). | Template only. |
| 28 | 2027-01-08 | guilt (NQ, 735) | OK | Regions are in the top 5. Similar documents are guilt studies. | Template only. |
| 29 | 2027-01-09 | gambling (NS, 644) | NEEDS EDIT | "Right Paracingulate Gyrus" covers 1.1% (17th); "Right Frontal Pole" is named first (4.9%, 7th). | Regions: the Right Subcallosal Cortex, the Right Accumbens and the Left Frontal Orbital Cortex. |
| 30 | 2027-01-10 | trust (NQ, 741) | NEEDS HUMAN REVIEW | Regions match. But the map's biggest word weights are amygdala 6.1 and face 2.1, and its similar documents are economic "Trust Game" studies. The definition fits those studies; the face-like map (it overlaps the faces puzzle's regions) may surprise players. | Keep the definition. Consider the T7 line "Related words that shaped this map: amygdala, face, caudate". A human should decide whether it is a fair puzzle. |
| 31 | 2027-01-11 | emotion (NS, 621) | NEEDS EDIT | "Right Frontal Orbital Cortex" covers 0.7% (17th). | Regions: the Left Amygdala, the Right Amygdala and the Right Hippocampus. |
| 32 | 2027-01-12 | decision making (NS, 625) | NEEDS EDIT | Names "Right Frontal Pole" first (3.0%, 12th). | Regions: the Right Paracingulate Gyrus, the Left Accumbens and the Right Subcallosal Cortex. |
| 33 | 2027-01-13 | learning (NS, 626) | OK | L Putamen is 4.2% (10th), borderline. Peak is in white matter (T5). | Template only. Optional: swap in the Left Caudate (10%). |
| 34 | 2027-01-14 | money (NS, 645) | OK | Named regions are 3rd/4th/7th. | Template only. |
| 35 | 2027-01-15 | cooperation (NQ, 742) | OK | Regions are the top 3. Similar documents are cooperation studies. | Template only. |
| 36 | 2027-01-16 | addiction (NS, 648) | NEEDS EDIT | Names the "Brain-Stem", which covers **0** answer cells. Unlabeled is 27% (T5). Definition is neutral and fine for minors. | Regions: the Right Subcallosal Cortex, the Left Accumbens and the Right Accumbens. |
| 37 | 2027-01-17 | drawing (NQ, 745) | OK | Regions match the labelled cells, but 37% of the answer is Unlabeled. The map's largest weights include "cerebellum" (11.9), which the atlas does not cover. Definition matches the similar documents. | Template only, plus T5 and T7 (strongly recommended here). |
| 38 | 2027-01-18 | self (NS, 629) | NEEDS HUMAN REVIEW | Regions match. Lexical issue: 245 of the 1,206 "self" studies contain "self" only through the bigrams "self report"/"self reported", not "self referential". The vectorizer counts the unigram inside those bigrams (all 77 "self report", 184 "self reported" and 166 "self referential" studies also have non-zero "self"). Roughly 1 in 5 studies counted for "self" may be about self-report questionnaires. | Either keep it with the lexical clause from T3, or a human decides whether to use the cluster-mate "self referential" (cluster 224) with definition "Thinking about whether a word or trait describes you." |
| 39 | 2027-01-19 | happy (NS, 653) | OK | Regions match. The definition already says "or seeing happy faces", which the data supports: 75 of 225 "happy" studies also use "happy faces". | Template only. |
| 40 | 2027-01-20 | autobiographical memory (NS, 658) | NEEDS EDIT | "Left Lateral Occipital Cortex, superior division" covers 0.1% (22nd). | Regions: the Left Precuneous Cortex, the Right Parahippocampal Gyrus, posterior division; and the Left Hippocampus. |

Definitions: all 40 are accurate for a 15-year-old and neutrally worded. Only optional tweaks are
suggested (sadness, self).

## Minor-appropriateness of the unscheduled pool

Only curated terms can become puzzles. The schedule picks cluster representatives found in
`FAMILIAR_TERMS` or `NEUROQUERY_CANDIDATES` (89 of 1,093 clusters), so raw Neurosynth words never
appear unless curated. Within the curated lists, these need a human decision before they are ever
scheduled:

| vocab.py line | Term | Current definition | Recommendation |
|---:|---|---|---|
| 696 | sexual | "Sexual feelings or seeing sexual images." | Remove from `FAMILIAR_TERMS` for a teen audience. |
| 705 | smoking | "Smoking cigarettes, or seeing smoking-related cues." | OK if kept neutral; human sign-off. |
| 706 | alcohol | "Drinking alcohol or the effects of alcohol." | OK if kept neutral; human sign-off. |
| 647 | craving | "A strong urge to have something, like a drug or a snack." | Suggest "...like a snack or a cigarette" or keep; human sign-off. Currently excluded by the calibration gate anyway. |
| 750 | aggression | "Behaving in a hostile or violent way." | OK; human sign-off. |
| 749 | hallucinations | "Seeing or hearing things that are not there." | OK; consider adding "a symptom of some illnesses" to avoid stigma. |
| 732 | deception | "Lying or trying to mislead someone." | OK. |
| 740 | love | "Strong affection, for example for a partner or your child." | Suggest "...for example for a family member or a partner". |

## Licensing follow-ups found during the review

- **L1 (ODbL 4.2b).** The puzzle JSONs mention "ODbL 1.0" in `source.attribution` but carry no
  license URI. Add `"license": {"name": "ODbL-1.0", "url":
  "https://opendatacommons.org/licenses/odbl/1.0/"}` to `index.json` and to each puzzle
  (`build.py`, `puzzle_json` and the index writer). Until then, the repository-level
  `DATA_LICENSE` is the 4.2d "relevant directory" notice. A `web/public/puzzles/LICENSE.txt`
  would also survive rebuilds (`build.py` only deletes `*.json`).
- **L2 (ODbL 4.3).** `NS_ATTRIBUTION` (`explain.py:37-41`) should include the two URIs, because
  ODbL wants the names hyperlinked or the plain URIs given. Both attributions should say the
  Harvard-Oxford atlas is CC BY-SA 4.0.
- **L3 (ODbL 4.6).** The About page must link to the machine-readable copy
  (`/puzzles/index.json`). The proposed copy in `docs/ABOUT_COPY.md` does this.
- **L4.** `docs/SOURCES.md` cites nilearn 0.14.1, but the pipeline pins 0.13.1. I checked that the
  Harvard-Oxford description's license line is the same at 0.13.1 (SOURCES.md addendum).

## UI copy issues noticed (web/src is owned by another agent, so not edited)

- The current How to Play text in `web/src/app.tsx` says the three views are "from the side, the
  front and the top". The coronal view is drawn as if seen **from behind** (subject's left on the
  viewer's left; `glass.py` uses nilearn's `brain_schematics_back`). Use "from the side, from
  behind and from above". See `docs/ABOUT_COPY.md`.
- Production has no in-app way to delete saved data. "Reset All Local Data" exists only in the dev
  panel. Consider a "Delete my data on this device" button on the About page that calls
  `save.resetAll()`.

---

## Resolution (pipeline rebuild, 2026-12-12)

All fixes below are in pipeline source. The JSONs were regenerated with `uv run ptb-build`;
two consecutive builds are byte-identical, the schedule (dates, terms, clusters, difficulty)
is unchanged, `ptb-calibrate` passes 40/40 (`project_then_threshold`), `ptb-health` reports
0 of 40 failing, `pytest` 101 passed, `pnpm test` 118 passed, ruff check and format are clean.

| Item | Status | How |
|---|---|---|
| T1 "frequently use" | FIXED | `explain.py` `NS_TEMPLATE`: "studies whose abstracts use the term". The module docstring cites the tf-idf >= 0.001 vs min non-zero 0.0114 check (SOURCES.md addendum). |
| T2 comparison hidden | FIXED | "Compared with all other studies in the Neurosynth database, the N published studies ... reported activation more often in some areas." |
| T3 caveats | FIXED | No "(reverse inference)" (FAQ: "a mistake on our part") and no "'do' {term}". NS caveat: "This map shows a statistical association in published studies. It does not mean any of these areas has just one job: many different processes involve the same areas, and a word in an abstract is only a rough guide to what a study was about." The NQ caveat says "a prediction from a model, not a statistical test". The NQ text now says "a model trained on ... 13,459 published studies, predicts where studies about '{term}' and related words tend to report activation". |
| T4 region ranking | FIXED (all 16 NEEDS EDIT rows) | `explain.top_regions` ranks labels by share of the answer cells, pooled over the three views' label grids (`build.make_views` collects them). It excludes White Matter, Ventricle and Unlabeled, plus labels under 3% (`MIN_REGION_SHARE`), and names up to 3. Every row's regions now equal this table's "Suggested replacement" (fear, pain, navigation, disgust, language, reading, olfactory, touch, music, working memory, visual, gambling, emotion, decision making, addiction, autobiographical memory). The optional orders for reward, memory and learning are applied too. With no qualifying region, the text says "none large enough to name" (not triggered in the 40). |
| T5 Unlabeled label | FIXED | `atlas.UNLABELED` = "Unlabeled area (not in the atlas)". It is never named in explainers. `peak.region` falls back to the nearest named grey-matter region within 6 mm, with the new additive field `peak.near: true`. That applies to arithmetic, hunger, disgust, olfactory, swallowing and learning. If no region is within 6 mm, the label is unlabeled (0 cases). The web app's `/^unlabel/i` still matches. **Web follow-up:** show "near <region>" when `peak.near` is true. |
| T6 long names | FIXED in explainer prose | `explain.DISPLAY_NAMES`: "Supplementary Motor Cortex", "Heschl's Gyrus". `regions`, `labels` and `peak.region` keep the official names, so a web alias is still needed for the region display. |
| T7 NQ related words | NOT DONE (optional) | Left for a later pass. Relevant to drawing (37% unlabeled/cerebellum) and trust. |
| Foot peak "Precentral Gyrus" (no side, x = 0) | NOT CHANGED | Cosmetic. The explainer names lateralised regions. |
| sexual | FIXED | Removed from `FAMILIAR_TERMS`. Eligible clusters went from 89 to 88; it was not scheduled, so the 40-day schedule is unchanged. |
| Definitions | FIXED | sadness: "Feeling down or unhappy, or seeing sad faces." love: "...for example for a family member or a partner." hallucinations: "..., a symptom of some illnesses." craving: unchanged; awaits sign-off. |
| self, trust (NEEDS HUMAN REVIEW) | OPEN, still scheduled and flagged | Listed with this review's reasoning in `pipeline/reports/review_list.md` ("Needs human review"), generated from `vocab.HUMAN_REVIEW`. Smoking, alcohol, craving and aggression are listed there for sign-off too. |
| L1 license in JSON | FIXED | `"license": {"data": "ODbL-1.0", "uri": "https://opendatacommons.org/licenses/odbl/1-0/"}` in index.json and every puzzle, plus `index.attribution`. These are additive fields, so `schema_version` stays 1 (documented in `pipeline/SCHEMA.md`). |
| L2 attribution URIs | FIXED | `source.attribution` gives the Neurosynth repo URI, the ODbL URI and the Harvard-Oxford CC BY-SA 4.0 URI. NeuroQuery puzzles add the BSD-3 notice (Copyright (c) 2020 Jérôme Dockès, osf.io/598tj). |
| L3, L4, UI copy | NOT PIPELINE | About page link, nilearn version note, and How to Play / delete-data copy belong to web/docs owners. |
| Fixtures | REGENERATED | `shared/fixtures/scoring.json` differs only by the 6 occurrences of the renamed unlabeled label. Both suites pass. |

### Re-audit of the regenerated 40 explainers

I printed all 40 texts and checked them against the per-view shares. No NEEDS EDIT remains for
region choice: every named region covers at least 3% of the answer cells, and the first one
named is the largest. No text contains "Unlabeled", white matter, "Brain-Stem", "reverse
inference", "lives in" or "'do'". Remaining items are the two human-review puzzles (self,
trust) and the optional T7 and web display alias (T6 for `peak.region`).
