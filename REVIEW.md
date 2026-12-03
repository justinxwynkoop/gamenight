# Review rules: whole repository

These apply to every change. The REVIEW.md in each folder adds the rules for that folder only.

## Branch and merge
- The branch was cut from a `main` fetched at the start of the work. Fail the review if it was branched from a stale copy.
- The branch is not behind `main`. If `main` moved since the last test run, `main` was merged in, `npm run build` and the tests were run again, and every check passed again.
- Merge only when **every** check on the PR has finished and passed, including "Apple TV app" and "Build and sign for TestFlight (no upload)". A check still running is not a pass.
- If an issue labelled `main-broken` is open, the PR fixes it or waits for it.

## Before pushing
- `npm test` passes.
- Any change outside `tv-app/` (rules, engine, pages, question sets) comes with a fresh `npm run build`, and its output is committed: `web/` and `tv-app/FamilyGameNight/GameNight/Engine/{engine.js,sets.json}`.
- Page changes were driven with `npm run e2e`.

## Never
- Hand edits to generated files: `web/`, `engine.js`, `sets.json`. Fail any diff there that does not match a rebuild.
- A skipped, deleted, loosened or `.only` test, or a lowered timeout or tolerance, to get a check green. Fix the cause.
- A secret key in the repo. The Supabase key in `relay.config.json` and `RelayConfig.swift` is the publishable one; App Store Connect secrets live only in GitHub repository secrets.
- Copyrighted show audio, logos or branding. Committed audio is the CC0 set only, with credits beside it, and the web and Apple TV copies stay in step.
- A family's own sounds or music committed to the repo.
- A Mac build or upload to TestFlight (`upload-testflight.sh`, Xcode Archive). GitHub's "Send to TestFlight" workflow is the only way builds are made, and build numbers only go up.

## Engine runs in three places
- A change to a game's `publicView()` updates, in the same PR, the Swift decoder (`tv-app/FamilyGameNight/GameNight/Core/ServerState.swift` or the game's `*State.swift`), the browser TV (`public/games/<game>/tv.js`), and the fixtures (`scripts/record-tv-fixtures.mjs`).

## Writing
- No em dashes in code comments, docs, UI text or PR text.
