# Review rules: Card Golf screens (public/games/cardgolf)

The TV, player and host pages. Fail a change that adds another static board with the same top bar as the other games, one looping music track for the whole game, and fireworks only at the win.

## The four flat-game checks
- **Per-turn drama.** The drawn card is shown big before it lands; a pair snaps together; the hole-end flip is a reveal, not an instant total.
- **Its own look.** The sunset card backs and golf score card look, not the shared top-bar template.
- **A job for watchers.** Every phone shows the card in play and the discard; the TV makes the next player obvious.
- **Stakes and an endgame.** The score card between holes shows who moved up; the last hole changes the music.

## Quick wins to build next
- Card-by-card hole reveal on the TV.
- Animated score card between holes.

## Every change
- Every action gets sight, sound and motion on the TV: anticipation, the action, the impact. No silent state swaps.
- Music changes with the game: lobby theme, play bed, and a tenser cue for the endgame. Sounds are CC0 with credits, kept in step with the Apple TV copies.
- Show moments play through `public/show.js`; this page does not draw its own headline banners.
- The same change lands on the Apple TV (`tv-app/FamilyGameNight/CardGolf/`) in the same PR, or the PR says why not.
- `scripts/e2e-cardgolf.mjs` passes, and TV screenshots (`SHOT_DIR=<folder> node scripts/e2e-tv.mjs`) were looked at before and after.
