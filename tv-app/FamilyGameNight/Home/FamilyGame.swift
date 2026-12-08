import SwiftUI

/// Every game. The home screen shows them in folders (`GameFolder`). To add one:
/// 1. add a case here (title, blurb, tile image name, accent colour),
/// 2. add its tile art to Assets.xcassets,
/// 3. add its screen to `GameHost`,
/// 4. put it in a folder in `GameFolder` (a game in no folder shows on its own at the top, so it is never lost).
enum FamilyGame: String, CaseIterable, Identifiable {
    case singo
    case jeopardy
    case feud
    case spynight
    case piechase
    case guysvsgals
    case connectfour
    case reversi
    case battleship
    case guesswho
    case clue
    case lastcard
    case cardgolf
    case overunder
    case nobrainer

    var id: String { rawValue }

    // MARK: - The menu's layout
    // A tile is just the game's logo art; the name, description and facts (players, host, devices) appear in a pop-up beside
    // the tile that has focus. The layout is worked out from the number of tiles and the screen, so adding a game needs no
    // change here (a folder is laid out the same way from the games in it): every way of splitting the games into 1 to 4 rows is tried, the one with the biggest tiles wins (fewer
    // rows on a tie), and rows of equal length are slid half a tile apart, brick fashion, when that costs little.

    /// Space for the tiles on a 1920 x 1080 screen, inside the menu's side padding, between the title and the footer.
    private static let menuWidth: CGFloat = 1760
    private static let menuHeight: CGFloat = 740
    /// The height of a tile's art as a fraction of its width.
    static let tileAspect: CGFloat = 0.6
    static let cardSpacing: CGFloat = 36
    static let rowSpacing: CGFloat = 30
    private static let maxCardWidth: CGFloat = 560
    private static let maxRows = 4
    /// A staggered layout is picked over a plain one unless its tiles come out more than this much smaller.
    private static let staggerBonus: CGFloat = 1.25

    /// How a number of games is laid out: tiles per row, whether the rows are staggered, and the width of a tile.
    struct MenuLayout: Equatable {
        let perRow: Int
        let rowCount: Int
        let staggered: Bool
        let cardWidth: CGFloat
    }

    /// The best layout for `count` games (pure, so it can be checked for any number of games).
    static func menuLayout(count: Int) -> MenuLayout {
        var best: (layout: MenuLayout, score: CGFloat)?
        for rowsWanted in 1 ... min(maxRows, max(1, count)) {
            let perRow = (count + rowsWanted - 1) / rowsWanted
            let rows = (count + perRow - 1) / perRow
            guard rows == rowsWanted else { continue }   // e.g. 4 games in "3 rows" is really 2 rows of 2
            let across = CGFloat(perRow)
            let byHeight = ((menuHeight - CGFloat(rows - 1) * rowSpacing) / CGFloat(rows)) / tileAspect
            for staggered in (rows > 1 && perRow > 1 && count % perRow == 0) ? [true, false] : [false] {
                let byWidth = staggered
                    ? (menuWidth - (across - 0.5) * cardSpacing) / (across + 0.5)
                    : (menuWidth - (across - 1) * cardSpacing) / across
                let width = min(maxCardWidth, byWidth, byHeight).rounded(.down)
                let layout = MenuLayout(perRow: perRow, rowCount: rows, staggered: staggered, cardWidth: width)
                let score = width * (staggered ? staggerBonus : 1)
                if best == nil || score > best!.score + 0.5 { best = (layout, score) }   // a tie keeps the one with fewer rows
            }
        }
        return best?.layout ?? MenuLayout(perRow: 1, rowCount: 1, staggered: false, cardWidth: maxCardWidth)
    }

    /// The width of a tile when `count` are shown at once.
    static func cardWidth(count: Int) -> CGFloat { menuLayout(count: count).cardWidth }

    /// The tiles laid out row by row.
    static func rows<T>(of items: [T]) -> [[T]] {
        let perRow = menuLayout(count: items.count).perRow
        return stride(from: 0, to: items.count, by: perRow).map { Array(items[$0 ..< min($0 + perRow, items.count)]) }
    }

    /// How far a row is slid sideways: even rows left and odd rows right by a quarter of a tile each (half a tile apart).
    static func rowShift(_ index: Int, count: Int) -> CGFloat {
        let layout = menuLayout(count: count)
        guard layout.staggered else { return 0 }
        let quarter = (layout.cardWidth + cardSpacing) / 4
        return index % 2 == 0 ? -quarter : quarter
    }

    /// True when the pop-up for a tile in this row goes below it (the top half of the screen); otherwise above it.
    static func tooltipBelow(row index: Int, count: Int) -> Bool {
        let rowCount = menuLayout(count: count).rowCount
        return rowCount == 1 || index < rowCount / 2
    }

    var title: String {
        switch self {
        case .singo: return "Singo Night"
        case .jeopardy: return "Jeopardy"
        case .feud: return "Family Feud"
        case .spynight: return "Spy Night"
        case .piechase: return "Pie Chase"
        case .guysvsgals: return "Guys vs Gals"
        case .connectfour: return "Connect Four"
        case .reversi: return "Reversi"
        case .battleship: return "Battleship"
        case .guesswho: return "Guess Who"
        case .clue: return "Clue"
        case .lastcard: return "Last Card"
        case .cardgolf: return "Card Golf"
        case .overunder: return "Over Under"
        case .nobrainer: return "No-Brainer"
        }
    }

    /// One line shown under the tiles while the game is highlighted.
    var blurb: String {
        switch self {
        case .singo: return "Name the song from a short clip. Plays from your Apple Music playlists."
        case .jeopardy: return "Trivia board with phone buzzers. The host runs it from a phone."
        case .feud: return "Two teams guess the top survey answers. Face-off, strikes, steals and Fast Money."
        case .spynight: return "Most of you are the Resistance. A few are Spies. Your phone tells you which."
        case .piechase: return "Roll, move round the wheel and answer to win a wedge in all six categories. Then race back to the hub."
        case .guysvsgals: return "The Guys answer about gal stuff, the Gals about guy stuff. Pull the trophy to your side, or race your pawns across."
        case .connectfour: return "Drop your discs and get four in a row. Pick a column on your phone; the board is on the TV."
        case .reversi: return "Trap their discs between yours and flip them. Pick a square on your phone; the board is on the TV."
        case .battleship: return "Hide your fleet, then take turns firing at theirs. Aim on your phone; both seas are on the TV."
        case .guesswho: return "Ask yes or no questions out loud and flip down the faces. Be first to name their face. Your secret face is on your phone; the board is on the TV."
        case .clue: return "One suspect, one weapon and one room are the secret. Suggest, collect clues from the cards others show you, and name the answer first. Your cards and notebook are on your phone; the case is on the TV."
        case .lastcard: return "Match the top card by colour or number and be first out. Your hand is on your phone; the table is on the TV."
        case .cardgolf: return "Nine holes of golf with cards: swap, match columns, keep your score low. Play on your phone; the table is on the TV."
        case .overunder: return "Is the real number more or less than the line? Pick on your phone, then watch the TV count up to the truth."
        case .nobrainer: return "Trivia about things you ought to know, scored backwards: a miss costs brain cells, and the easier the question, the more it costs."
        }
    }

    /// What a game needs, shown in its pop-up: how many play, whether it needs a host, and who needs a device.
    var facts: GameFacts {
        switch self {
        case .singo:
            return GameFacts(players: "1–30 players", host: .notNeeded, devices: .optional,
                             devicesNote: "Phones show the bingo card (a QR code on the TV), or hand out printed sheets")
        case .jeopardy:
            return GameFacts(players: "1–10 players", host: .optional, devices: .each,
                             devicesNote: "Each player buzzes in from their own phone")
        case .feud:
            return GameFacts(players: "2–30 players, in two teams", host: .optional, devices: .hostOnly,
                             devicesNote: "With a host only the host needs a phone. Without one, everyone plays on their own")
        case .spynight:
            return GameFacts(players: "5–10 players", host: .optional, devices: .each,
                             devicesNote: "Secret roles, so each player needs their own phone")
        case .piechase:
            return GameFacts(players: "2–6 players or teams", host: .optional, devices: .shared,
                             devicesNote: "One phone per player, or one per team")
        case .guysvsgals:
            return GameFacts(players: "2–30 players, Guys against Gals", host: .optional, devices: .shared,
                             devicesNote: "Everyone plays on their own phone, or several share one")
        case .connectfour:
            return GameFacts(players: "2 players", host: .notNeeded, devices: .each,
                             devicesNote: "Each player picks their column on their own phone")
        case .reversi:
            return GameFacts(players: "2 players", host: .notNeeded, devices: .each,
                             devicesNote: "Each player picks their square on their own phone")
        case .battleship:
            return GameFacts(players: "2 players", host: .notNeeded, devices: .each,
                             devicesNote: "Each player hides their fleet and aims on their own phone")
        case .guesswho:
            return GameFacts(players: "2 players", host: .notNeeded, devices: .each,
                             devicesNote: "Each player keeps their secret face and flips faces on their own phone")
        case .clue:
            return GameFacts(players: "3–6 players", host: .notNeeded, devices: .each,
                             devicesNote: "Everyone holds their cards and notebook on their own phone")
        case .lastcard:
            return GameFacts(players: "2–10 players", host: .notNeeded, devices: .each,
                             devicesNote: "Everyone holds their hand on their own phone")
        case .cardgolf:
            return GameFacts(players: "2–6 players", host: .notNeeded, devices: .each,
                             devicesNote: "Everyone plays their cards on their own phone")
        case .overunder:
            return GameFacts(players: "2–12 players", host: .notNeeded, devices: .each,
                             devicesNote: "Everyone picks More or Less on their own phone")
        case .nobrainer:
            return GameFacts(players: "1–12 players", host: .notNeeded, devices: .each,
                             devicesNote: "Everyone answers on their own phone")
        }
    }

    /// Name of the tile image in Assets.xcassets (it is the game's logo).
    var tileImage: String {
        switch self {
        case .singo: return "Tile-Singo"
        case .jeopardy: return "Tile-Jeopardy"
        case .feud: return "Tile-Feud"
        case .spynight: return "Tile-SpyNight"
        case .piechase: return "Tile-PieChase"
        case .guysvsgals: return "Tile-GuysVsGals"
        case .connectfour: return "Tile-ConnectFour"
        case .reversi: return "Tile-Reversi"
        case .battleship: return "Tile-Battleship"
        case .guesswho: return "Tile-GuessWho"
        case .clue: return "Tile-Clue"
        case .lastcard: return "Tile-LastCard"
        case .cardgolf: return "Tile-CardGolf"
        case .overunder: return "Tile-OverUnder"
        case .nobrainer: return "Tile-NoBrainer"
        }
    }

    /// Colour the home screen background glows while this game is highlighted.
    var accent: Color {
        switch self {
        case .singo: return Color(red: 0.55, green: 0.22, blue: 0.85)
        case .jeopardy: return Color(red: 0.12, green: 0.30, blue: 0.85)
        case .feud: return Color(red: 0.92, green: 0.58, blue: 0.10)
        case .spynight: return Color(red: 0.85, green: 0.18, blue: 0.27)
        case .piechase: return Color(red: 0.66, green: 0.33, blue: 0.97)
        case .guysvsgals: return Color(red: 1.0, green: 0.31, blue: 0.64)
        case .connectfour: return Color(red: 0.98, green: 0.80, blue: 0.08)
        case .reversi: return Color(red: 0.18, green: 0.66, blue: 0.27)
        case .battleship: return Color(red: 0.12, green: 0.53, blue: 0.90)
        case .guesswho: return Color(red: 1.0, green: 0.69, blue: 0.13)
        case .clue: return Color(red: 0.91, green: 0.69, blue: 0.29)
        case .lastcard: return Color(red: 0.90, green: 0.22, blue: 0.21)
        case .cardgolf: return Color(red: 0.25, green: 0.64, blue: 0.30)
        case .overunder: return Color(red: 1.0, green: 0.48, blue: 0.10)
        case .nobrainer: return Color(red: 1.0, green: 0.31, blue: 0.64)
        }
    }
}

/// What a game needs, for the pop-up on the home screen.
struct GameFacts {
    enum Host {
        case notNeeded, optional, required
        var text: String {
            switch self {
            case .notNeeded: return "No host needed"
            case .optional: return "A host is optional"
            case .required: return "Needs a host"
            }
        }
        var icon: String {
            switch self {
            case .notNeeded: return "person.slash"
            case .optional: return "person.fill.questionmark"
            case .required: return "person.fill.checkmark"
            }
        }
    }

    enum Devices {
        /// Every player needs a phone of their own.
        case each
        /// A phone each is best, but several players (or a team) can share one.
        case shared
        /// With a host, only the host needs a device.
        case hostOnly
        /// Phones are a bonus (a card on the phone, or a printed one).
        case optional
        var text: String {
            switch self {
            case .each: return "Everyone needs their own phone"
            case .shared: return "Phones can be shared"
            case .hostOnly: return "Only the host needs a phone"
            case .optional: return "Phones are optional"
            }
        }
        var icon: String {
            switch self {
            case .each: return "iphone"
            case .shared: return "person.2.fill"
            case .hostOnly: return "person.fill.checkmark"
            case .optional: return "iphone.slash"
            }
        }
    }

    let players: String
    let host: Host
    let devices: Devices
    /// A sentence that explains the phone line.
    let devicesNote: String
}


/// A folder on the home screen: a few games under one tile. Keep this in step with FOLDERS in public/menu-groups.js
/// (the website's menu); test/menu-groups.test.js checks the two agree, and that every game is in one folder.
enum GameFolder: String, CaseIterable, Identifiable {
    case trivia
    case party
    case cards
    case twoPlayer

    var id: String { rawValue }

    var title: String {
        switch self {
        case .trivia: return "Trivia"
        case .party: return "Party Games"
        case .cards: return "Card Games"
        case .twoPlayer: return "Two Players"
        }
    }

    /// The games in it, in order. (One line each, in this form: the web test reads them.)
    var games: [FamilyGame] {
        switch self {
        case .trivia: return [.jeopardy, .feud, .piechase, .nobrainer]
        case .party: return [.spynight, .clue, .guysvsgals, .overunder]
        case .cards: return [.lastcard, .cardgolf]
        case .twoPlayer: return [.connectfour, .reversi, .battleship, .guesswho]
        }
    }

    var blurb: String {
        switch self {
        case .trivia: return "Questions and answers: Jeopardy, Family Feud, Pie Chase and No-Brainer."
        case .party: return "The group against each other: secret spies, the Clue mystery, Guys against Gals and More or Less."
        case .cards: return "Hands on your phone and the table on the TV: Last Card and Card Golf."
        case .twoPlayer: return "Head to head: Connect Four, Reversi, Battleship and Guess Who."
        }
    }

    /// Colour the home screen background glows while this folder is highlighted.
    var accent: Color {
        switch self {
        case .trivia: return Color(red: 0.23, green: 0.45, blue: 1.0)
        case .party: return Color(red: 1.0, green: 0.31, blue: 0.64)
        case .cards: return Color(red: 0.90, green: 0.22, blue: 0.21)
        case .twoPlayer: return Color(red: 0.18, green: 0.66, blue: 0.27)
        }
    }

    /// The folder a game is in, if any.
    static func containing(_ game: FamilyGame) -> GameFolder? {
        allCases.first { $0.games.contains(game) }
    }
}

/// One tile on the home screen: a game, or a folder of games.
enum HomeItem: Hashable, Identifiable {
    case game(FamilyGame)
    case folder(GameFolder)

    var id: String {
        switch self {
        case .game(let game): return game.rawValue
        case .folder(let folder): return "folder-" + folder.rawValue
        }
    }

    var title: String {
        switch self {
        case .game(let game): return game.title
        case .folder(let folder): return folder.title
        }
    }

    var accent: Color {
        switch self {
        case .game(let game): return game.accent
        case .folder(let folder): return folder.accent
        }
    }

    /// The top of the menu: games in no folder, then each folder (Singo Night first, as it has the home screen to itself).
    static var top: [HomeItem] {
        let loose = FamilyGame.allCases.filter { GameFolder.containing($0) == nil }
        return loose.map(HomeItem.game) + GameFolder.allCases.map(HomeItem.folder)
    }

    /// What the CI screenshot job names with GN_HOME_FOCUS: a game's id, or a folder's.
    init?(name: String) {
        if let game = FamilyGame(rawValue: name) { self = .game(game) }
        else if let folder = GameFolder(rawValue: name) { self = .folder(folder) }
        else { return nil }
    }
}
