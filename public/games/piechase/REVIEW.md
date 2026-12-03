# Review rules: Pie Chase screens (public/games/piechase)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** The die rolls, the token walks space by space, the question card flips up.
- **Its own look.** The midnight bake-off look (pie-tin board, recipe cards), not the shared top-bar template.
- **A job for watchers.** Watching phones show the call-it buttons while a question is up.
- **Stakes and an endgame.** Every player's pie is on screen; a full pie changes the board and music.

## Quick wins to build next
- Call-it buttons on watching phones and the results on the TV.
- Full-screen wedge fill.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/PieChase/`) in the same PR, or the PR says why not.
- `scripts/e2e-piechase.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
