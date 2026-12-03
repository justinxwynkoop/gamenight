# Review rules: Spy Night screens (public/games/spynight)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** The heartbeat under the card flip, a thud for each Fail, then the result lands.
- **Its own look.** Its noir look, not the shared top-bar template.
- **A job for watchers.** Phones show the timer and the voting record to argue over.
- **Stakes and an endgame.** The mission track and reject track are always on screen; the last chance changes the music.

## Quick wins to build next
- Pick and vote clocks on the TV and phones, urgent in the last 10 seconds.
- Recorded CC0 effects in place of the synthesized ones.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/SpyNight/`) in the same PR, or the PR says why not.
- `scripts/e2e-spynight.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
