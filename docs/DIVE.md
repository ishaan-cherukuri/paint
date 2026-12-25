# The Daily Dive (Krillion-style format)

The format that replaces the old one-term-a-day game. Background is in `docs/KRILLION_RESEARCH.md`.

## Rules (player-facing)

- **7 prompts a day, the same for everyone.** A prompt is one term plus one brain view (side, front or top).
- **30 seconds per prompt.**
  - Paint where the term lights up, then press **Dive**.
  - When time runs out, whatever is painted is submitted automatically. An empty view scores 0.
- **Each prompt scores 0–100** on that one view (scoring v2, below). An empty view scores 0.
- **Paint levels.** Each stroke raises every brain cell it touches by one level (at most once per stroke), up to 3: light, medium, dark. The eraser sets cells back to 0.
- **The day scores 0–700.** Every point sinks you 0.1 mm into the head, so a perfect 700 = 70 mm, which reaches the deep core.
- **One dive per day. No second chances.**

## Scoring v2

Reference `pipeline/paint_pipeline/scoring.py` (`view_score`), mirrored exactly by `web/src/lib/scoring.ts` and parity-tested with `shared/fixtures/scoring.json`.

1. Paint weight by level: p = 0, 0.6, 0.8, 1.0 for levels 0–3. Paint outside the brain silhouette is ignored.
2. Truth weight from the term's `overlay`: sort the answer cells' overlay values ascending into v (n cells), q1 = v[⌊n/3⌋], q2 = v[⌊2n/3⌋]. An answer cell has t = 1.0 if overlay ≥ q2, 0.8 if ≥ q1, else 0.6. Other cells t = 0.
3. Forgiving halo: the answer dilated twice by a 3×3 square (2 cells, 8-connected), minus the answer, inside the brain. Paint weight there × 0.25.
4. D = 2·Σ(p·t) / (Σp + Σt), 1 if the denominator is 0.
5. points = ⌊100 · clamp((D − 0.10) / 0.60, 0, 1) + 0.5⌋.

Typical points on the published views: the exact answer painted once 98, perfect shading (each answer cell at its truth level) 100, the answer spilled one cell past every edge 81–94 (median 89), the whole brain 0, random blobs about 1 (max 12).

## Flow

1. **Landing** (first visit of the day). Spinning brain, "7 terms · 30 seconds each", and Play.
2. **Prompt k of 7.**
   - At the top: the term and its definition, and the view name.
   - The brush sizes, eraser, undo, redo and clear from today's painting tools.
   - A ring timer, a **Dive** button, and seven progress pips.
   - A depth gauge, a vertical ruler, shows how deep you are so far.
3. **The reveal after each prompt.**
   - The true map over your strokes for that view, using today's reveal renderer.
   - The points (`+62`), the band name and a one-line quip, plus a short explainer line.
   - The depth gauge animates down by the points ÷ 10 mm.
   - Then a **Descend ▼** button.
4. **Results after prompt 7.** This is also what every reload shows after finishing.
   - The total out of 700 and the depth reached, named by the layer it falls in.
   - Seven pips coloured by band, and a row of the seven views with their scores.
   - Each term can be expanded for the full explainer and regions.
   - The share text, the streak, the countdown to the next dive, and links to Stats, About and How to play.

**Order within a dive:** easy to hard (broad, then medium, then rare), like Krillion's descent.

**Reload mid-dive:**
- Finished prompts are saved.
- The current prompt resumes with the time that is left, using a stored deadline. Its strokes are autosaved.
- If the deadline has already passed, the prompt is scored on whatever strokes were saved.

## The descent (theme)

- The yellow paper look stays.
- The depth gauge runs from scalp to the deep brain, through landmarks: scalp → skull → meninges and fluid → cortex (grey matter) → white matter → deep nuclei and thalamus.
- Each landmark carries one short true fact, cited in `docs/SOURCES.md`. A fact with no source is left out.

## Data

- **Calibration is per view.** A (term, view) pair is playable only if that single view passes the gate, scored with v2 points: perfect shading = 100, answer dilated once painted once > 70, whole brain painted once < 25, random blobs painted once < 15.
- **Term files:** the pipeline writes `web/public/terms/<id>.json` for every eligible term. The JSON is the existing puzzle shape without `date` or `number`.
- **Schedule:** the pipeline writes `web/public/dives.json`: `[{date, number, prompts: [{id, view}] × 7}]`.
- **Schedule rules:**
  - 7 distinct terms per day, and no cluster twice in a day.
  - The 3 views are mixed within a day.
  - A (term, view) pair is never repeated.
  - A term is not reused within 3 days.
  - Ordered easy to hard.
  - Deterministic.
