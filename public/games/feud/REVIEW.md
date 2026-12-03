# Review rules: Family Feud screens (public/games/feud)

## The survey board
- Answers flip on the TV one tile at a time, with a sound, when the host taps them (or a typed guess matches). Fail a change that shows answers without the flip.
- Hidden tiles show only their slot number. Phones never show the answer board.
- A strike puts a big boxed X in the middle of the TV, which then slides into the next empty strike box. A missed steal shows the X too.
- The pot is on screen for the whole round. Unguessed answers flip one at a time after the round.

## Face-off and steal
- The face-off shows the two players up, who buzzed first and how fast.
- During a steal the TV says which team is stealing and that it is one guess.

## Fast Money
- The countdown is big on the TV and on the answering phone.
- Player 1's answers are covered while Player 2 plays; Player 1's score stays up.
- The reveal types out each answer, then its points, and the total climbs toward the goal. Reaching the goal is its own moment.

## Phones and host
- Only the host page shows survey answers before they flip, with one-tap answer buttons in Fast Money.
- The player phone says who on the team is up.
- Run `scripts/gallery-feud.mjs` and look at the board, strike and Fast Money screens before and after.
- A visual change lands on the Apple TV (`tv-app/FamilyGameNight/Feud/`) in the same PR, or the PR says why not.
