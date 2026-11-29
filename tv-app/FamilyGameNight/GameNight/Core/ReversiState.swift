import Foundation

// What the server pushes to a TV while Reversi is the active game (`publicView()` in the repository's
// games/reversi/game.js). Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are
// ignored. There are no secrets in Reversi, so the TV sees everything.

struct RVPlayer: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    /// "black" (the first player to join) or "white".
    var disc: String
    /// 0 for Black, 1 for White.
    var seat: Int
    var connected: Bool
    /// Games won since the lobby.
    var wins: Int
    /// Discs on the board now.
    var discs: Int
}

/// The square the player to move has picked but not placed yet, and the discs it would flip.
struct RVHover: Decodable, Equatable {
    var row: Int
    var col: Int
    var flips: [[Int]]
}

/// The disc placed last and the discs it flipped (`n` counts the moves in the game, so the TV can tell a new move from a redraw).
struct RVLast: Decodable, Equatable {
    var seat: Int
    var row: Int
    var col: Int
    var n: Int
    var flips: [[Int]]
}

struct RVPass: Decodable, Equatable {
    var seat: Int
    var n: Int
}

struct RVLine: Decodable, Equatable {
    var text: String
    var next: String
}

struct ReversiState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "playing" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var hosted: Bool?
    var size: Int
    var players: [RVPlayer]
    /// Row 0 is the top. A square is nil (empty) or the seat (0 or 1) of the disc on it.
    var board: [[Int?]]
    /// Whose move it is (seat), while playing.
    var turn: Int?
    var firstMover: Int?
    /// The squares the player to move can play, as [row, column].
    var legal: [[Int]]
    var hover: RVHover?
    var last: RVLast?
    var pass: RVPass?
    var moves: Int
    var games: Int
    /// Discs of each colour: [black, white].
    var counts: [Int]
    /// The winning seat, once the game is over (nil for a draw).
    var winner: Int?
    var draw: Bool
    var lineText: RVLine

    var isOver: Bool { phase == "over" }
    func player(seat: Int?) -> RVPlayer? {
        guard let seat else { return nil }
        return players.first { $0.seat == seat }
    }
    /// The disc at a square, or nil.
    func disc(row: Int, col: Int) -> Int? {
        guard board.indices.contains(row), board[row].indices.contains(col) else { return nil }
        return board[row][col]
    }
    func isLegal(row: Int, col: Int) -> Bool {
        legal.contains { $0.count == 2 && $0[0] == row && $0[1] == col }
    }
    /// Whether the disc on this square was flipped by the last move.
    func wasFlipped(row: Int, col: Int) -> Bool {
        (last?.flips ?? []).contains { $0.count == 2 && $0[0] == row && $0[1] == col }
    }
    func willFlip(row: Int, col: Int) -> Bool {
        (hover?.flips ?? []).contains { $0.count == 2 && $0[0] == row && $0[1] == col }
    }
}

extension DisplayScreen {
    /// Which Reversi screen the TV shows for a game state (the lobby is the shared lobby screen).
    static func reversiScreen(for game: ReversiState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .reversi
    }
}

extension SoundPlanner {
    /// Reversi: a tap when a square is picked and when a disc goes down, then the trapped discs turning over, the game's own music
    /// while it is under way, and the winner's fanfare (public/games/reversi/tv.js, onChange, does the same).
    static func reversiPlan(from before: ReversiState, to after: ReversiState, into plan: inout SoundPlan) {
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count { plan.cues.append(.join) }
        plan.playMusic = after.phase == "playing"
        if before.phase != "playing", after.phase == "playing" { plan.cues.append(.roundstart) }
        if after.phase == "playing", let hover = after.hover, hover.row != before.hover?.row || hover.col != before.hover?.col { plan.cues.append(.chip) }
        if let last = after.last, last.n != before.last?.n {
            plan.cues.append(.chip)
            if !last.flips.isEmpty { plan.delayedCues.append(DelayedCue(cue: .flip, after: 0.26)) }
        }
        if before.phase == "playing", after.phase == "over" {
            plan.delayedCues.append(DelayedCue(cue: after.draw ? .strike : .fanfare, after: 0.9))
        }
    }
}
