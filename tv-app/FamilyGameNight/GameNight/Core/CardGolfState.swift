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
    /// Six slots: slot i is in column i % 3, row i / 3 (the two cards in a column pair up).
    var grid: [CGSlot]
    var flipped: Int
    /// The score of what is face up now.
    var visible: Int
    /// The score of each finished hole, and the running total.
    var scores: [Int]
    var total: Int
}

/// The card the player to move has taken and not yet placed.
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
