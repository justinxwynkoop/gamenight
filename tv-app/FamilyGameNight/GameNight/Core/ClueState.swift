import Foundation

// What the server pushes to a TV while Clue is the active game (`publicView()` in the repository's games/clue/game.js).
// Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are ignored. Cards are secret: the TV
// only gets how many cards each player holds, the public record of suggestions, and (once the game is over) the answer. The cases are named "Clue..." where the app already has Jeopardy's `clue`.

struct ClPlayer: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    /// 0 is the first player to join.
    var seat: Int
    var connected: Bool
    /// Games won since the lobby.
    var wins: Int
    /// How many cards this player holds.
    var cards: Int
    /// Made a wrong accusation: takes no more turns.
    var out: Bool
}

/// One of the 21 cards: a suspect, a weapon or a room, drawn from its icon and colour.
struct ClCard: Decodable, Equatable, Identifiable {
    var id: Int
    /// "suspect", "weapon" or "room".
    var kind: String
    var name: String
    var icon: String
    var color: String
}

/// The suggestion being answered (or just answered) on this turn.
struct ClSuggestion: Decodable, Equatable {
    var n: Int
    var seat: Int
    var cards: [Int]
    /// The seats that could not show a card.
    var passed: [Int]
    /// The seat that has to choose a card to show, while waiting.
    var waiting: Int?
    /// The seat that showed a card (nil: nobody could, or still waiting).
    var shownBy: Int?
}

/// A suggestion or an accusation in the public record.
struct ClLogEntry: Decodable, Equatable, Identifiable {
    var id: Int { n }
    /// "suggest" or "accuse".
    var kind: String
    var n: Int
    var seat: Int
    var cards: [Int]
    var passed: [Int]?
    var shownBy: Int?
    var correct: Bool?
}

/// The accusation that ended the game.
struct ClLast: Decodable, Equatable {
    var seat: Int
    var cards: [Int]
    var correct: Bool
    /// The last detective standing won without an accusation of their own.
    var byDefault: Bool
    var n: Int
}

struct ClLine: Decodable, Equatable {
    var text: String
    var next: String
}

struct ClueGameState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "playing" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var hosted: Bool?
    var cards: [ClCard]
    var players: [ClPlayer]
    /// The seat whose turn it is, while playing.
    var turn: Int?
    /// "ask", "waiting" or "done".
    var stage: String?
    var suggestion: ClSuggestion?
    /// The last few suggestions and accusations, oldest first.
    var log: [ClLogEntry]
    var firstMover: Int?
    var games: Int
    var count: Int
    /// Once the game is over: the suspect, weapon and room that were the answer.
    var solution: [Int]?
    var last: ClLast?
    var winner: Int?
    var lineText: ClLine

    var isOver: Bool { phase == "over" }
    func player(seat: Int?) -> ClPlayer? {
        guard let seat else { return nil }
        return players.first { $0.seat == seat }
    }
    func name(seat: Int?) -> String { player(seat: seat)?.name ?? "Someone" }
    func card(_ id: Int?) -> ClCard? {
        guard let id else { return nil }
        return cards.first { $0.id == id }
    }
    /// What came of a suggestion, in a few words (the same words as public/games/clue/shared.js, outcome).
    func outcome(passed: [Int], shownBy: Int?, waiting: Int?) -> String {
        if let waiting { return "waiting for \(name(seat: waiting))" }
        let skipped = passed.isEmpty ? "" : "\(passed.map { name(seat: $0) }.joined(separator: ", ")) could not show. "
        guard let shownBy else { return "\(skipped)Nobody could show a card" }
        return "\(skipped)\(name(seat: shownBy)) showed a card"
    }
}

extension DisplayScreen {
    /// Which Clue screen the TV shows for a game state (the lobby is the shared lobby screen).
    static func clueGameScreen(for game: ClueGameState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .clueGame
    }
}

extension SoundPlanner {
    /// Clue: a tap for a suggestion and for the turn passing, a click when a card is shown (or a drop when nobody could show one),
    /// a buzz for a wrong accusation, the game's own music while it is under way and the winner's fanfare
    /// (public/games/clue/tv.js, onChange, does the same).
    static func cluePlan(from before: ClueGameState, to after: ClueGameState, into plan: inout SoundPlan) {
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count { plan.cues.append(.join) }
        plan.playMusic = after.phase == "playing"
        if before.phase != "playing", after.phase == "playing" { plan.cues.append(.roundstart) }
        if before.phase == "playing", after.phase == "playing" {
            let answer: (ClSuggestion) -> SoundCue = { $0.shownBy == nil ? .drop : .lock }
            var newSuggestion = false
            if let s = after.suggestion, s.n != before.suggestion?.n {
                newSuggestion = true
                plan.cues.append(.chip)
                if s.waiting == nil { plan.delayedCues.append(DelayedCue(cue: answer(s), after: 0.45)) }
            } else if let s = after.suggestion, before.suggestion?.waiting != nil, s.waiting == nil {
                plan.cues.append(answer(s))
            }
            if after.count > before.count, after.log.last?.kind == "accuse" { plan.cues.append(.strike) }
            else if after.turn != before.turn, !newSuggestion { plan.cues.append(.chip) }
        }
        if before.phase == "playing", after.phase == "over" {
            if after.last?.correct == false { plan.cues.append(.strike) }
            plan.delayedCues.append(DelayedCue(cue: .fanfare, after: 0.5))
        }
    }
}
