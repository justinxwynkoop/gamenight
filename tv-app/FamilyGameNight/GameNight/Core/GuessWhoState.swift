import Foundation

// What the server pushes to a TV while Guess Who is the active game (`publicView()` in the repository's
// games/guesswho/game.js). Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are
// ignored. The secret faces are secret: the TV only gets the board, whose turn it is and how many faces each player has
// left, and the two secret faces once the game is over.

struct GWPlayer: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    /// 0 is the first player to join.
    var seat: Int
    var connected: Bool
    /// Games won since the lobby.
    var wins: Int
    /// Faces this player has not flipped down.
    var left: Int
}

/// One face: a bundled portrait ID, with drawing traits for older game states.
struct GWCharacter: Decodable, Equatable, Identifiable {
    var id: Int
    var name: String
    var skin: String
    var hair: String
    var eyes: String
    var shirt: String
    /// "short", "long", "bob", "curly", "bun", "pony", "mohawk" or "bald".
    var style: String
    var glasses: Bool
    /// "none", "cap", "beanie" or "top".
    var hat: String
    var hatColor: String?
    var beard: Bool
    var mustache: Bool
    var photo: String? = nil

    /// Photo IDs are independent of the stable board-slot IDs.
    var portraitAsset: String? {
        let prefix = "gw-photo-"
        guard let photo, photo.hasPrefix(prefix), photo.count <= prefix.count + 4,
              let index = Int(photo.dropFirst(prefix.count)), index >= 0,
              photo == "\(prefix)\(index)" else { return nil }
        return photo
    }
}

/// The guess that ended the game.
struct GWLast: Decodable, Equatable {
    var seat: Int
    var guess: Int
    var correct: Bool
    var n: Int
}

struct GWLine: Decodable, Equatable {
    var text: String
    var next: String
}

struct GuessWhoState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "playing" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var hosted: Bool?
    var board: [GWCharacter]
    var players: [GWPlayer]
    /// The seat whose turn it is to ask, while playing.
    var turn: Int?
    var firstMover: Int?
    var turns: Int
    var games: Int
    /// Once the game is over: each player's secret face (a character id), by seat.
    var secrets: [Int]?
    var last: GWLast?
    var winner: Int?
    var lineText: GWLine

    var isOver: Bool { phase == "over" }
    func player(seat: Int?) -> GWPlayer? {
        guard let seat else { return nil }
        return players.first { $0.seat == seat }
    }
    /// The seat whose secret face this is (only once the game is over), or nil.
    func owner(of face: Int) -> Int? {
        secrets?.firstIndex(of: face)
    }
}

extension DisplayScreen {
    /// Which Guess Who screen the TV shows for a game state (the lobby is the shared lobby screen).
    static func guessWhoScreen(for game: GuessWhoState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .guessWho
    }
}

extension SoundPlanner {
    /// Guess Who: a tap when the turn passes, the game's own music while it is under way, a buzz for a wrong guess and the winner's
    /// fanfare (public/games/guesswho/tv.js, onChange, does the same).
    static func guessWhoPlan(from before: GuessWhoState, to after: GuessWhoState, into plan: inout SoundPlan) {
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count { plan.cues.append(.join) }
        plan.playMusic = after.phase == "playing"
        if before.phase != "playing", after.phase == "playing" { plan.cues.append(.roundstart) }
        if before.phase == "playing", after.phase == "playing", after.turn != before.turn { plan.cues.append(.chip) }
        if before.phase == "playing", after.phase == "over" {
            let correct = after.last?.correct ?? true
            if !correct { plan.cues.append(.strike) }
            plan.delayedCues.append(DelayedCue(cue: .fanfare, after: correct ? 0.4 : 1.4))
        }
    }
}
