import Foundation

// What the server pushes to a TV while Connect Four is the active game (`publicView()` in the repository's
// games/connectfour/game.js). Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are
// ignored. There are no secrets in Connect Four, so the TV sees everything.

struct C4Player: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    /// "red" (the first player to join) or "yellow".
    var disc: String
    /// 0 for Red, 1 for Yellow.
    var seat: Int
    var connected: Bool
    /// Games won since the lobby.
    var wins: Int
}

/// The disc that fell last (`n` counts the discs in the game, so the TV can tell a new one from a redraw).
struct C4Last: Decodable, Equatable {
    var seat: Int
    var col: Int
    var row: Int
    var n: Int
}

struct C4Line: Decodable, Equatable {
    var text: String
    var next: String
}

struct ConnectFourState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "playing" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var hosted: Bool?
    var cols: Int
    var rows: Int
    var connect: Int
    var players: [C4Player]
    /// Row 0 is the top. A square is nil (empty) or the seat (0 or 1) of the disc in it.
    var board: [[Int?]]
    /// Whose move it is (seat), while playing.
    var turn: Int?
    var firstMover: Int?
    /// The column the player to move has picked but not dropped yet.
    var hover: Int?
    var last: C4Last?
    var moves: Int
    var games: Int
    /// The winning seat, once the game is over (nil for a draw).
    var winner: Int?
    /// The four (or more) winning squares as [row, column].
    var line: [[Int]]?
    var draw: Bool
    var lineText: C4Line

    var isOver: Bool { phase == "over" }
    func player(seat: Int?) -> C4Player? {
        guard let seat else { return nil }
        return players.first { $0.seat == seat }
    }
    /// The disc at a square, or nil.
    func disc(row: Int, col: Int) -> Int? {
        guard board.indices.contains(row), board[row].indices.contains(col) else { return nil }
        return board[row][col]
    }
    func isWinning(row: Int, col: Int) -> Bool {
        (line ?? []).contains { $0.count == 2 && $0[0] == row && $0[1] == col }
    }
}

extension DisplayScreen {
    /// Which Connect Four screen the TV shows for a game state (the lobby is the shared lobby screen).
    static func connectFourScreen(for game: ConnectFourState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .connectFour
    }
}

/// How the web TV and the Apple TV time a chip's fall (public/games/connectfour/shared.js has the same numbers).
enum ConnectFourMotion {
    /// How long the disc takes to fall to row `row` (0 is the top): further down takes longer, but not in proportion.
    static func fallSeconds(row: Int) -> Double { (560 + 140 * Double(row + 1).squareRoot()) / 1000 }
    /// The disc is on the bottom of its column this far into the fall: where the landing sound belongs.
    static let impact = 0.8
}

extension SoundPlanner {
    /// Connect Four: a chip tapped on the board when a column is picked, a chip landing when it has fallen (public/games/connectfour/tv.js,
    /// onChange, does the same), the game's own music while it is under way, and the winner's fanfare.
    static func connectFourPlan(from before: ConnectFourState, to after: ConnectFourState, into plan: inout SoundPlan) {
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count { plan.cues.append(.join) }
        plan.playMusic = after.phase == "playing"
        if before.phase != "playing", after.phase == "playing" { plan.cues.append(.roundstart) }
        if after.phase == "playing", let hover = after.hover, hover != before.hover { plan.cues.append(.chip) }
        if let last = after.last, last.n != before.last?.n {
            plan.delayedCues.append(DelayedCue(cue: .drop, after: ConnectFourMotion.fallSeconds(row: last.row) * ConnectFourMotion.impact))
        }
        if before.phase == "playing", after.phase == "over" {
            let wait = after.last.map { ConnectFourMotion.fallSeconds(row: $0.row) } ?? 0
            if after.draw { plan.delayedCues.append(DelayedCue(cue: .strike, after: wait)) } else { plan.delayedCues.append(DelayedCue(cue: .fanfare, after: wait)) }
        }
    }
}
