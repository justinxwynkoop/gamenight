import Foundation

// What the server pushes to a TV while Card Golf is the active game (`publicView()` in the repository's
// games/cardgolf/game.js). Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are
// ignored. Nothing in Card Golf is secret: a face-down card has no value in the view (nobody knows it).

struct CGSlot: Decodable, Equatable {
    var up: Bool
    /// The card's number (-5 to 12) when it is face up (or the hole is over), otherwise nil.
    var value: Int?
}

struct CGPlayer: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    var seat: Int
    var connected: Bool
    var wins: Int
    /// Eight slots in two rows of four: slot i is in column i % 4, row i / 4 (the two cards in a column pair up).
    var grid: [CGSlot]
    var flipped: Int
    /// The score of what is face up now.
    var visible: Int
    /// The score of each finished hole, and the running total.
    var scores: [Int]
    var total: Int
}

/// The card the player to move has taken and not yet placed.
extension CGPlayer {
    /// What each of the four columns is doing, for the shine: `match` (two of the same number, face up: it cancels) and `bonus` (that
    /// number is matched in two or more columns, or two columns of Hole-in-One cards: a bonus on top). The engine scores it
    /// (games/cardgolf/game.js); this only decides what shines.
    func columnStates(cols: Int = 4) -> [(match: Bool, bonus: Bool)] {
        var states = Array(repeating: (match: false, bonus: false), count: cols)
        guard grid.count == cols * 2 else { return states }
        var byValue: [Int: [Int]] = [:]
        var holeInOneColumns: [Int] = []
        for c in 0 ..< cols {
            let a = grid[c], b = grid[c + cols]
            guard a.up, b.up, let x = a.value, x == b.value else { continue }
            if x == -5 { holeInOneColumns.append(c) } else { states[c].match = true; byValue[x, default: []].append(c) }
        }
        for list in byValue.values where list.count >= 2 { for c in list { states[c].bonus = true } }
        if holeInOneColumns.count >= 2 { for c in holeInOneColumns { states[c].bonus = true } }
        return states
    }
}

struct CGHeld: Decodable, Equatable {
    var value: Int
    /// "deck" or "discard".
    var from: String
}

struct CGLast: Decodable, Equatable {
    var n: Int
    var text: String
}

struct CGLine: Decodable, Equatable {
    var text: String
    var next: String
}

struct CardGolfState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "playing", "holeover" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var hosted: Bool?
    var holes: Int
    var hole: Int
    /// Everyone has turned over their two opening cards.
    var opened: Bool
    var players: [CGPlayer]
    /// Whose move it is (seat), once play has opened.
    var turn: Int?
    var discardTop: Int?
    var drawCount: Int
    var held: CGHeld?
    /// The seat that turned their last card over (everyone else gets one more turn).
    var finisher: Int?
    var last: CGLast?
    var moves: Int
    var games: Int
    /// The winners' player ids once the game is over (more than one for a tie).
    var winners: [String]
    var lineText: CGLine

    /// Columns in a player's grid.
    var cols: Int?

    var isOver: Bool { phase == "over" }
    var showsScoreCard: Bool { phase == "holeover" || phase == "over" }
    func player(id: String) -> CGPlayer? { players.first { $0.id == id } }
}

extension DisplayScreen {
    /// Which Card Golf screen the TV shows for a game state (the lobby is the shared lobby screen).
    static func cardGolfScreen(for game: CardGolfState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .cardGolf
    }
}

extension SoundPlanner {
    /// Card Golf (real card recordings, tv-app/Tools/make_show_sounds.py): a player joins (join), a hole is dealt
    /// (roundstart), every move (lock), a card is taken (pick), the hole's cards all turn over (reveal), the winner
    /// (fanfare). The music under the play loops while a hole is played. Follows public/games/cardgolf/tv.js, onChange.
    static func cardGolfPlan(from before: CardGolfState, to after: CardGolfState, into plan: inout SoundPlan) {
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count { plan.cues.append(.join) }
        plan.playMusic = after.phase == "playing"
        if before.phase == "lobby" || before.phase == "holeover", after.phase == "playing" { plan.cues.append(.roundstart) }
        if after.phase == "playing", before.phase == "playing", after.moves != before.moves { plan.cues.append(.lock) }
        if after.phase == "playing", after.held != nil, before.held == nil { plan.cues.append(.pick) }
        if before.phase == "playing", after.phase == "holeover" { plan.cues.append(.reveal) }
        if before.phase != "over", after.phase == "over" { plan.cues.append(.fanfare) }
    }
}
