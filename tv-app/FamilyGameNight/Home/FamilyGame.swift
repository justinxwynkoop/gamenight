import SwiftUI

/// Every game. The home screen shows them on one neon rail, zone by zone (`GameZone`). To add one:
/// 1. add a case here (title, blurb, tile image name, accent colour),
/// 2. add its tile art to Assets.xcassets,
/// 3. add its screen to `GameHost`,
/// 4. put it in a zone in `GameZone` (a game in no zone shows at the end of the rail, so it is never lost).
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
    case wordlink
    case oddonein
    case blitz

    var id: String { rawValue }

    // MARK: - The menu's rail
    // Every game is a tile on one rail that slides under the focused tile; the name, description and facts (players, host,
    // devices) are in a fixed panel under it. Adding a game needs no change here.

    /// The height of a tile's art as a fraction of its width.
    static let tileAspect: CGFloat = 0.6
    /// A tile on the rail, on a 1920 x 1080 screen (the focused tile is drawn larger), and the gap between tiles.
    static let railTileWidth: CGFloat = 520
    static let railSpacing: CGFloat = 64

    /// Every game in menu order: zone by zone, then any game in no zone, so a new game is never lost.
    static var menuOrder: [FamilyGame] {
        let placed = GameZone.allCases.flatMap(\.games)
        return placed + allCases.filter { !placed.contains($0) }
    }

    /// The zone this game is in, if any.
    var zone: GameZone? { GameZone.containing(self) }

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
        case .blitz: return "2026 Rewind"
        case .nobrainer: return "No-Brainer"
        case .wordlink: return "Word Link"
        case .oddonein: return "Odd One In"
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
        case .blitz: return "Play Party Show with up to 12 players or teams. Pick pictures, predict the room and bet on a big finish."
        case .wordlink: return "Two players connect the same two prompts. Match the word on your phones to score."
        case .oddonein: return "Give a clue about the secret word, then vote for the player bluffing their way through."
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
        case .blitz:
            return GameFacts(players: "1–12 players or teams", host: .notNeeded, devices: .optional,
                             devicesNote: "One phone per player or team for wagers. Play on paper without bets.")
        case .wordlink:
            return GameFacts(players: "2–8 players", host: .notNeeded, devices: .each,
                             devicesNote: "Each player types their word privately on their phone")
        case .oddonein:
            return GameFacts(players: "3–8 players", host: .notNeeded, devices: .each,
                             devicesNote: "Each phone shows its own role and takes a private vote")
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
        case .blitz: return "Tile-Blitz"
        case .nobrainer: return "Tile-NoBrainer"
        case .wordlink: return "Tile-WordLink"
        case .oddonein: return "Tile-OddOneIn"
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
        case .blitz: return Color(hexText: "#FFDA69")
        case .wordlink: return Color(hexText: "#70F2CD")
        case .oddonein: return Color(hexText: "#FFAC82")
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


/// A zone of the home screen: the games on the rail are in zone order, and the zone of the focused game lights up above
/// it. Keep this in step with ZONES in public/menu-groups.js (the website's menu); test/menu-groups.test.js checks the
/// two agree, and that every game is in one zone.
enum GameZone: String, CaseIterable, Identifiable {
    case music
    case trivia
    case party
    case cards
    case twoPlayer

    var id: String { rawValue }

    var title: String {
        switch self {
        case .music: return "Music"
        case .trivia: return "Trivia"
        case .party: return "Party"
        case .cards: return "Cards"
        case .twoPlayer: return "2 Player"
        }
    }

    /// The games in it, in order. (One line each, in this form: the web test reads them.)
    var games: [FamilyGame] {
        switch self {
        case .music: return [.singo]
        case .trivia: return [.blitz, .jeopardy, .feud, .piechase, .nobrainer]
        case .party: return [.spynight, .clue, .guysvsgals, .overunder, .wordlink, .oddonein]
        case .cards: return [.lastcard, .cardgolf]
        case .twoPlayer: return [.connectfour, .reversi, .battleship, .guesswho]
        }
    }

    /// The neon colour of the zone's chip and of the bar under each of its tiles.
    var accent: Color {
        switch self {
        case .music: return Color(red: 0.70, green: 0.53, blue: 1.0)
        case .trivia: return Color(red: 0.10, green: 0.85, blue: 1.0)
        case .party: return Color(red: 1.0, green: 0.25, blue: 0.82)
        case .cards: return Color(red: 1.0, green: 0.35, blue: 0.24)
        case .twoPlayer: return Color(red: 0.22, green: 1.0, blue: 0.53)
        }
    }

    /// The zone a game is in, if any.
    static func containing(_ game: FamilyGame) -> GameZone? {
        allCases.first { $0.games.contains(game) }
    }
}
