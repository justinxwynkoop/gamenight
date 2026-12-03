# Review rules: Spy Night rules (games/spynight)

Spy Night was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every pick, vote and mission result is its own beat; the mission cards flip one at a time before the result.
- **Its own look.** `publicView()` sends the votes so they can be revealed one by one, never the roles while the game runs.
- **A job for watchers.** Everyone has a job every round: the leader picks, everyone votes, the team plays cards.
- **Stakes and an endgame.** Four rejected teams in a row is `Last chance!`; the last mission is the final round.

## Quick wins to build next
- A 60 second pick timer for the leader and a 30 second vote timer, run from `tick()`. Time out: the existing away rules apply (next leader, vote counts as Reject).
- Votes turn over one at a time, like the mission cards.

## Keep
- Roles never appear on the TV or host page while the game runs.
- Away phones: vote counts as Reject and card as Success after about 12 seconds.
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/spynight.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`SpyNightState.swift`).
