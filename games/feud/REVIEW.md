# Review rules: Family Feud rules (games/feud)

Feud works because every round has the same proven shape. A change must keep it.

## Round shape
- Face-off: one player from each team, only those two phones can buzz, buzz times kept to the thousandth. Top answer wins outright; otherwise the other player answers and the better answer wins. Both miss: the next players in line, buzzing team first, until someone hits the board.
- Play or pass: the face-off winners choose, from any phone on that team.
- Strikes: three strikes hand the other team one steal guess. A good steal takes the whole pot; a miss leaves it with the first team. A typed guess already on the board is not a strike.
- Points are banked only when the round ends. Rounds 4 and 5 are double and triple when `multipliers` is on.
- Sudden death (when on): a face-off worth 5x, or 10x when 5x is not enough, until a team reaches the target.
- No table talk in the face-off or Fast Money. Teams are fixed once the game starts.
- Undo takes back the last reveal, strike or choice, points included.

## Fast Money
- The team ahead is crowned before Fast Money. Fast Money is the bonus and cannot change the winner, except on a tie, where it is the tiebreaker.
- Two players, a countdown each (`fastMoneySeconds1` 40, `fastMoneySeconds2` 45 by default). With a host, the host starts Player 2's clock.
- Player 2 cannot repeat Player 1's answer: it is turned away with the buzzer and a try again.
- Reveals go one answer at a time, then its points. Reaching `fastMoneyGoal` (200) wins on the spot.
- Answers and points can be edited at any time, even after the game; score and winner follow.

## Tests
- A rules change adds or updates a case in `test/feud.test.js` (and `test/survey.test.js` for matching).
- Host flow changes pass `scripts/e2e-feud-host.mjs`.
