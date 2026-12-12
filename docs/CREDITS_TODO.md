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
  - Instrument Serif: The Instrument Serif Project Authors, 2022
  - Hanken Grotesk: The Hanken Grotesk Project Authors, 2021
  - IBM Plex Mono: IBM Corp., 2017

  Done in `DATA_LICENSE` §5.
- **Harvard-Oxford atlas** (region names): CC BY-SA 4.0. Done in `DATA_LICENSE` §3.
- **Neurosynth** ODbL 4.3 notice, and a link to `/puzzles/index.json` for ODbL 4.6: these must
  appear on the About page and next to every reveal map.
