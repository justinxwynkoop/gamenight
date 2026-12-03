# Review rules: Reversi screens (public/games/reversi)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** The disc goes down, then the trapped discs turn in a wave with a run of clicks. A corner or big flip slams in.
- **Its own look.** Its own board look (felt, discs with weight), not the shared top-bar template.
- **A job for watchers.** The tug-of-war bar gives the couch something to cheer at every move; the waiting phone shows the swing.
- **Stakes and an endgame.** The endgame (10 squares or fewer) changes the bar, the music and the square count.

## Quick wins to build next
- The tug-of-war bar across the board, animated after every flip.
- Empty-squares countdown and a tenser music cue in the endgame.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/Reversi/`) in the same PR, or the PR says why not.
- `scripts/e2e-reversi.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
