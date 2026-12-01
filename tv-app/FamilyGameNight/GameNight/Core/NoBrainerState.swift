import Foundation

// What the server pushes to a TV while No-Brainer is the active game (`publicView()` in the repository's
// games/nobrainer/game.js). Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are
// ignored. The right answer is only in the view once it has been revealed.

struct NBPlayer: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    var connected: Bool
    var wins: Int
    /// Brain cells left (everyone starts with `startBrains`; a miss costs 3, 2 or 1, never below zero).
    var brains: Int
    var misses: Int
    /// 1 for the leader: most brain cells, then the quicker player.
    var rank: Int
    /// Locked in an answer to the question on screen.
    var answered: Bool
}

struct NBLevel: Decodable, Equatable {
    var level: Int
    var name: String
    var cost: Int
}

struct NBSettings: Decodable, Equatable {
    var setId: String
    var count: Int
    var seconds: Int
}

struct NBQuestion: Decodable, Equatable {
    var cat: String
    /// 1 Gimme, 2 Should-Know, 3 Brain-Bender.
    var level: Int
    var levelName: String
    /// Brain cells a miss costs (double on the final question).
    var cost: Int
    var final: Bool?
    /// The question and its answers (not during the intro).
    var text: String?
    var choices: [String]?
    /// The right answer's index, once revealed.
    var correct: Int?
    var fact: String?
}

struct NBPick: Decodable, Equatable {
    var id: String
    var choice: Int?
    /// Charged for this question (wrong, or no answer while here).
    var missed: Bool
    var lost: Int
    /// The quickest right answer wins a brain cell back.
    var gained: Int?
}

struct NBReveal: Decodable, Equatable {
    var picks: [NBPick]
    var missed: Int
}

struct NBLine: Decodable, Equatable {
    var text: String
    var next: String
}

struct NoBrainerState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "intro", "question", "reveal" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var startBrains: Int
    var levels: [NBLevel]
    var settings: NBSettings
    /// The question being asked (1-based) and how many there are.
    var number: Int
    var total: Int
    var players: [NBPlayer]
    var timer: TimerState?
    var games: Int
    var winners: [String]
    var lineText: NBLine
    var question: NBQuestion?
    var reveal: NBReveal?
    var setTitle: String?

    var isOver: Bool { phase == "over" }
    func player(id: String) -> NBPlayer? { players.first { $0.id == id } }
    /// Everyone, best first.
    var standings: [NBPlayer] { players.sorted { $0.rank < $1.rank } }
    func pick(for id: String) -> NBPick? { reveal?.picks.first { $0.id == id } }
    /// The players whose answer was this choice, at the reveal.
    func pickers(of choice: Int) -> [NBPlayer] {
        (reveal?.picks ?? []).filter { $0.choice == choice }.compactMap { player(id: $0.id) }
    }
    var winnerNames: [String] { winners.compactMap { player(id: $0)?.name } }
    /// A brain's fill, 0 to 1.
    func fill(_ p: NBPlayer) -> Double { startBrains > 0 ? min(1, max(0, Double(p.brains) / Double(startBrains))) : 0 }
}

extension DisplayScreen {
    /// Which No-Brainer screen the TV shows (the lobby is the shared lobby screen).
    static func noBrainerScreen(for game: NoBrainerState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .noBrainer
    }
}

extension SoundPlanner {
    /// No-Brainer (Jeopardy's recordings, borrowed): a player joins (join), the game begins (roundstart), the next question is
    /// coming (pick), it opens (open), someone locks in (lock), the answer (correct when everyone knew it, wrong when someone
    /// missed), the winner (fanfare, applause). Follows the web TV (public/games/nobrainer/tv.js, onChange).
    static func noBrainerPlan(from before: NoBrainerState, to after: NoBrainerState, into plan: inout SoundPlan) {
        // Its own quiz music loops while a question is up.
        plan.playMusic = after.phase == "question"
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count {
            plan.cues.append(.join)
        }
        if after.phase == "intro", before.phase != "intro" || before.number != after.number {
            plan.cues.append(before.phase == "lobby" || before.phase == "over" ? .roundstart : .pick)
        }
        if after.phase == "question", before.phase != "question" { plan.cues.append(.open) }
        if after.phase == "question", before.phase == "question",
           after.players.filter(\.answered).count > before.players.filter(\.answered).count {
            plan.cues.append(.lock)
        }
        if after.phase == "reveal", before.phase != "reveal" {
            plan.cues.append((after.reveal?.missed ?? 0) > 0 ? .wrong : .correct)
        }
        if after.phase == "over", before.phase != "over" {
            plan.cues.append(.fanfare)
            plan.cues.append(.applause)
        }
    }
}
