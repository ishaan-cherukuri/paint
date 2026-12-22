# Krillion research (2026-12-21)

How krillion.io works, what its spin-offs change, and what a Paint the Brain variant could borrow.

Sources:
- I played Dive #159 on krillion.io in a headless browser.
- The FAQ at krillion.io/faq.
- The packs page at krillion.io/packs.
- Third-party pages; their claims are marked *(3rd-party)*.

## The core loop (seen on krillion.io)

**The rules on the How to play card, verbatim:**
- "7 PROMPTS A DAY. SAME FOR EVERYONE."
- "25 SECONDS TO NAME ONE THING."
- "RARE ANSWERS SCORE BIG. OBVIOUS ONES FLOAT."
- "THE PICK THAT FEELS CLEVER? THE SCHOOL THOUGHT OF IT TOO."
- "EVERY POINT SINKS YOU 10 METRES. 700 IS THE TRENCH."
- "ONE DIVE PER DAY. NO SECOND CHANCES."

**One prompt:**
- An open prompt ("Name something you pick up by its handle") on a pixel-art card.
- A typed answer box, a ring timer counting down from 25, and a DIVE button.
- A wrong or unknown answer costs nothing: it shows `"water": no echo. try again`, and you keep guessing until the timer runs out.

**The reveal after each prompt:**
- A big verdict line, the answer, the points, and a one-line quip.
- When nothing landed, it shows "NOTHING LANDED · +0 PTS · never made it onto the reef."
- Then a DESCEND ▼ button leads to the next prompt.

**Rarity scoring:**
- Up to 100 points per prompt, so 700 is a perfect day.
- *(3rd-party)* The tiers run from "Schooler" (30) up to "One in a Krillion" (100). "Deep cuts" is the tier just below the top.
- The FAQ says rarity comes from a word-familiarity database, with LLM help and a manual pass for prompts that can't be scored mechanically.

**The "Krillion" answer:**
- Each prompt has one gem answer. It is picked for being fun to land, not only for being the rarest: "something at least a few of you actually get."

**The "Too Clever" trap:**
- "The go-to 'obscure' pick that isn't actually that obscure." It gets a callout instead of the points the player expected.

**Score as depth:**
- The page is one long ocean that the camera sinks through, with a depth ruler on the right.
- Real facts are pinned at each depth: "deepest scuba dive ever — 332m", "THE MIDNIGHT ZONE", "the Titanic rests here — 3,800m", and finally "the trench floor — a perfect dive ends here".

**HUD:**
- DEPTH (m) on the left, SCORE on the right.
- 7 progress pips in the centre; earlier pips are coloured by how well you did.
- Menu and sound buttons. A boat and a krill mascot ("blub!").

**Look:**
- Pixel font, a pale sky fading into deep navy water, and a scanline texture.
- Pink is the accent and cyan is used for the numbers.

## Around the daily

**Paid modes:**
- Archive of past dives and Unlimited (classic): a one-time $5 unlock that also removes ads.
- Ads come from Mediavine.

**Themed packs:** 30 prompts each, each with its own journey metaphor in place of depth.
- Words & Language: "fill the notebook, word by word".
- At the Movies: "a night drive down the boulevard".
- Sports: "court to podium".
- Geography: "around the world in seven answers".
- Music is coming soon.

**Puffer Party:**
- A multiplayer hot-potato game; about 10k were playing when I checked.
- The hidden fuse lasts 10–30 s, and the timer goes back to 8 s if it is passed with less left.
- Popping costs a life, and rare answers fill a meter that earns an extra life *(3rd-party)*.

**Social:** a friends list with a friends-only leaderboard, and accounts linked to Google.

**Built by one person** ("kp"), who has a subreddit.

## How the spin-offs change it *(3rd-party)*

Nearly every variant keeps the same shell: 7 prompts, a 20–35 s timer, rarity points and a daily reset. They swap the theme and the journey metaphor.

| Variant | Theme | The "journey" |
|---|---|---|
| Fortillion | Fortnite | Battle Bus drops 100 m per correct answer, 35 s |
| Minellion / Minecraft Krillion | Minecraft | Dig 128 blocks / down to Y −64 |
| PokeKrillion | Pokémon | Dive 7,000 m |
| Cosmillion | Space | Six ranks, +10 to +100, top rank "One in a Galaxy" |
| Unkrillion | Reverse | Shown an answer, write the rarest true prompt for it (60 s) |
| Noillirk / Crowdict | Opposite | The most common answer wins |
| Farflung | Geography | Pin the country on a map |

The lesson: a variant is the same tense 7-shot daily with your own subject and your own "descent".

## What made it spread

- It is short: 7 prompts in under 3 minutes.
- Every prompt ends in a reveal of its own, so there are seven small hits rather than one.
- The result is one number (out of 700) with a vivid image ("I hit the Titanic").
- Wrong guesses are free inside the timer, so it is tense but never punishing.
- The gem answer and the "Too Clever" trap make people talk about what they typed.
- There is a strong single world (the ocean), and the depth facts teach you something as you sink.

## Ideas for Paint the Brain

- The brain has a real "descent": scalp → skull → cortex → white matter → deep nuclei → brainstem.
- That gives depth facts the same way Krillion uses the ocean. Each fact needs a source in SOURCES.md before it ships.
- Neurosynth has 3,228 terms, each with a study count. That gives a ready rarity measure for a typed-answer mode, such as "name a term that lights up this region", where rarer valid terms score more.
- 7 painting prompts a day needs about 7× the puzzle pool. There are 40 puzzles today, from 88 recognisable clusters. The pipeline would need to build more terms (or reuse terms across views) before a daily-7 format is sustainable.
