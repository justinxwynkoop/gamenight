# Review rules: Singo Night rules (games/singo)

Singo works because the content is the fun: songs everyone knows. The rules stay out of the way of the music.

## Content first
- Cards are dealt only from songs in the round's playlist, sent by the Apple TV in `deal`. Fail any change that fills a card with placeholders or songs that will not play.
- A song counts only from the moment its music starts (`call`). A SINGO claim is checked against songs that have actually played, never just against what a player marked.
- Card size follows the song count (`cardSize`): 5 x 5 with a free middle needs 24 songs, 4 x 4 needs 16, 3 x 3 needs 9. Never deal a card bigger than the playlist can fill.

## Fair claims
- A false claim never ends the round. Its answer to that player says what is missing (songs not played yet, or no full line).
- One win per player per round; a second claim by a winner returns the first win (`again`), not a new one. Others keep playing for their own line.
- Marks are the player's own: nothing marks a card for them.
- `endRound` keeps the cards up until the next `deal`.

## Out of scope here
- Picking songs, playing clips and reveals belong to the Apple TV app (`tv-app/FamilyGameNight/Singo/`). This folder only deals cards, keeps marks and checks claims.
- No song audio, album art or lyrics are committed anywhere.

## Tests
- Every change adds or updates a case in `test/singo.test.js`.
- A `publicView()` change updates `SingoPhoneState.swift` and the `singo-*.json` fixtures in the same PR.
