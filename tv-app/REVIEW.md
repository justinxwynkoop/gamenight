# Review rules: Apple TV app (tv-app/)

The Swift and tvOS code. The root REVIEW.md applies too. Short paths below are under `FamilyGameNight/GameNight/`.

## Builds
- No build is made or uploaded from a Mac (`Tools/upload-testflight.sh`, Xcode Archive). GitHub's "Send to TestFlight" workflow builds from `main`. Fail any change that makes local upload the normal path.
- Build numbers are `100 + run number` and only go up. Fail a change that sets or lowers one by hand.
- `swift test` and the tvOS build run in the "Apple TV app" workflow. Read its result on the PR; there is no local Swift compiler in the cloud sandbox.

## Generated and shared files
- `Engine/engine.js` and `sets.json` come from `npm run build`. Never edited by hand.
- A decoder change (`Core/ServerState.swift`, `Core/<Game>State.swift`) matches the game's `publicView()` and the browser TV in the same PR, with fixtures re-recorded by `scripts/record-tv-fixtures.mjs` and a test in `Tests/GameNightCoreTests`.
- Show moments play through `Display/ShowStage.swift` and `Core/ShowMoments.swift`, the same moments the browser TV plays. A game screen does not invent its own.

## Sounds and keys
- Bundled audio is the CC0 set only (`Sounds/<game>__*.m4a`, credits in `Sounds/CREDITS.txt`), kept in step with `public/builtin-sounds/`.
- Family sounds are added from the host page and kept on the TV (`Core/CustomSoundStore.swift`). Never bundled or committed.
- `RelayConfig.swift` holds the publishable Supabase key only.

## On the TV
- Every screen works with the Siri Remote alone: every control is focusable, focus is visible, and Menu always backs out.
- TV text is at least 24pt, readable from the couch.
- Animations and celebrations (`Display/CelebrationBurst.swift`, confetti) stop when Reduce Motion is on.
- Jeopardy keeps the web's palette (`BuzzTheme.swift`): gold is the show voice, green and red only for right and wrong.
- Feud keeps the flip board, the big strike X and the Fast Money countdown; Singo keeps the music front and centre.
- For the nine flat games (Connect Four, Reversi, Last Card, Card Golf, Spy Night, Pie Chase, Guys vs Gals, Over Under, No-Brainer): fail a screen that is another static board under the same top bar, plays one music loop for the whole game, or celebrates only at the win. The rules in each `public/games/<game>/REVIEW.md` apply to its Swift screens too.

## App Store
- New use of a required-reason API updates `FamilyGameNight/PrivacyInfo.xcprivacy` and `docs/APP-STORE-PREFLIGHT.md`.
- No Game Center: only the TV owner signs in, players are phones.
