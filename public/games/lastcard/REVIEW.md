# Review rules: Last Card screens (public/games/lastcard)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** A played card flies to the pile; a draw-two or draw-four hits the target's seat; Skip and Reverse spin the turn ring.
- **Its own look.** The card table look (felt, seats in a circle, turn ring), not the shared top-bar template.
- **A job for watchers.** Every phone shows the Catch button while it can win something, and the TV pulses the seat of anyone on one card.
- **Stakes and an endgame.** One card left changes the seat, the music and the Catch window; the last card played is the win moment.

## Quick wins to build next
- The colour wash on a Wild (TV and every phone).
- Catch window bar on the TV and phones.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/LastCard/`) in the same PR, or the PR says why not.
- `scripts/e2e-lastcard.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
