import Foundation

// What the server pushes to a TV while Last Card is the active game (`publicView()` in the repository's
// games/lastcard/game.js). Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are
// ignored. The TV only ever sees card counts and the top of the discard pile: hands stay on the phones.

struct LCCard: Decodable, Equatable {
    var id: Int
    /// "red", "yellow", "green", "blue" or "wild".
    var color: String
    /// "0"..."9", "skip", "reverse", "draw2", "wild" or "wild4".
    var kind: String
}

struct LCPlayer: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    var seat: Int
    var connected: Bool
    /// Cards in their hand (the cards themselves are secret).
    var cards: Int
    /// They have called "Last card!".
    var called: Bool
    var wins: Int
}

struct LCLast: Decodable, Equatable {
    var n: Int
    var text: String
}

struct LCLine: Decodable, Equatable {
    var text: String
    var next: String
}

struct LastCardState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "playing" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var hosted: Bool?
    var players: [LCPlayer]
    /// The card on top of the discard pile (nil in the lobby).
    var top: LCCard?
    /// The colour to match (a Wild's chosen colour shows here).
    var color: String?
    /// 1 clockwise, -1 the other way.
    var dir: Int
    /// Whose move it is (seat), while playing.
    var turn: Int?
    var drawCount: Int
    var discardCount: Int
    /// The player with one card left who has not called (anyone may catch them), by id.
    var catchable: String?
    var last: LCLast?
    var moves: Int
    var games: Int
    /// The winner's player id, once the game is over.
    var winner: String?
    var lineText: LCLine

    var isOver: Bool { phase == "over" }
    func player(id: String?) -> LCPlayer? {
        guard let id else { return nil }
        return players.first { $0.id == id }
    }
}

extension DisplayScreen {
    /// Which Last Card screen the TV shows for a game state (the lobby is the shared lobby screen).
    static func lastCardScreen(for game: LastCardState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .lastCard
    }
}

extension SoundPlanner {
    /// Last Card (real card recordings, tv-app/Tools/make_show_sounds.py): a player joins (join), the cards are dealt
    /// (roundstart), every move (lock), someone can be caught on their last card (strike), the winner (fanfare). The music
    /// under the play loops from the deal to the end. Follows the web TV (public/games/lastcard/tv.js, onChange).
    static func lastCardPlan(from before: LastCardState, to after: LastCardState, into plan: inout SoundPlan) {
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count { plan.cues.append(.join) }
        plan.playMusic = after.phase == "playing"
        if before.phase != "playing", after.phase == "playing" { plan.cues.append(.roundstart) }
        if after.phase == "playing", before.phase == "playing", after.moves != before.moves { plan.cues.append(.lock) }
        if after.phase == "playing", let caught = after.catchable, caught != before.catchable { plan.cues.append(.strike) }
        if before.phase == "playing", after.phase == "over" { plan.cues.append(.fanfare) }
    }
}
