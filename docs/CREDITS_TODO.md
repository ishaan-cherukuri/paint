# Credits to add to the About page

Status: final wording is in `docs/ABOUT_COPY.md` ("Credits and licenses"), and the full notices
are in `DATA_LICENSE`. Remaining work: put that copy into the About page in `web/src`.

- **Glass-brain outlines**: vector brain schematics from nilearn
  (`nilearn/plotting/glass_brain_files/brain_schematics_{side,back,top}.json`, nilearn 0.13.1),
  converted to our 2 mm grid by `pipeline/paint_pipeline/glass.py` (`uv run ptb-glass`) into
  `web/src/generated/glass.ts`. nilearn is BSD-3-Clause, © The nilearn developers
  (https://nilearn.github.io). The BSD-3 notice must be reproduced with the redistributed
  outline data. Done in `DATA_LICENSE` §4.
- **Fonts** (self-hosted via @fontsource, all SIL Open Font License 1.1). The copyright lines
  below are taken from each package's LICENSE file (docs/SOURCES.md A6):
  - Caveat Brush: Google Inc., 2015
  - Figtree: The Figtree Project Authors, 2022

  Done in `DATA_LICENSE` §5.
- **Harvard-Oxford atlas** (region names): CC BY-SA 4.0. Done in `DATA_LICENSE` §3.
- **Neurosynth** ODbL 4.3 notice, and a link to `/puzzles/index.json` for ODbL 4.6: these must
  appear on the About page and next to every reveal map.
- **Landing-page brain points** (`web/public/brain-points.bin`, from NiMARE's MNI152NLin6Asym 2 mm
  brain mask via TemplateFlow): FSL licence (LicenseRef-FMRIB-FSL, © 2018 The University of
  Oxford, non-commercial). Credited on About ("Landing brain") and in `DATA_LICENSE` §7. Whether the
  licence reaches a derived point sample is not confirmed; see docs/SOURCES.md A8.
