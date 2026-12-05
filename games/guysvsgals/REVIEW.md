# Review rules: Guys vs Gals rules (games/guysvsgals)

Guys vs Gals was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every card ends with the trophy moving or the turn changing hands, and the view says which.
- **Its own look.** `publicView()` sends where the trophy came from and went, so the TV can slide it.
- **A job for watchers.** The other side always has a job: a reader judges, and the rest react or challenge.
- **Stakes and an endgame.** Match point is called when one trophy wins; challenges are the gamble.

## Quick wins to build next
- A 20 second answer clock on Our Facts and Our Stuff cards, run from `tick()`.
- The trophy slide plays with a crowd swell toward the side it moves to.

## Keep
- Only the reader's phone (and the host) shows the answer.
- Sides are fixed once the game starts, except: a late joiner picks theirs, anyone can fill a side with nobody left, and the host can move anyone.
- Nobody leaving stops the game: a reader or actor gone for `T.away` hands the card to a teammate (`#seats()`), and `publicView().away` names a side with nobody here.
- Charades are short and broad (four words at most, `test/guysvsgals.test.js` checks), and time running out asks who got it at the buzzer (stage `call`).
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/guysvsgals.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`GuysVsGalsState.swift`).
