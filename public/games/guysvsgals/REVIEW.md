# Review rules: Guys vs Gals screens (public/games/guysvsgals)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** The trophy slides space by space; a challenge is a showdown moment.
- **Its own look.** The comic book look with the superhero art, not the shared top-bar template.
- **A job for watchers.** Reactions float up the sender's side; the challenge button is clear on the answering side's phones.
- **Stakes and an endgame.** Trophies won are always on screen; match point changes the look and music.

## Quick wins to build next
- Answer clock on TV and phones.
- Crowd swell on the trophy slide.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/GuysVsGals/`) in the same PR, or the PR says why not.
- `scripts/e2e-guysvsgals.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
