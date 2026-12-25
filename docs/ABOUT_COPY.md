# In-app copy: How to Play and About

This is the final text for two pages, `#/how` and `#/about`. Put it into `web/src` as written.
Text in *[brackets]* is a note for the developer, not copy. Facts were checked against
`pipeline/SCHEMA.md`, `pipeline/reports/calibration.md`, `docs/SOURCES.md` and the current
`web/src` code (2026-12-12). If the code changes (keys, storage, shortcuts), update this file too.

---

## Page 1: How to Play

### How to Play

**One brain a day.** Every day there is one new word from brain science, such as *fear* or
*reading*. Everyone gets the same word. A new puzzle unlocks at midnight New York time (Eastern
Time), and you get one try per day.

**Your job:** paint where brain-imaging studies report activity for that word.

#### The three views

You paint on three see-through ("glass") pictures of the same brain. Each picture squashes the
whole brain flat, the way an X-ray does, so a spot deep inside shows up in all three.

- **Side view (sagittal).** The brain seen from the side, with the nose pointing right. The left
  and right halves are stacked on top of each other.
- **Back view (coronal).** The brain seen from behind, so the brain's left side is on your left.
  Front and back are stacked.
- **Top view (axial).** The brain seen from above, with the nose at the top. The brain's left
  side is on your left.

*[Implemented: every screen now calls the coronal view the "back view" (web/src/lib/views.ts).]*

You paint all three views, one after another. Paint outside the brain outline doesn't count.

#### The answer

Scientists combined thousands of published brain-imaging studies into one map for each word.
To make the answer, we look straight through the brain in each view and keep the **strongest 5%**
of the brain's area: about one-twentieth of each picture. Tiny specks smaller than 5 squares are
dropped.

#### Scoring

Each word scores 0 to 100 on its one view. In plain words:

- **Paint over a spot again to make it darker.** One stroke is light, a second stroke over it is
  medium, a third is dark. Going back and forth inside one stroke still counts once.
- **Darker means more sure.** The real map has a hot core and a cooler rim. Dark paint on the
  hottest part scores the most; light paint is a cheaper guess.
- **A little outside is forgiven.** Paint up to 2 squares past the edge of the answer costs only
  a quarter as much as paint further away.
- **Painting everywhere scores 0.** Paint far from the answer counts against you, so more isn't
  safer.

> match = 2 × (your paint × the map's heat, square by square) ÷ (all your paint + all the map's heat)

A match of 0.1 or less scores 0 and a match of 0.7 or more scores 100, with a straight line in
between. An empty view scores 0. The seven words add up to a dive score out of 700.

**What's a good score?** Typical scores on one view (every scheduled word and view is checked):

| If you... | You'd score about |
|---|---|
| paint the whole brain, light or dark | 0 |
| paint random blobs | under 15, usually 0 |
| nail the shape but spill one square past every edge | over 80 |
| paint exactly the answer, one stroke | 98 |
| paint the answer darkest where it's hottest | 100 |

#### Controls

- **One view at a time.** You paint the side view first, then press Next for the back view, then
  Next again for the top view. Next unlocks once the current view has paint. A view you've moved
  past is locked.
- **Mouse, pen or finger:** drag on the view to paint.
- **Brush sizes and eraser.** The three dots pick a small, medium or large brush; the eraser button
  switches to erasing.
- **Undo, Redo, Clear** work on the view you're painting. Clear wipes that view, and Undo brings it
  back.
- Your painting is saved on this device as you go, so you can close the tab and come back the same
  day.

**Keyboard**

| Key | Does |
|---|---|
| Tab | Move between the tools and the view |
| Arrow keys | Move the cursor 1 square |
| Shift + arrow keys | Move the cursor 4 squares |
| Space or Enter (hold) | Paint; keep holding and use the arrows to paint a line |
| E | Switch between eraser and brush |
| B | Brush |
| [ and ] | Smaller and bigger brush (three sizes) |
| Ctrl/⌘ + Z | Undo |
| Shift + Ctrl/⌘ + Z (or Ctrl/⌘ + Y) | Redo |
| Esc | Leave the view |

On the top view, the Next button becomes **Submit**. Press it when you're happy. After that, you'll see the real map and how your painting
compared. Come back tomorrow to keep your streak going.

---

## Page 2: About, Data and Privacy

### About

Paint the Brain is a free daily game about where things happen in the brain, or more exactly,
where brain-imaging studies *report* activity. It was made by a high-school student as a learning
project. It is not affiliated with or endorsed by Neurosynth, NeuroQuery, FSL or nilearn.

### Where the maps come from

Each puzzle's map comes from one of two open research projects. The puzzle tells you which one.

**Neurosynth** gathers brain coordinates from more than 14,000 published brain-imaging studies.
For today's word, it splits the studies into two groups: those whose abstract (the short
summary) uses the word, and all the others. It then tests, at every point in the brain, whether
activity was reported more often in the first group. The map shows how strong that difference is
(a "z-score"). Neurosynth calls this an *association test* map.

**NeuroQuery** is a computer model trained on 13,459 neuroscience papers. Given a word, it
*predicts* where studies that mention that word tend to report activity. Its map is a prediction
built partly from related words. Its authors stress that it is not a statistical test.

### Please read this before you draw conclusions

- **A map is not a job description.** If an area lights up for "fear", that doesn't mean the area
  *is* the fear center, or that it only does fear. Most brain areas take part in many different
  tasks. Working backward from "this area was active" to "so the person felt fear" is called
  *reverse inference*, and it is risky. These maps make some of those guesses a bit safer than a
  single study does, but they can't prove what an area does.
- **Words are rough labels.** The maps are built from the words in papers, not from what each
  study actually measured. A paper can say "pain" about hurt feelings, or "self" in "self-report
  questionnaire".
- **Published studies aren't the whole truth.** The maps reflect what researchers chose to study
  and report.
- **This is a game, not medical advice.** Nothing here can tell you anything about your own brain
  or health. If you're worried about your health, talk to a doctor or a trusted adult.

### Credits and licenses

*[Developer: show the Neurosynth notice below on this page **and** next to every revealed map,
with both names as links. This is ODbL clause 4.3.]*

**Neurosynth.** Contains information from [Neurosynth](https://github.com/neurosynth/neurosynth-data),
which is made available here under the
[Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1.0/).
Yarkoni T, Poldrack RA, Nichols TE, Van Essen DC, Wager TD (2011). Large-scale automated synthesis
of human functional neuroimaging data. *Nature Methods* 8(8):665–670. doi:10.1038/nmeth.1635

**NeuroQuery.** Some puzzles use the NeuroQuery model, Copyright (c) 2020, Jérôme Dockès, released
under the BSD 3-Clause License (full notice below). Dockès J, Poldrack RA, Primet R, Gözükan H,
Yarkoni T, Suchanek F, Thirion B, Varoquaux G (2020). NeuroQuery, comprehensive meta-analysis of
human brain mapping. *eLife* 9:e53385. doi:10.7554/eLife.53385

**Brain region names.** From the Harvard-Oxford cortical and subcortical structural atlases
(Harvard Center for Morphometric Analysis; distributed with FSL, University of Oxford), licensed
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). We split the cortical
labels into left and right and flattened them to match each view. The atlas doesn't cover the
cerebellum or some boundary areas, so those show as unlabeled.

**Brain outlines.** The glass-brain drawings are adapted from
[nilearn](https://nilearn.github.io), Copyright (c) The nilearn developers, BSD 3-Clause License
(full notice below).

**Built with** NiMARE (Salo et al. 2023, *Aperture Neuro* 3:1–32, doi:10.52294/001c.87681),
nilearn, NumPy, SciPy and nibabel, and with Preact and Vite for the site.

**Landing brain.** The turning brain on the first screen is a sample of surface points from the
2 mm brain mask of FSL's MNI ICBM 152 non-linear 6th generation template (MNI152NLin6Asym; Janke
AL), as distributed with NiMARE via TemplateFlow. FMRIB Software Library, © 2018 The University of
Oxford, used under the [FSL licence](https://raw.githubusercontent.com/templateflow/tpl-MNI152NLin6Asym/master/LICENSE)
(non-commercial use).

**Fonts.** Caveat Brush (© 2015 Google Inc.) and Figtree (© 2022 The Figtree Project Authors),
both under the SIL Open Font License 1.1.

**The puzzle data is open.** Our puzzle files are a database made from Neurosynth, so they are
shared under the same license, the ODbL 1.0. Download them here:
[puzzles/index.json](puzzles/index.json) lists every puzzle, and each day's file is at
`puzzles/YYYY-MM-DD.json`. *[Developer: link with `import.meta.env.BASE_URL + 'puzzles/index.json'`.
This link is how we meet ODbL clause 4.6.]* The game's code is MIT-licensed.

*[Developer: below the credits, put a collapsible "Full license notices" section with the two
BSD-3 notices (NeuroQuery and nilearn), copied verbatim from `DATA_LICENSE` sections 2 and 4.]*

### Privacy

**Short version:** no accounts, no cookies, no ads, no analytics, no tracking. Your results never
leave your device unless you share them yourself.

**What the site downloads.** Only its own files, from the same website: the page, its code,
styles and fonts, the puzzle list (`puzzles/index.json`) and today's puzzle
(`puzzles/YYYY-MM-DD.json`). It doesn't contact any other server. The fonts are stored with the
site, not loaded from a font service.

**What is saved on your device.** The game uses your browser's local storage (not cookies). Every
key starts with `ptb:v1:`:

| Key | What it holds | When it's removed |
|---|---|---|
| `ptb:v1:progress:YYYY-MM-DD` | Your unfinished painting for that day, as three compact grids (one per view), and which view you're on | When you submit |
| `ptb:v1:history` | For each day you played: puzzle number, the word, your total score, your score for each view, the painting you submitted, and the time you submitted | Only when you clear it |
| `ptb:v1:landing` | The date you last saw the start screen, so it shows once a day | Only when you clear it |

Your streak and stats are worked out from `ptb:v1:history`; they aren't stored separately. If
your browser blocks storage (some private modes), the game still works, but forgets everything
when you close the tab.

**Sharing.** The Share button only builds a short text: puzzle number, word, score, streak and
colored squares for each view's score. It never includes where you painted. Depending on your
device, the text is copied to your clipboard or put in your device's share menu, and it goes
nowhere unless you paste or send it.

**Deleting your data.** Use the button below to delete everything this game saved on this device.
You can also clear the site data (sometimes called "cookies and site data") for this site in your
browser's settings. Either way removes every `ptb:v1:` key, including your history and streak.

*[Implemented: a "Clear My Data…" button with an in-page two-step confirmation ("Are you sure?
This deletes your streak and history on this device. It can't be undone." → Delete My Data /
Cancel). It calls `save.deleteAll()`, which removes only `ptb:v1:*` keys. Above it, the page shows
what this device holds now ("N saved results · N unfinished paintings").]*

### Who made this

Paint the Brain was made by Ishaan Cherukuri, a high-school student, for fun and for learning.
It's not a scientific or medical tool. If you spot a mistake in a definition or explanation,
please say so. Getting the science right matters more than the game.

---

## Network and storage audit (for developers, not copy)

Checked on 2026-12-12 by grepping all of `web/src` (non-test files), `web/index.html` and
`web/vite.config.ts`, and the production bundle from `pnpm build`:

- **Network:** the only `fetch` calls are `fetch(BASE + 'puzzles/index.json')` and
  `fetch(BASE + 'puzzles/<date>.json')` in `web/src/app.tsx`. The two dynamic `import()` calls
  (`./dev/DevPanel.tsx`, used only when `import.meta.env.DEV`, and `../generated/glass.ts`) load
  the site's own chunks. There are no `XMLHttpRequest`, `sendBeacon`, `WebSocket` or
  `EventSource` calls, no `<script>` or `<link>` to another origin in `index.html`, no cookies,
  and no `sessionStorage` or `indexedDB`. Fonts are bundled from `@fontsource` packages.
  The only `http(s)://` strings in `dist/assets/*.js` are the XML namespace identifiers for SVG,
  XHTML and MathML, which are not requests. The SVG `xmlns` in `styles.css` is part of an inline
  `data:` URI.
- **Storage:** `web/src/lib/storage.ts` is the only module that touches `localStorage`, with
  prefix `ptb:v1:`. `web/src/lib/save.ts` writes exactly two kinds of key, `progress:<date>` and
  `history` (fields: `number`, `term`, `score`, `views`, `painting`, `submittedAt`).
- **Clipboard and share sheet:** `web/src/reveal/Reveal.tsx` calls `navigator.clipboard.writeText`
  or `navigator.share({ text })` with the text from `buildShareText` (`web/src/lib/share.ts`),
  only after the user clicks.
- **Dev only:** the `?date=YYYY-MM-DD` override (`getActiveDate`, honoured only when
  `import.meta.env.DEV`) and the dev panel ("Reset This Date", "Reset All Local Data") are not in
  production builds. Production deletion is the About page's "Clear My Data…" (`save.deleteAll()`).
