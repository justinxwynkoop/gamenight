# Review rules: Jeopardy rules (games/jeopardy)

Jeopardy works because it plays like the show. A change must keep every one of these.

## Show beats
- Every clue goes through its beats in order: round intro, pick, reading (buzzers shut), buzzers open, buzz, answer, ruling, back to the board. Fail a change that skips or merges a beat.
- A right answer goes straight back to the board, hosted or not, Daily Doubles included. No answer screen after a right answer.
- Daily Double: "X bets $N" is its own beat before the clue. Final Jeopardy reveals one player at a time, correct answer last, then the champion.

## Buzzer
- Buzzes are judged by the TV's clock (clock-synced stamps), never by arrival order alone.
- Pressing before the buzzers open locks that player out for 250 ms (`earlyPenalty: 250`). Fail any change to that number, or a change that lets an early press through.
- With a host connected, buzzers never open on their own and there is no clock while reading or during a Daily Double bet. Only the host opens them. A rebuzz after a Wrong opens at once.

## Hosted play
- With a host, players never get an answer box or bet buttons in rounds 1 and 2: they answer out loud, the host judges and types the bet. Only Final Jeopardy is typed.

## Content
- No video clues in shipped packs. Picture and sound clues are fine.
- A TV never repeats a clue it has already played (history kept per TV).

## Tests
- A rules change adds or updates a case in `test/jeopardy.test.js`.
- A flow change passes `scripts/e2e-jeopardy-flow.mjs`, hosted and unhosted.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule.
