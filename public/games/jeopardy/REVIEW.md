# Review rules: Jeopardy screens (public/games/jeopardy)

The TV, phone and host pages. Keep the look that makes it feel like the show.

## TV stage
- Game screens draw on a fixed 1920 x 1080 stage scaled to the screen (`--bw-s`). No layout that reflows with the window, no scrollbars. Only the lobby is fluid.
- TV text is never smaller than 24px on the stage.
- Every show beat from `games/jeopardy/REVIEW.md` has its own screen: round intro, reading bar, gold "buzzers open" edge, ruling (their answer big plus the stamp), Daily Double bet, Final reveal, champion podium.

## Colour has a job
- Gold (`--sun` #FFC940) is the show's voice: values, Daily Double, buzzers open, champion. Fail gold used for anything else.
- Green (`--good` #34D399) means right and red (`--bad` #FF5A5F) means wrong. Fail either used for decoration, a player, a button or a timer.
- Player colours are only used for players.
- Board blues and the stage background come from the `:root` tokens in `tv.css`, not new hex values.

## Phones and host
- With a host, the player phone is a buzzer only in rounds 1 and 2: no answer box, no bet buttons.
- The phone shows the early-press lockout so a player knows they jumped the gun, and buzzes vibrate where the phone allows it.
- The host page shows the answer and the category notes, and is the only thing that opens buzzers in hosted play.

## Same on Apple TV
- A visual change here lands in the same PR on the Apple TV (`JeopardyLobbyBoard.swift`, `JeopardyClueFinal.swift`, `BuzzTheme.swift`), or the PR says why not.
- Run `scripts/gallery-jeopardy.mjs <dir>` and look at every step before and after.
