# Making Paint the Brain more fun: idea bank

Method: `brainstorm-ideas-existing` (ideas from a PM, a designer and an engineer, then a top 5)
plus `product-brainstorming` techniques (borrowing from other games, inversion). Written 2026-12-13.

## The problem

Today a session is one prompt and one painting: about 2 minutes, then nothing to do until
midnight. There is no reason to stay, no second try, and no sense of getting better.
Constraints for every idea: static site, no accounts or backend, safe for minors, and
scientifically honest (no "region X does Y").

**Inversion:** how would we make it *less* fun? One try, no feedback until the end, nothing
learned carries over, every day feels the same, nothing to do after submitting. Reversing
each of those gives the five themes below.

## All ideas

### PM view (habit, retention, reason to come back)
1. **Daily Trio**: three prompts a day with rising difficulty (broad → medium → rare), each
   scored, plus a combined daily score. It triples the playtime and keeps the single shared puzzle.
2. **Practice / Endless mode**: unlimited extra puzzles from the pool that don't count
   toward the streak. It turns "come back tomorrow" into "one more".
3. **Brain Atlas collection**: each region you hit well (for example 50% of its answer
   cells) gets "discovered" on a personal atlas you fill in over weeks. It gives long-term
   progress and teaches anatomy.
4. **Achievements**: local badges (first Bullseye, 7-day streak, "found the amygdala",
   played all three difficulty tiers).
5. **Friend challenge link**: your painting is encoded in the URL hash. A friend who has
   already played opens it and sees your paint next to theirs. No backend.

### Designer view (feel, delight, feedback)
6. **Three tries with warmer/colder** (Wordle-style): paint, get per-view "warmer/colder"
   bars without seeing the map, adjust, up to 3 attempts. Each try is a reason to keep going.
7. **Hint ladder**: spend a hint ("show the peak's view", "name one region", "reveal the
   axial view") and lose some of your best possible score. Gives stuck players a path.
8. **Juicier reveal**: sound (off by default), a slow-motion "scan" sweep, a per-view
   "hit" burst, and a streak flame that grows.
9. **"Looks like…" cards after the reveal**: other terms whose maps overlap this one (from
   the cluster data), e.g. "fear's map also resembles: threat, anxiety". Curiosity hook
   plus honest science (one map, many words).
10. **Speed bonus / Blitz**: a 60-second round of quick-fire mini prompts.

### Engineer view (what our data makes possible cheaply)
11. **Reverse mode** (already v2 #1 in the README): show a true map and pick the term from 4
    choices. Wrong answers come from *different* Dice clusters, so the question is fair. We
    already have about 1,369 term maps, so there is plenty of content.
12. **Connections-style "Network Sort"**: 16 terms, sort them into 4 groups whose maps
    overlap. Built straight from the Dice clustering, so the game teaches that brain
    networks are shared.
13. **Which map is which?**: two maps and two terms (e.g. "faces" vs "places"). Drag each
    label onto a map. A friendly way into contrasts.
14. **Bigger content pool**: precompute NeuroQuery maps for a few hundred extra
    well-known words offline. NeuroQuery can map nearly any text, but each map
    still has to pass the calibration gate.
15. **Difficulty setting**: Easy shows the peak region as a hint and uses coarser cells;
    Hard hides the region names until the reveal.

## Top 5 (ranked)

| # | Idea | Why it wins | Effort | Assumptions to test |
|---|------|-------------|--------|---------------------|
| 1 | **Three tries with warmer/colder** (6) | Turns one shot into a short puzzle loop, the core Wordle feel; reuses the existing scorer | S–M | Feedback must not leak the answer: per-view score bands only, never locations. Is 3 the right number? |
| 2 | **Daily Trio** (1) | Triples session length, keeps "everyone gets the same puzzle", uses the existing difficulty tiers | M (pipeline schedules 3/day; we have 88 good clusters, so ~29 days at 3/day unless the pool grows, see #14) | Do players finish all three, or quit after one? |
| 3 | **Reverse mode, quick 5-round runs** (11) | Very fast rounds, lots of replay, almost no new data work, teaches map literacy | M | 4-choice options must be clearly different (distractors from different clusters). Is it fun without painting? |
| 4 | **Brain Atlas collection** (3) | Long-term goal that teaches anatomy; local only | M | Is "discovering" regions motivating? Region naming has to stay accurate (we exclude unlabeled and white matter) |
| 5 | **"Looks like…" cards plus Network Sort later** (9 → 12) | Cheapest curiosity hook now (data exists), with a full Connections-style mode later | S now, L later | Do players click through? Do they reach the "shared networks" lesson? |

**Suggested order:** #1 (biggest change in feel for least work) → #5 cards (tiny) → #3 →
#2 (needs a bigger pool, so do #14 alongside) → #4.

**Kept out on purpose:** global leaderboards and multiplayer (need a backend or accounts;
out of scope and riskier for minors), timed pressure as the default mode (hurts accessibility),
and anything that implies "region = function".
