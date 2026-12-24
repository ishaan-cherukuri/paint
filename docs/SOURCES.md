# Paint the Brain: sources, licenses and facts

Researched 2026-12-12. Every claim below has a quote or a close paraphrase and a link to a primary source.
"Verified locally" means I downloaded the official file and inspected it (nibabel 5.5.0, nilearn 0.14.1, Python 3.12, run in a scratch venv).
This is a reading of the license texts. It is not legal advice.

## Verdicts

| Source | License (where stated) | Public static site with derived maps/images | Conditions |
|---|---|---|---|
| Neurosynth data (neurosynth-data repo, v7 files fetched by `nimare.extract.fetch_neurosynth`) | ODbL 1.0 | **ALLOWED WITH CONDITIONS** | (1) Put an ODbL notice next to every public map/image (ODbL 4.3). (2) **Share-alike:** if you publish a derived *database*, such as a JSON/NPY/NIfTI bundle of per-term maps that the site loads, you must license it under ODbL (4.4). You must also offer a machine-readable copy of it or of the changes (4.6). Producing an image from a derivative database counts as "publicly using" that database (4.4c). (3) Keep the license notices intact and include the ODbL URI (4.2). Citing Yarkoni et al. 2011 is customary; I found no clause that requires it. |
| NeuroQuery data (neuroquery_data repo, incl. `data/` fetched by `nimare.extract.fetch_neuroquery`) | BSD-3-Clause | **ALLOWED WITH CONDITIONS** | Reproduce the copyright notice, the 3 conditions and the disclaimer "in the documentation and/or other materials" (for example a Credits/Licenses page). Do not use the copyright holder's name to endorse the app. No share-alike. |
| NeuroQuery pretrained model (OSF file `598tj`, downloaded by `neuroquery.fetch_neuroquery_model`) | BSD-3-Clause (OSF project license, copyright Jérôme Dockès 2020) | **ALLOWED WITH CONDITIONS** | Same as the row above. |
| NeuroQuery eLife paper (text/figures) | CC BY 4.0 | ALLOWED WITH CONDITIONS | Credit the authors and the source (only matters if you reuse paper text or figures). |
| NiMARE (code) | MIT | ALLOWED | Keep the MIT notice if you redistribute the code. Citation is "recommended". |
| nilearn (code) | BSD-3-Clause (LICENSE text) | ALLOWED WITH CONDITIONS | BSD notice if you redistribute. |
| neuroquery (code) | BSD-3-Clause | ALLOWED WITH CONDITIONS | BSD notice if you redistribute. |
| Harvard-Oxford atlas (nilearn `fetch_atlas_harvard_oxford`) | CC BY-SA 4.0 (per FSL license page) | ALLOWED WITH CONDITIONS | Attribution. Adapted material must be shared under CC BY-SA. **Recommended atlas for region names.** |
| AAL3 (nilearn `fetch_atlas_aal`, default `3v2`) | GNU GPL (per GIN/AAL3 user guide); nilearn says "unknown" | UNCLEAR for data use (GPL is a software license) | Avoid, or keep it to internal use. |
| Juelich (FSL) | FSL licence: non-commercial only | ALLOWED WITH CONDITIONS / risky | Non-commercial only. Avoid if the app might ever be monetized. |

**Bottom line:** both datasets allow a public site. Neurosynth's ODbL is the binding constraint. If the site ships precomputed Neurosynth-derived map data (it will, as a static site), (a) show the ODbL notice, (b) license that map bundle under ODbL, and (c) offer it for download. NeuroQuery only needs the BSD notice.

---

## 1. Licenses and terms of use

### 1a. Neurosynth data: ODbL 1.0

- The repository license is ODbL. GitHub's API reports `license: ODbL-1.0` for `neurosynth/neurosynth-data`, and the repo contains `LICENSE.txt`, added 2017-06-04 ("added license info"). <https://github.com/neurosynth/neurosynth-data> · <https://raw.githubusercontent.com/neurosynth/neurosynth-data/master/LICENSE.txt>
- README: "All data are released under the [Open Database License (ODbL)] … this means you can do whatever you want with these data (including sharing, using, adapting, and modifying the data) as long as you attribute any public use, share any derivative database under the same license, and keep any derivative data open." <https://github.com/neurosynth/neurosynth-data/blob/master/README.md>
- The README now also says: "neurosynth-data (DEPRECATED) … THE FILES IN THIS REPOSITORY SHOULD ONLY BE USED FOR REPRODUCING OLD ANALYSES. DO NOT CREATE NEW ANALYSES WITH THIS DATA." It points to NeuroStore releases instead (see Not confirmed). This is a recommendation, not a license term. (same URL)
- NiMARE 0.22.1's `fetch_neurosynth` downloads from a pinned commit: `"https://github.com/neurosynth/neurosynth-data/blob/209c33cd009d0b069398a802198b41b9c488b9b7/"`. `LICENSE.txt` exists at that commit (HTTP 200), and that commit's README carries the same ODbL statement. <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/extract/extract.py> · <https://raw.githubusercontent.com/neurosynth/neurosynth-data/209c33cd009d0b069398a802198b41b9c488b9b7/LICENSE.txt>

Key ODbL clauses (all quoted from `LICENSE.txt` above):

- **Produced Work** (an image is one): "a work (such as an image, audiovisual material, text, or sounds) resulting from using the whole or a Substantial part of the Contents (via a search or other query) from this Database, a Derivative Database…"
- **Derivative Database**: "a database based upon the Database, and includes any translation, adaptation, arrangement, modification, or any other alteration of the Database or of a Substantial part of the Contents."
- **4.3 Notice for Produced Works**: "if you Publicly Use a Produced Work, You must include a notice associated with the Produced Work reasonably calculated to make any Person … aware that Content was obtained from the Database … and that it is available under this License." Example text given: "Contains information from DATABASE NAME, which is made available here under the Open Database License (ODbL)." Both names should be hyperlinks.
- **4.4 Share alike**: "Any Derivative Database that You Publicly Use must be only under the terms of: i. This License; ii. A later version … iii. A compatible license." And 4.4c: "A Derivative Database is Publicly Used and so must comply with Section 4.4. if a Produced Work created from the Derivative Database is Publicly Used."
- **4.5b**: "Using this Database … to create a Produced Work does not create a Derivative Database for purposes of Section 4.4". So images alone do not trigger share-alike.
- **4.6 Access**: "If You Publicly Use a Derivative Database or a Produced Work from a Derivative Database, You must also offer to recipients … a copy in a machine readable form of: a. The entire Derivative Database; or b. A file containing all of the alterations made to the Database…"
- **4.2 Notices** (when conveying the database or a derivative): include the license or its URI, and "Keep intact any copyright or Database Right notices".

**What this means for Paint the Brain:** the maps the site shows are Produced Works and need a 4.3 notice. The precomputed per-term arrays that a static site serves are very likely a Derivative Database: they are an adaptation of a Substantial part of the Contents, and the site makes them downloadable. So license that bundle under ODbL and offer it as a download (4.4, 4.6). ODbL does not restrict commercial use. Suggested footer:
"Contains information from [Neurosynth](https://github.com/neurosynth/neurosynth-data), which is made available here under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1.0/). Derived map data © Paint the Brain, also available under the ODbL: [download]."

### 1b. NeuroQuery data and pretrained model: BSD-3-Clause

- The `neuroquery_data` repo license is BSD-3-Clause (GitHub API `spdx_id: BSD-3-Clause`). LICENSE: "Copyright (c) 2019, jeromedockes … Redistribution and use in source and binary forms, with or without modification, are permitted provided that … 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution. 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission." <https://raw.githubusercontent.com/neuroquery/neuroquery_data/main/LICENSE>
- NiMARE's `fetch_neuroquery` uses the pinned commit `4580f86267fb7c14ac1f601e298cbed898d79f2d/data/`. The LICENSE exists there (HTTP 200). <https://raw.githubusercontent.com/neuroquery/neuroquery_data/4580f86267fb7c14ac1f601e298cbed898d79f2d/LICENSE>
- `neuroquery.fetch_neuroquery_model()` downloads `"neuroquery_model": "https://osf.io/598tj/download"` (source: `_MODEL_URLS` in <https://github.com/neuroquery/neuroquery/blob/main/src/neuroquery/datasets.py>). The OSF API reports that file as `neuroquery_model.zip` in the project "NeuroQuery meta-analysis of neuroimaging studies" (node `5qjpb`), with license `BSD 3-Clause "New"/"Revised" License` and copyright holder "Jérôme Dockès", 2020. <https://api.osf.io/v2/files/598tj/> · <https://api.osf.io/v2/nodes/5qjpb/> · <https://api.osf.io/v2/licenses/563c1cf88c5e4a3877f9e967/>
- The eLife paper says: "All the data that we can share without violating copyright (including word counts of publications) have been shared on https://github.com/neuroquery/ … Everything is readily downloadable without any authorization or login required." It also says: "We do not have the right to share the full text of the articles, but the vocabulary, extracted coordinates, and term occurrence counts for the whole corpus are freely available online." <https://elifesciences.org/articles/53385> (text read via <https://api.elifesciences.org/articles/53385>)
- The paper itself is "distributed under the terms of the Creative Commons Attribution License, which permits unrestricted use and redistribution provided that the original author and source are credited" (eLife API `copyright.license: CC-BY-4.0`).
- Share-alike: **none**. BSD-3 has no copyleft. Derived maps may be redistributed. Attribution: keep the BSD notice in the docs or credits page. Citing Dockès et al. 2020 is customary; no clause requires it.

### 1c. Software

- NiMARE: "MIT License. Copyright (c) 2018 NiMARE developers" <https://raw.githubusercontent.com/neurostuff/NiMARE/main/LICENSE>
- neuroquery: BSD 3-Clause, "Copyright (c) 2019, Jérôme Dockès" <https://raw.githubusercontent.com/neuroquery/neuroquery/main/LICENSE>
- nilearn: the LICENSE text has three BSD clauses ("Copyright (c) The nilearn developers"). PyPI says `BSD-3-Clause`. Note that nilearn's own `CITATION.cff` says `license: BSD-4-Clause`, which contradicts the LICENSE file; the LICENSE file is what governs. <https://raw.githubusercontent.com/nilearn/nilearn/0.14.1/LICENSE> · <https://github.com/nilearn/nilearn/blob/0.14.1/CITATION.cff>
- Neurosynth core code: MIT-style permission text. <https://raw.githubusercontent.com/neurosynth/neurosynth/master/LICENSE>

---

## 2. What the maps mean

### 2a. Neurosynth "uniformity test" vs "association test"

From the Neurosynth FAQ (<https://neurosynth.org/faq/>):

- "**uniformity test map**: z-scores from a one-way ANOVA testing whether the proportion of studies that report activation at a given voxel differs from the rate that would be expected if activations were uniformly distributed throughout gray matter."
- "**association test map**: z-scores from a two-way ANOVA testing for the presence of a non-zero association between term use and voxel activation." The FAQ says "ANOVA" here, but the next point and NiMARE's code show these are chi-square tests.
- "unlike most meta-analysis packages (e.g., ALE or MKDA), z-scores aren't generated through permutation, but using a chi-square test."
- "the association test maps tell you whether activation in a region occurs *more* consistently for studies that mention the current term than for studies that don't … That's important, because it controls for base rate differences between regions."
- Naming: "We renamed the forward and reverse inference maps; they're now referred to as the 'uniformity test' and 'association test' maps, respectively … It was a mistake on our part to have used the forward and reverse inference labels; those labels should properly be reserved for probabilistic maps generated via a Bayesian estimation analysis, rather than for z-scores resulting from frequentist inferential tests."
- Method: "the entire database of coordinates is divided into two sets: those that occur in articles containing the term, and those that don't … we also compute posterior probability maps, which display the likelihood of a given term being used in a study if activation is observed at a particular voxel."
- Site thresholding: "We use a false discovery rate (FDR) criterion of .01". Space: "The images are all nominally in MNI152 2mm space".

So the association map is a z-score for the association between term and activation (the old "reverse inference" map). It is not the posterior P(term|activation) itself. That posterior is a separate probability map.

### 2b. NiMARE `MKDAChi2` output names (v0.22.1)

Source: <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/meta/cbma/mkda.py> · docs <https://nimare.readthedocs.io/en/stable/generated/nimare.meta.cbma.mkda.MKDAChi2.html>

- Renaming (docstring, `versionchanged:: 0.2.1`): "Rename `consistency` to `uniformity` and `specificity` to `association` to match Neurosynth's terminology". So **NiMARE ≥0.2.1 uses `z_desc-association` and `z_desc-uniformity`**. Older versions used `z_desc-specificity` and `z_desc-consistency`.
- Code comments: "pAgF = p(A|F) = probability of activation in a voxel if we know that the feature is present". The posterior is computed as `pFgA = pAgF * pF / pA`.
- Uniformity: "One-way chi-square test for uniformity of activation in each group". `pAgF_z = np.sqrt(pAgF_chi2_vals) * pAgF_sign`, which goes into `"z_desc-uniformity"`.
- Association: a two-way chi-square (`two_way_counts`) between dataset1 and dataset2 counts. `pFgA_z = np.sqrt(pFgA_chi2_vals) * pFgA_sign`, where the sign is `np.sign(pAgF - pAgU)`. This goes into `"z_desc-association"`.
- Full map dict: `z_desc-uniformity`, `z_desc-association`, `chi2_desc-*`, `p_desc-*`, `logp_desc-*`, `prob_desc-A`, `prob_desc-AgF`, `prob_desc-AgU`, `prob_desc-FgA`, and `*_desc-group1/group2`. With `prior` set, it adds `prob_desc-AgF_prior` and `prob_desc-FgA_prior`. The default is `prior=0.5` in `__init__`.
- NiMARE docs use `target_image='z_desc-association'` with `meta_estimator=mkda.MKDAChi2` for Neurosynth-style decoding. <https://nimare.readthedocs.io/en/stable/decoding.html>
- **For the game, use `z_desc-association`** to match the Neurosynth website's "association test" map.

### 2c. NeuroQuery maps

From Dockès et al. 2020 (<https://elifesciences.org/articles/53385>):

- "We propose a new paradigm, focusing on prediction rather than inference. Our multivariate model predicts the spatial distribution of neurological observations, given text describing an experiment, cognitive process, or disease."
- "We emphasize the fact that NeuroQuery is a predictive model. The maps it outputs are predictions of the likelihood of observation brain location (rescaled by their standard deviation). They do not have the same meaning as ALE, MKDA or NeuroSynth maps as they do not show a voxel-level test statistic."
- "NeuroQuery uses an estimate of the voxel-level variance of association …, and reports a map of Z statistics. Note that this variance represents an uncertainty around a prediction … Therefore, the resulting map cannot be thresholded to reject any simple null hypothesis."
- "A NeuroQuery prediction by itself therefore does not support definite conclusions as it does not come with a statistical test."
- Baseline: "NeuroQuery accounts for this varying baseline across the brain by fitting an intercept and reporting only differences from the baseline. While helpful, this is not a formal statistical test of reverse inference."
- Smoothing: training targets are per-study Gaussian KDE maps: "The chosen bandwidth of the Gaussian kernel yields a Full Width at Half Maximum (FWHM) close to 9 mm … For comparison, NeuroSynth uses a hard ball of 10 mm radius." Text is also "semantic[ally] smooth[ed]" with an NMF-derived term-similarity matrix.
- Code: `brain_map` = `transform_to_z_maps` = `X @ coef.T / sqrt(prediction_variance(X))`. It falls back to the raw prediction if the variance cannot be computed (`transform_to_brain_maps`). <https://github.com/neuroquery/neuroquery/blob/main/src/neuroquery/ridge.py> · <https://github.com/neuroquery/neuroquery/blob/main/src/neuroquery/smoothed_regression.py>

For players: a NeuroQuery map is a predicted map of where studies about the term tend to report activity, scaled like a z-score. It is not a significance test. Rank or top-percentile thresholds are more defensible than p-value thresholds. The README's example uses `threshold=3.` purely for display.

---

## 3. MNI152 2 mm grid and masks (verified locally)

| Image | Shape | Affine (diag; origin) | Non-zero voxels | Source |
|---|---|---|---|---|
| NiMARE `get_template("mni152_2mm", mask="brain")`, the default `Dataset` mask | **91×109×91** | (+2, 2, 2); (−90, −126, −72) | 228,483 | `nimare/resources/templates/tpl-MNI152NLin6Asym_res-02_desc-brain_mask.nii.gz` |
| NiMARE `mni152_2mm` T1w | 91×109×91 | same | — | `tpl-MNI152NLin6Asym_res-02_T1w.nii.gz` |
| NiMARE `ale_2mm` brain mask (GingerALE) | 91×109×91 | (**−2**, 2, 2); (+90, −126, −72), i.e. x-flipped array order | 228,483 | `MNI152_2x2x2_brainmask.nii.gz` |
| nilearn `load_mni152_brain_mask()` (default = 1 mm) | 197×233×189 | (1,1,1); (−98, −134, −72) | 1,882,989 | nilearn 0.14.1 |
| nilearn `load_mni152_brain_mask(resolution=2)` | **99×117×95** (not 91×109×91) | (2,2,2); (−98, −134, −72) | 235,375 | nilearn 0.14.1 |
| NeuroQuery model `mask_img.nii.gz` | **46×55×46 (4 mm)** | (4,4,4); (−90, −126, −72) | 28,542 | OSF `598tj` zip (identical to `neuroquery_data/main/neuroquery_model/mask_img.nii.gz`) |

Supporting quotes:
- NiMARE `get_template` docstring: "mni152_2mm: The MNI152NLin6Asym template at 2mm3 resolution, downloaded from TemplateFlow. The shape of this template is 91x109x91 voxels." `Dataset.__init__`: `if mask is None and target is not None: mask = get_template(target, mask="brain")`. <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/utils.py> · <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/dataset.py>
- nilearn `load_mni152_brain_mask`: "This function takes the whole-brain MNI152 T1 template and threshold it" with `threshold=0.2` and `resolution = resolution or 1`. <https://github.com/nilearn/nilearn/blob/0.14.1/nilearn/datasets/struct.py>
- NeuroQuery model README: "p : number of voxels in the brain = 28542 … `mask_img.nii.gz` is a brain mask of the voxels that are taken into account by the machine-learning model." <https://github.com/neuroquery/neuroquery_data/blob/main/neuroquery_model/README.md>

**Implications:**
- The 91×109×91 claim is **confirmed for NiMARE** and **refuted for nilearn's `load_mni152_*`**, which give 99×117×95 at 2 mm.
- NeuroQuery output is 4 mm. Its origin matches NiMARE's 2 mm grid, so each 4 mm voxel centre lands on a 2 mm voxel. Resample with `nilearn.image.resample_to_img(nq_map, nimare_mask)` before comparing.
- Pick one canonical grid (recommended: NiMARE's 91×109×91 `mni152_2mm` mask) and resample everything onto it.

---

## 4. Package versions (PyPI JSON API, 2026-12-12)

| Package | Latest | Released | `requires_python` | Python 3.12? | Source |
|---|---|---|---|---|---|
| nilearn | 0.14.1 | 2026-09-04 | >=3.10 | Yes (classifiers 3.10–3.14) | <https://pypi.org/project/nilearn/> |
| nimare | 0.22.1 | 2026-10-04 | >=3.10 | Yes (3.10–3.14) | <https://pypi.org/project/nimare/> |
| neuroquery | 1.1.0 | 2025-08-23 | >=3.10 | Yes per `requires_python` (no minor-version classifiers; pure Python) | <https://pypi.org/project/neuroquery/> |
| numpy | 2.5.5 | 2026-11-15 | **>=3.12** | Yes (3.12–3.15, cp312 wheels) | <https://pypi.org/project/numpy/> |
| scipy | 1.18.1 | 2026-08-21 | **>=3.12** | Yes (3.12–3.15, cp312 wheels) | <https://pypi.org/project/scipy/> |
| nibabel | 5.5.0 | 2026-11-09 | >=3.11 | Yes (3.11–3.15) | <https://pypi.org/project/nibabel/> |

So Python 3.12 is the minimum that runs the latest numpy and scipy. nilearn 0.14.1 and nibabel 5.5.0 installed and ran on 3.12 in my test.

Key APIs:
- `nimare.extract.fetch_neurosynth(data_dir=None, version="7", overwrite=False, return_type="studyset", target="mni152_2mm", **kwargs)`
  - **Deprecated since 0.22.0**: it "will be removed in NiMARE 1.0.0". It emits a `FutureWarning` and recommends `fetch_neurostore`.
  - The default return is now a **Studyset**. Pass `return_type="dataset"` (also deprecated) or `"files"`.
  - Recommended selector: `fetch_neurosynth(version="7", source="abstract", vocab="terms")`.
  - <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/extract/extract.py>
- `nimare.io.convert_neurosynth_to_dataset(coordinates_file, metadata_file, annotations_files=None, feature_groups=None, target="mni152_2mm")`. `annotations_files` is a dict `{"features": <npz>, "vocabulary": <txt>}`. The docstring says "Dataset output is deprecated and will be removed in NiMARE 1.0.0". The new equivalent is `convert_neurosynth_to_studyset(...)`. <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/io.py>
- `nimare.meta.cbma.mkda.MKDAChi2(kernel_transformer=MKDAKernel, prior=0.5, fwe_null_method="label-permutation", memory=..., memory_level=0, random_state=None, **kwargs)`. Call `.fit(dataset1, dataset2, ...)`, which returns a `MetaResult`, then `.get_map("z_desc-association")`. Dataset inputs are deprecated in favour of Studyset.
- `neuroquery.fetch_neuroquery_model(data_dir=None, model_name="neuroquery_model")` returns the path string. It caches in `$NEUROQUERY_DATA_DIR` or `~/neuroquery_data`.
- `neuroquery.NeuroQueryModel.from_data_dir(path)`:
  - `.transform(docs)` returns `{"brain_map", "z_map" (alias), "raw_tfidf", "smoothed_tfidf"}`, with maps as lists of images.
  - `model(doc)` (`__call__`) returns `brain_map`, `similar_words` (columns `similarity`, `weight_in_brain_map`, `weight_in_query`, `n_documents`), `similar_documents`, `highlighted_text`, `smoothed_tfidf`, `raw_tfidf`, `z_map`.
  - <https://github.com/neuroquery/neuroquery/blob/main/src/neuroquery/encoding.py>

---

## 5. Numbers check

| Claim | Verdict | Evidence |
|---|---|---|
| Neurosynth ~1,334 online terms | **Confirmed** (site); eLife says 1335 | neurosynth.org: "Interactive, downloadable meta-analyses of 1334 terms" <https://neurosynth.org/>. eLife: "3228 terms (1335 are actually used in the NeuroSynth online tool" <https://elifesciences.org/articles/53385> |
| 3,228 terms in raw dataset | **Confirmed** | `data-neurosynth_version-7_vocab-terms_vocabulary.txt` has 3,228 non-empty lines (verified locally). eLife quote above. |
| ~14,371 studies | **Confirmed** | neurosynth.org: "507891 activations reported in 14371 studies". v7 `metadata.tsv.gz` has 14,371 rows (verified locally). eLife: "448255 unique locations for 14371 studies" (July 2019). |
| NeuroQuery vocabulary 7,547 terms | **Confirmed**, with a caveat | eLife: "our vocabulary of 7547 neuroscience terms". The model's `vocabulary.csv` has 7,547 rows (verified locally), and `data-neuroquery_version-1_vocab-neuroquery7547_vocabulary.txt` has 7,547 lines. **Caveat:** 1,239 of those are synonyms mapped to other terms (`vocabulary.csv_voc_mapping_identity.json`), so the regression uses `original_n_features = 6308`, and only 188 terms are selected regressors (`coef` shape (28542, 188)). The model README says "V : vocabulary size = 6308". |
| NeuroQuery number of studies | **13,459** | eLife: "fitted using supervised machine learning on 13459 full-text publications". The model's `corpus_metadata.csv` has 13,459 rows (verified locally). Note: NiMARE's `data-neuroquery_version-1_metadata.tsv.gz` has 13,469 rows. The paper also reports "418772 peak activations coordinates". |

---

## 6. Comparing two study sets (term A not B vs term B not A) in NiMARE

- `MKDAChi2` is a `PairwiseCBMAEstimator`. `fit(dataset1, dataset2, drop_invalid=True, ma_maps1=None, ma_maps2=None, inference_map1=None, inference_map2=None)`: "Fit Estimator to two collections." <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/meta/cbma/base.py>
- The NiMARE CBMA example does `meta = MKDAChi2(kernel__r=10); results = meta.fit(studyset1, studyset2)`. <https://nimare.readthedocs.io/en/stable/auto_examples/02_meta-analyses/01_plot_cbma.html>
- NiMARE's own term-vs-rest pattern (CorrelationDecoder) builds the two sets with `dataset.get_studies_by_label(labels=[feature], label_threshold=self.frequency_threshold)`, then `nonfeature_ids = sorted(list(set(self.inputs_["id"]) - set(feature_ids)))`, then `self.meta_estimator.fit(feature_dset, nonfeature_dset)`. <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/decode/continuous.py>
- For A-not-B vs B-not-A, apply the same set logic: `ids_A = get_studies_by_label("terms_abstract_tfidf__A", 0.001)`, likewise `ids_B`; then `a_only = ids_A - ids_B` and `b_only = ids_B - ids_A`; then `MKDAChi2().fit(dset.slice(a_only), dset.slice(b_only))`. Positive `z_desc-association` means more A-only activation; negative means more B-only. This follows from the code's `pFgA_sign = np.sign(pAgF - pAgU)`. Also: **NOT CONFIRMED** that NiMARE docs explicitly recommend the "A not B" pattern by name (see below).
- NiMARE also offers `nimare.workflows.cbma.ContrastWorkflow(pairwise_estimator="mkdachi2", ...)`. It gates group1 > group2 effects to voxels with a surviving group-1 main effect, and vice versa. Also `PairwiseCBMAWorkflow`, whose default estimator is MKDAChi2. <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/workflows/cbma.py>

---

## 7. Atlas licenses for region names

- **Harvard-Oxford.** nilearn's description says: "License: See https://fsl.fmrib.ox.ac.uk/fsl/docs/#/license?id=fsl-license" (<https://github.com/nilearn/nilearn/blob/0.14.1/nilearn/datasets/description/harvard_oxford.rst>). The FSL license page says: "The Cerebellum and Harvard-Oxford atlases, whilst not being the property of Oxford, are released under the CC BY-SA 4.0 licence" (<https://fsl.fmrib.ox.ac.uk/fsl/docs/license.md>).
- **Juelich, JHU, Striatum, Thalamus (FSL).** "released under the terms of the main FSL licence … These atlases should therefore not be used for commercial purposes" (same FSL page).
- **AAL.** nilearn's description says "License: unknown" (<https://github.com/nilearn/nilearn/blob/0.14.1/nilearn/datasets/description/aal.rst>). nilearn ≥0.13.0 defaults to `version="3v2"` (`nilearn/datasets/atlas.py`). The AAL3 user guide (inside `AAL3v2_for_SPM12.tar.gz` from <https://www.gin.cnrs.fr/en/tools/aal/>) says: "available to the scientific community as copyright freeware under the terms of the GNU General Public License."
- **Other atlases nilearn documents:** Schaefer 2018 "MIT", Yeo 2011 "MIT", Pauli 2017 "CC-By Attribution 4.0 International", DiFuMo "usage is unrestricted for non-commercial research purposes", Talairach "unknown", Destrieux "unknown", ICBM152 2009 template "unknown" (nilearn `datasets/description/*.rst` at tag 0.14.1). Schaefer and Yeo are MIT but name functional networks/parcels (e.g. "Vis", "DorsAttn"), not anatomical structures. Pauli 2017 is subcortical only.
- **Recommendation:** use **Harvard-Oxford** (cortical + subcortical, `cort-maxprob-thr25-2mm` / `sub-maxprob-thr25-2mm`). It is the most permissive full anatomical atlas available: CC BY-SA 4.0 allows public and commercial use with attribution. Credit it as "Harvard-Oxford cortical and subcortical structural atlases (FSL), CC BY-SA 4.0". If you ship a modified atlas image, share it under CC BY-SA. Pauli 2017 (CC BY 4.0) can supplement subcortical labels. nilearn's docs do not state terms themselves; they link to the upstream license or say "unknown".

---

## 8. Citations

- **Neurosynth:** Yarkoni T, Poldrack RA, Nichols TE, Van Essen DC, Wager TD (2011). Large-scale automated synthesis of human functional neuroimaging data. *Nature Methods* 8(8):665–670. doi:10.1038/nmeth.1635. (BibTeX `yarkoni2011large` in <https://github.com/neurostuff/NiMARE/blob/0.22.1/nimare/resources/references.bib>; the Neurosynth FAQ points to "our Nature Methods paper".)
- **NeuroQuery:** Dockès J, Poldrack RA, Primet R, Gözükan H, Yarkoni T, Suchanek F, Thirion B, Varoquaux G (2020). NeuroQuery, comprehensive meta-analysis of human brain mapping. *eLife* 9:e53385. doi:10.7554/eLife.53385. (eLife API: authors, volume 9, elocation e53385, published 2020-03-04.)
- **NiMARE:**
  - README "Citing NiMARE": "we recommend citing the Zenodo DOI associated with the NiMARE version you used, as well as the Aperture Neuro journal article".
  - Paper: Salo T, Yarkoni T, Nichols TE, Poline J-B, Bilgel M, Bottenhorn KL, Jarecka D, Kent JD, Kimbler A, Nielson DM, Oudyk KM, Peraza JA, Pérez A, Reeders PC, Yanes JA, Laird AR (2023). NiMARE: Neuroimaging Meta-Analysis Research Environment. *Aperture Neuro* 3:1–32. doi:10.52294/001c.87681.
  - Version DOIs: <https://zenodo.org/record/6642243>. RRID:SCR_017398.
  - <https://github.com/neurostuff/NiMARE/blob/0.22.1/README.md>
- **nilearn:** `CITATION.cff` says "If you use this software, please cite it as below". The preferred citation is "Nilearn contributors. Nilearn. https://doi.org/10.5281/zenodo.8397156". It also lists the 2014 Frontiers in Neuroinformatics paper, doi:10.3389/fninf.2014.00014. <https://github.com/nilearn/nilearn/blob/0.14.1/CITATION.cff>
- **MKDA method:** the docstring says "originally introduced in `wager2007meta`" (Wager, Lindquist & Kaplan 2007).

---

## Not confirmed

- **neuroquery.org website terms or citation text:** NOT CONFIRMED. The site failed TLS verification ("unable to verify the first certificate") with both curl and WebFetch, so I could not read it. The GitHub repos, OSF license and eLife paper were used instead.
- **Neurosynth explicit "please cite" requirement:** NOT CONFIRMED. The Neurosynth FAQ, homepage and repo READMEs reference the Nature Methods paper, but I found no mandatory citation clause. The only binding attribution is the ODbL 4.3 notice.
- **Whether a precomputed map bundle legally is a "Derivative Database":** NOT CONFIRMED (legal judgement). The conservative reading of ODbL 4.4/4.6 above treats it as one.
- **NiMARE docs explicitly describing "term A not B vs term B not A":** NOT CONFIRMED. Searching NiMARE readthedocs for "MKDAChi2" returned 10 pages; none describes that exact pattern. Section 6 derives it from NiMARE's decoder source and the `fit(dataset1, dataset2)` API.
- **neuroquery 1.1.0 Python 3.12 testing:** only `requires_python>=3.10` is confirmed. The package declares no minor-version classifiers, and I did not run neuroquery on 3.12. (nilearn and nibabel did run on 3.12.)
- **NeuroStore releases** (the newer source that NiMARE and neurosynth-data now recommend): data license NOT CONFIRMED. Checked 2026-12-12; see the addendum, section A3. No data license is stated anywhere I could find, so re-check before switching from the v7 files.
- **"Dec 2026" versions** are as of 2026-12-12 from PyPI's JSON API. Later releases are possible.

---

## Licensing addendum (docs & licensing review, 2026-12-12)

Added for `DATA_LICENSE` and `docs/REVIEW.md`. Each item was fetched or run on 2026-12-12.

### A1. Harvard-Oxford: the nilearn description vs the FSL license (resolved: CC BY-SA 4.0)

- nilearn **0.13.1** (the version pinned in `pipeline/pyproject.toml`; section 7 above cited 0.14.1) has the same line in `nilearn/datasets/description/harvard_oxford.rst`: "License: See https://fsl.fmrib.ox.ac.uk/fsl/docs/#/license?id=fsl-license". nilearn states no license of its own. <https://raw.githubusercontent.com/nilearn/nilearn/0.13.1/nilearn/datasets/description/harvard_oxford.rst>
- That FSL page opens with the main FSL licence ("Most of FSL is covered by a _free for non-commercial purposes_ license"; "You are not permitted under this Licence to use this Software commercially"). This is where the "non-commercial" impression comes from.
- The same page, under "The Standard Space Atlases", says: "The Cerebellum and Harvard-Oxford atlases, whilst not being the property of Oxford, are released under the CC BY-SA 4.0 licence (please see https://creativecommons.org/licenses/by-sa/4.0/ regarding details). For any licencing issues, please contact the relevant primary co-ordinator: ... Harvard-Oxford: steve@fmrib.ox.ac.uk". It goes on: "The JHU, Juelich, Striatum and Thalamus atlases ... are released under the terms of the main FSL licence above ... These atlases should therefore not be used for commercial purposes". <https://fsl.fmrib.ox.ac.uk/fsl/docs/license.md>
- `ptb-download` gets the atlas files from FSL's GitLab repository `fsl/data_atlases` (`pipeline/paint_pipeline/download.py`, `FSL_ATLAS_RAW`). The GitLab API's file listing for that repo contains no LICENSE or README, and the project metadata has `readme_url: null`. So the FSL license page is the only license statement. <https://git.fmrib.ox.ac.uk/api/v4/projects/fsl%2Fdata_atlases/repository/tree?per_page=100>
- The downloaded `HarvardOxford-Cortical.xml` and `HarvardOxford-Subcortical.xml` contain no license or copyright text (checked with grep).
- **Conclusion:** Harvard-Oxford is CC BY-SA 4.0. The non-commercial clause covers the FSL software and the JHU, Juelich, Striatum and Thalamus atlases, not Harvard-Oxford. No change to the verdict in section 7. The nilearn "discrepancy" is only an indirect link to a page that covers several licences.

### A2. ODbL clauses used in DATA_LICENSE (quoted from neurosynth-data `LICENSE.txt`)

- **2.4**: "The individual items of the Contents contained in this Database may be covered by other rights, including copyright ... and this License does not cover any rights (other than Database Rights or in contract) in individual Contents contained in the Database." This is why the Harvard-Oxford label grids can stay CC BY-SA 4.0 inside an ODbL bundle.
- **4.2**: "a. Do so only under the terms of this License ...; b. Include a copy of this License ... or its Uniform Resource Identifier (URI) with the Database or Derivative Database, including both in the Database or Derivative Database and in any relevant documentation; and c. Keep intact any copyright or Database Right notices ... d. If it is not possible to put the required notices in a particular file due to its structure, then You must include the notices in a location (such as a relevant directory) where users would be likely to look for it."
- **4.4d**: "You must not add Contents to Derivative Databases under Section 4.4 a that are incompatible with the rights granted under this License." Whether CC BY-SA 4.0 label contents are "incompatible" is **NOT CONFIRMED** (legal judgement). Both licences allow modification and commercial use with attribution and share-alike.
- **4.6**: the machine-readable copy "must be available ... free of charge if distributed over the internet".
<https://raw.githubusercontent.com/neurosynth/neurosynth-data/master/LICENSE.txt>

### A3. NeuroStore (the replacement that neurosynth-data recommends)

- The neurosynth-data README (re-fetched) still opens with: "neurosynth-data (DEPRECATED) **USE THIS INSTEAD: https://neurostore.org/api/neurostore-studyset-releases/** THE NEUROSTORE RELEASE IS LARGER AND MORE DETAILED; THE FILES IN THIS REPOSITORY SHOULD ONLY BE USED FOR REPRODUCING OLD ANALYSES. DO NOT CREATE NEW ANALYSES WITH THIS DATA." The same README still says "All data are released under the Open Database License (ODbL)". The deprecation is advice; the licence is unchanged. <https://github.com/neurosynth/neurosynth-data/blob/master/README.md>
- `GET https://neurostore.org/api/neurostore-studyset-releases/` returns 9 releases (nightly and monthly, for example `2026-12` with 69,693 studies). Each entry has `version`, `release_type`, `built_at`, `study_count`, `note_count`, `archive_name`, `archive_checksum` and `download_path`. There is **no license field**.
- The NeuroStore code repository `neurostuff/neurostore` is BSD-2-Clause ("Copyright (c) 2025, The NeuroStore Ecosystem"; GitHub API `license.spdx_id: BSD-2-Clause`). That is a **software** licence for the application, not a data licence. <https://github.com/neurostuff/neurostore> · <https://raw.githubusercontent.com/neurostuff/neurostore/master/LICENSE>
- The repo's ADR 0017 says each paper's licence is stored per study and "Whether an abstract or text whose licence does not allow redistribution should be hidden is not decided." <https://github.com/neurostuff/neurostore/blob/master/docs/adr/0017-paper-links-and-licences.md>
- I found no data-licence statement in the release code (`store/backend/neurostore/services/neurostore_studyset_releases.py`) or in `RELEASE_DEPLOYMENT.md`.
- **Conclusion:** the NeuroStore release data licence is **NOT CONFIRMED**. It is not stated as ODbL, and the releases contain material whose per-paper licences vary. Do not switch the game to NeuroStore data without a written licence from the maintainers.

### A4. NeuroQuery OSF licence text

- OSF licence `563c1cf88c5e4a3877f9e967` is the BSD 3-Clause template "Copyright (c) {{year}}, {{copyrightHolders}} All rights reserved ...". Node `5qjpb` has `node_license: {copyright_holders: ["Jérôme Dockès"], year: "2020"}`, which fills in to "Copyright (c) 2020, Jérôme Dockès". The node title currently reads "NeuroQuery" (section 1b called it "NeuroQuery meta-analysis of neuroimaging studies"). <https://api.osf.io/v2/licenses/563c1cf88c5e4a3877f9e967/> · <https://api.osf.io/v2/nodes/5qjpb/>

### A5. nilearn LICENSE at 0.13.1 (glass-brain schematics)

- The text is three-clause BSD, "Copyright (c) The nilearn developers." Clause 3 reads "Neither the name of the University nor the names of its contributors ..." (a leftover from the BSD template; reproduced verbatim in DATA_LICENSE). <https://raw.githubusercontent.com/nilearn/nilearn/0.13.1/LICENSE>

### A6. Font licences (from the installed npm packages' LICENSE files)

Redesign (2026-12-17) replaced Instrument Serif, Hanken Grotesk and IBM Plex Mono with:

- `@fontsource/caveat-brush` 5.3.1: "Copyright 2015 Google Inc. All Rights Reserved.", OFL-1.1 (`package.json` `"license": "OFL-1.1"`). Used only for the title and the day's term.
- `@fontsource-variable/figtree` 5.3.1: "Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree)", OFL-1.1.
- The OFL FAQ link in the LICENSE files is <http://scripts.sil.org/OFL>.

### A8. Landing-page brain points: MNI152NLin6Asym brain mask (checked 2026-12-17)

`web/public/brain-points.bin` (4,000 surface points, written by `uv run ptb-brainpoints`) is sampled from NiMARE 0.22.1's default mask, `nimare/resources/templates/tpl-MNI152NLin6Asym_res-02_desc-brain_mask.nii.gz` (`get_template("mni152_2mm", mask="brain")`; the docstring says it was "downloaded from TemplateFlow").

- TemplateFlow `tpl-MNI152NLin6Asym/template_description.json`: `"Name": "FSL's MNI ICBM 152 non-linear 6th Generation Asymmetric Average Brain Stereotaxic Registration Model"`, `"Authors": ["Janke AL"]`, `"License": "LicenseRef-FMRIB-FSL"`. <https://raw.githubusercontent.com/templateflow/tpl-MNI152NLin6Asym/master/template_description.json>
- TemplateFlow `tpl-MNI152NLin6Asym/LICENSE`: "SPDX-License-Identifier: LicenseRef-FMRIB-FSL", "FMRIB Software Library, Release 6.0 (c) 2018, The University of Oxford". Use is "solely for non-commercial use"; reproduction/transfer without permission is allowed only "without financial return, the conditions of this Licence are imposed upon the receiver of the product, and all original and amended source code is included in any transmitted product." <https://raw.githubusercontent.com/templateflow/tpl-MNI152NLin6Asym/master/LICENSE>
- NiMARE's own MIT LICENSE ("Copyright (c) 2018 NiMARE developers") covers its code; the `resources/templates` folder carries no separate notice. <https://github.com/neurostuff/NiMARE/tree/main/nimare/resources/templates>
- The McConnell Brain Imaging Centre page <https://www.bic.mni.mcgill.ca/ServicesAtlases/ICBM152NLin2009> gives a permissive notice ("Copyright (C) 1993–2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological Institute, McGill University. Permission to use, copy, modify, and distribute ... provided that the above copyright notice appear in all copies") but it applies to the ICBM 2009 templates, **not** to NLin6Asym.
- **Not confirmed:** whether the FSL licence (written for software) governs a coarse point sample derived from the mask image, and whether the MNI's own permissive notice also applies to the 6th-generation template. The FSL licence page (fsl.fmrib.ox.ac.uk/fsl/fslwiki/license.html) returned the FSL landing page, not licence text; <https://nist.mni.mcgill.ca/?p=858> and the template paper (doi:10.1016/j.neuroimage.2012.01.024) were not read.
- What we do: the game is free and non-commercial; About credits the template, FSL/University of Oxford and links the licence; DATA_LICENSE §7 repeats it. If the project ever earns money, or to remove all doubt, regenerate the points from the ICBM 2009c mask (MNI's permissive notice) instead.

### A7. Data checks behind docs/REVIEW.md (run on the local `data/` copies)

- In `data-neurosynth_version-7_vocab-terms_source-abstract_type-tfidf_features.npz` (14,371 × 3,228), the smallest non-zero tf-idf is 0.01143. So the pipeline's `TFIDF_THRESHOLD = 0.001` selects every study whose abstract contains the term at all. Non-zero counts equal the puzzle `n_studies` for arithmetic 96, fear 363, pain 516, happy 225, memory 2,744, self 1,206, foot 83, visual 3,110 and attention 1,831. (The Neurosynth FAQ describes tagging terms "that occur at a high frequency in that article", but with this threshold the rule is in effect "the word occurs".)
- "self": every study with "self referential" (166), "self report" (77) or "self reported" (184) also has non-zero "self". 245 of the 1,206 "self" studies have "self report"/"self reported" but not "self referential".
- "happy": all 75 "happy faces" studies are among the 225 "happy" studies.
- NeuroQuery `similar_words` (`weight_in_brain_map`), local model: drawing = visual 17.0, face 16.4, cerebellum 11.9, parietal 11.0, sma 4.9, motor 2.9; trust = amygdala 6.1, face 2.1, caudate 1.7. The top similar documents for each term are studies of that term, for example "The Neural Basis of Mark Making: A Functional MRI Study of Drawing" and "What motivates repayment? Neural correlates of reciprocity in the Trust Game".

---

## Depth gauge facts (Daily Dive)

Checked 2026-12-23 against the abstracts / pages below. These are the only facts shown on the depth
gauge (`web/src/lib/dive.ts`, `LAYERS`). The gauge depths themselves are a game scale (700 points =
70 mm) with the layers spaced out for legibility; only the facts are claims, not the gauge positions.

- **Scalp, about 7 mm; skull, about 6 mm.** Strangman GE, Zhang Q, Li Z. "Scalp and skull influence on
  near infrared photon propagation in the Colin27 brain template." NeuroImage 85 (2014) 136–149.
  Abstract: "the average scalp thickness was 6.9 ± 3.6 mm (range: 3.6-11.2mm), while the average skull
  thickness was 6.0 ± 1.9 mm (range: 2.5-10.5mm)." <https://doi.org/10.1016/j.neuroimage.2013.04.090>
  (PMID 23660029)
- **Cerebrospinal fluid, 125–150 mL, replenished about every 7.5 hours.** Margetis K et al.
  "Neuroanatomy, Cerebrospinal Fluid." StatPearls (2025). "Production occurs at a rate of approximately
  500 mL per day. Estimates suggest a total volume of 125 to 150 mL in the body at any given time. …
  the total volume may be replenished approximately every 7.5 hours."
  <https://www.ncbi.nlm.nih.gov/books/NBK470578/> (PMID 29262203)
- **Cortex 1–4.5 mm thick, about 2.5 mm on average.** Fischl B, Dale AM. "Measuring the thickness of
  the human cerebral cortex from magnetic resonance images." PNAS 97 (2000) 11050–11055
  (<https://doi.org/10.1073/pnas.200033797>), as recorded by BioNumbers 110098, "Thickness of cerebral
  cortex: ~2.5 (1 - 4.5) mm" <https://bionumbers.hms.harvard.edu/bionumber.aspx?id=110098>. The
  published abstract itself does not state the figure; BioNumbers cites this paper for it.
- **White matter: about 149,000–176,000 km of myelinated fibre at age 20.** Marner L, Nyengaard JR,
  Tang Y, Pakkenberg B. "Marked loss of myelinated nerve fibers in the human brain with age."
  J Comp Neurol 462 (2003) 144–152. Abstract: "Males were found to have a total myelinated fiber length
  of 176,000 km at the age of 20 … the total length in females was 149,000 km at the age of 20."
  <https://doi.org/10.1002/cne.10714> (PMID 12794739)
- **Thalamus relays sensory and motor signals and helps regulate alertness.** Torrico TJ, Munakomi S.
  "Neuroanatomy, Thalamus." StatPearls (2023). "The thalamus is composed of different nuclei that each
  serve a unique role, ranging from relaying sensory and motor signals, as well as regulation of
  consciousness and alertness." <https://www.ncbi.nlm.nih.gov/books/NBK542184/> (PMID 31194341)
