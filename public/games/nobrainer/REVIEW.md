# Review rules: No-Brainer screens (public/games/nobrainer)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** The answer lights up, names drop under the answer they picked, DUH! for the misses.
- **Its own look.** The pink brain look, not the shared top-bar template.
- **A job for watchers.** Phones show who has locked in (never what) while waiting.
- **Stakes and an endgame.** Brain meters always on screen; the final question changes the look and music.

## Quick wins to build next
- Brain drain animation at the reveal.
- Locked-in count with an urgent last 5 seconds.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/NoBrainer/`) in the same PR, or the PR says why not.
- `scripts/e2e-nobrainer.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
