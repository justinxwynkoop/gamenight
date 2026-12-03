# Question sets

A question set is one board of questions for a game: a Jeopardy board, or a Family Feud game. Each set is a small
JSON document with a **title** and a **file name** (the id, lowercase letters, numbers and dashes, such as
`family-night`). The game checks every set before it is saved, so a bad set is refused with a message.

## Ways to get sets

| Way | Where |
| --- | --- |
| **Sets that come with the app** | `data/<game>/*.json` in this repo (11 Jeopardy and 5 Family Feud). They are packed into the Apple TV app. |
| **The editor** | `<site>/editor`. On the host page, the **Questions** tab opens it. |
| **Import** | In the editor, the **Import sets** card (see below). |
| **Online surveys (Family Feud)** | In the lobby on the host page or captain’s phone, choose **Build a survey board**. |
| **Extra sets copied into the app on your Mac** | `tv-app/Tools/install-sets.sh` (for sets that must stay out of GitHub). |
| **Write the JSON by hand** | Any text editor; see the formats below. |

Where they live: **online**, the Apple TV keeps sets you save or import (they survive restarts, but not deleting the app),
on top of the ones that shipped inside the app. (In [server mode](SERVER-MODE.md), sets are files in the server's `data/<game>/` folder.)

## The sets that come with the app

Eleven Jeopardy boards (six categories of five clues plus a Final Jeopardy, from easy at $200 to harder at $1,000;
Daily Doubles are placed at random) and five Family Feud sets (their survey numbers are made up, not real results):

| Set | Covers |
| --- | --- |
| `family-night` | a bit of everything |
| `animal-kingdom` | pets, wild Africa, ocean life, birds, bugs, babies |
| `movies-and-cartoons` | Disney, Pixar, cartoons, sidekicks, superheroes, lyrics |
| `around-the-usa` | capitals, landmarks, nicknames, rivers, parks, symbols |
| `science-lab` | space, the body, chemistry, weather, dinosaurs, inventions |
| `food-and-cooking` | produce, world dishes, breakfast, desserts, tools, snacks |
| `sports-night` | Olympics, baseball, basketball, football, soccer, gear |
| `world-geography` | capitals, continents, oceans, places, flags, languages |
| `history-highlights` | Egypt and Rome, the Revolution, explorers, women, Greece, the 1900s |
| `music-and-pop-culture` | instruments, rhymes, legends, musicals, music basics, games |
| `holidays-and-seasons` | Christmas, Halloween, Thanksgiving, spring, summer, celebrations |

The Family Feud sets are `family-night-basics`, `home-and-kitchen`, `kids-corner`, `out-and-about`,
`holidays-and-seasons`, `food-and-treats`, `animals-and-nature`, `sports-and-games`, `mom-and-dad` and `grab-bag`.
The host (or the captain, on their phone) picks a set in the lobby. Aliases matter: when nobody hosts, a typed guess
is matched against each answer and its aliases.

## Using the editor

The editor is built for phones. A bar at the top goes back to the host page and switches game; a **Save** bar stays pinned at
the bottom and says when you have unsaved changes (it also warns before you leave with any).

- **Family Feud:** each round and Fast Money question is a collapsible row showing a ✓ when it is complete and a flag when
  something is missing (the open row says what). An answer is one compact line: the answer, its points, **alt** (other
  words to accept) and ✕. **Sort by points** puts the answers in order, and **Paste a list** adds many answers at once from
  lines like `Spoon - 30 | spoons`.
- **Jeopardy:** each category is a collapsible row showing how many of its five clues are filled in. Each clue has its
  value, a ★ Daily Double switch, the clue, the answer and **Also accept** (other wordings that count as right, since players type
  their answers and the game checks them, forgiving small typos). Final Jeopardy is the last row. A board of your own is
  played just as written when you switch it on alone (or two of them together) in the lobby. **Add a picture, sound or
  video** under a clue searches free media (pictures and sounds from Wikimedia Commons, videos from NASA) or takes a
  pasted link, with the part of a sound or video to play.
- **Import sets** at the top takes files, links or pasted text (below).

## Importing

Open the editor, then the **Import sets** card at the top. You can:

- **Drop a file** on the card (a `.json` or `.txt` file), or press **Choose a file…**. Several files at once work, and
  one bad file does not stop the rest.
- **Paste the text** of a set (JSON or the plain-text format below).
- **Paste a link**: a link to a `.json` file; a GitHub link to a file (`…/blob/main/x.json`); a GitHub folder
  (`…/tree/main/data/feud`); or a whole repository (it looks in `data/<game>` first, then the top folder).
  The files must already be in this project's set format. This does not read other formats (for example Jeopardy
  archives).

Each set is saved under a name made from its title. Reload the editor to see new sets in its list.

## The plain-text format

For writing a set in any text editor (or having an AI write it). Blank lines are ignored, and lines starting with `//`
are comments.

### Family Feud

```
title: Grandma's House

? Name something you find in a kitchen
Spoon - 30
Fork - 25 | forks, silverware
Plate - 20
Cup - 15
Knife - 10

? Name a fruit you can eat on the go
Apple - 34
Banana - 30
Grapes - 16

fast money
? First Fast Money question
Dog - 50
Cat - 30
Fish - 20
```

- `? text` starts a question. A game has 3 to 8 rounds.
- An answer is `text - points` (a hyphen, en dash, em dash or colon). Points are how many people out of 100 said it,
  1 to 100. Each question has 3 to 8 answers, most popular first.
- After `|`, list other words to accept, separated by commas.
- A line `fast money` starts the Fast Money questions: exactly five (or leave Fast Money out).

### Jeopardy

```
title: Holiday Trivia

# Christmas
200 | This tree is often decorated in December | What is a fir?
400 | Reindeer pull this | What is a sleigh?
600* | Gift-giver in a red suit | Who is Santa Claus?
800 | … | …
1000 | … | …

# Another category
200 | … | …

final | Category | The final clue | The answer
```

- `# name` starts a category. A board has six categories of five clues, with values 200 to 1000 in steps of 200.
- A clue is `value | the clue | the answer`. A `*` after the value makes it a Daily Double. If none are marked,
  the game places them at random each time.
- `final | category | clue | answer` is Final Jeopardy.
- The clue and answer cannot contain a `|`.

## The JSON formats

**Family Feud**

```json
{
  "title": "Grandma's House",
  "era": "timeless",   /* optional: "timeless" (the default), "throwback" (80s to 2000s) or "today"; the host can filter sets by it */
  "rounds": [
    { "question": "Name something in a kitchen",
      "answers": [ { "text": "Spoon", "points": 30, "aliases": ["spoons"] }, { "text": "Fork", "points": 25 }, { "text": "Plate", "points": 20 } ] }
  ],
  "fastMoney": [ /* exactly 5 questions in the same shape, or leave this out */ ]
}
```

3 to 8 `rounds`; each question has 3 to 8 answers. `aliases` are other words the host should treat as the same answer.

**Jeopardy**

```json
{
  "title": "Holiday Trivia",
  "categories": [
    { "name": "Christmas",
      "clues": [ { "value": 200, "clue": "…", "answer": "…" }, { "value": 600, "clue": "…", "answer": "…", "dailyDouble": true } ] }
  ],
  "final": { "category": "…", "clue": "…", "answer": "…" }
}
```

Six categories of five clues each. The exact rules are `validateSet` in `games/jeopardy/game.js` and
`games/feud/game.js`.

### Picture, sound and video clues

A Jeopardy clue can carry `"media": { "url": "https://…", "start": 5, "end": 20, "credit": "…" }`. The link must go
straight to a file on the web: a picture (`.jpg`, `.png`, `.gif`, `.webp`), a sound (`.mp3`, `.m4a`, `.aac`, `.wav`)
or a video (`.mp4`, `.m4v`, `.mov`); give `"kind": "image" | "audio" | "video"` when the link has no such ending.
`start` and `end` (seconds) pick the part of a sound or video to play, at most 30 seconds. The TV shows a picture beside
the clue; it plays a sound or video before reading the clue, and the buzzers open once it is done. Phones show the
picture, and can play the sound again.

The files are not stored in this repository: use free media you may share, and put its source and licence in `credit`.
Good sources: [Wikimedia Commons](https://commons.wikimedia.org) (pictures, and sounds as Commons' own `.mp3` copies;
its videos are WebM, which the Apple TV cannot play), [NASA's library](https://images.nasa.gov) (public-domain
`~medium.mp4` videos), the [Library of Congress](https://www.loc.gov/free-to-use/) and the
[Internet Archive](https://archive.org). The **Sights & Sounds** pack (`games/jeopardy/packs/media.json`) is all built
this way.

## Family Feud online surveys

**Build a survey board** works with the Apple TV app and the browser TV. The TV downloads the public survey responses the first time you use it in that game. It makes a **Survey Mix** with five survey rounds and five Fast Money questions, keeping the response counts as points. The same family filter used in server mode applies. The TV remembers questions it has dealt and prefers unused ones until there are too few for a full board. If the download fails, you can retry or choose a saved set.

The source is the crowdsourced portion of [ProtoQA](https://github.com/iesl/protoqa-data), by Michael Boratko and colleagues, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Game Night adapts it by filtering questions and answers, tidying their wording, and selecting and ranking answers for each board. The downloaded dataset is held in memory on the TV. The selected board is saved with the room so a restart can resume play.

## Boards built on a home server (kept out of GitHub)

`scripts/get-feud-sets.sh` and `scripts/make-feud-sets.mjs` build Family Feud sets from the public ProtoQA survey data.
These data files and the sets built from them (`data/feud/protoqa-*.json`,
`data/feud/random-*.json`, `data/surveys/`) are listed in `.gitignore` and must never be committed. To use such sets on the Apple TV,
copy them into the app on your Mac with `Tools/install-sets.sh` (see the app's [CUSTOM-FILES.md](../tv-app/docs/CUSTOM-FILES.md)).
