# Review rules: Connect Four screens (public/games/connectfour)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** The disc hovers, falls and bounces with a sound; a block or double threat slams in; the winning four glow before the fireworks.
- **Its own look.** Its own board and colours, not the shared top-bar template. The board fills the screen and the two players sit at its sides.
- **A job for watchers.** The waiting phone shows the threat it faces and the mover's clock. The TV makes the hovered column obvious from the couch.
- **Stakes and an endgame.** The series score is always on screen; match point changes the look and the music.

## Quick wins to build next
- A move clock ring on the mover's side, urgent in the last 5 seconds.
- Series score pips (first to 3) and a match point state for the TV and both phones.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/ConnectFour/`) in the same PR, or the PR says why not.
- `scripts/e2e-connectfour.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
