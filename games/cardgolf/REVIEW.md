# Review rules: Card Golf rules (games/cardgolf)

Card Golf was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every turn says what happened (drew from deck or discard, replaced or flipped, made a pair) so the TV can stage it.
- **Its own look.** `publicView()` sends the end-of-hole reveal in order, card by card, with the running score.
- **A job for watchers.** While one player moves, the others see the card in hand and the discard they might want next.
- **Stakes and an endgame.** The last hole is marked as final; under par, a pair and the last turn of a hole are moments.

## Quick wins to build next
- End of hole turns the face-down cards over one at a time per player, with the score ticking.
- The leaderboard reshuffles with motion between holes.
- Hole 9 plays as the final hole with its own callout and music.

## Keep
- `Pair!`, `Last turn!`, under par and the final hole only fire when true.
- Columns that cancel glow white, bonus columns glow gold.
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/cardgolf.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`CardGolfState.swift`).
