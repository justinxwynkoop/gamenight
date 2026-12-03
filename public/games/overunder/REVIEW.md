# Review rules: Over Under screens (public/games/overunder)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** The meter counts up to the real number with a drumroll on a split room, then stamps MORE or LESS.
- **Its own look.** Its own look, not the shared top-bar template.
- **A job for watchers.** Phones show the lock-in and the room's split once they have locked.
- **Stakes and an endgame.** Double down and the Bullseye each change the look and music.

## Quick wins to build next
- Split bar on the TV during the clock.
- Slowing count-up near the line.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/OverUnder/`) in the same PR, or the PR says why not.
- `scripts/e2e-overunder.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
