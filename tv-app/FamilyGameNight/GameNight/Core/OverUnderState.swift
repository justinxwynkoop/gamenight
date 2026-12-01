import Foundation

// What the server pushes to a TV while Over Under is the active game (`publicView()` in the repository's
// games/overunder/game.js). Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are
// ignored. The answer is only in the view once it is revealed; what each player picked only arrives with the result.

struct OUPlayer: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    var connected: Bool
    var score: Int
    /// Sure Things left (double or nothing... or minus ten).
    var sure: Int
    /// Right answers in a row.
    var streak: Int
    var wins: Int
}

struct OUQuestion: Decodable, Equatable {
    var n: Int
    var of: Int
    /// The questions before the Bullseye.
    var regular: Int
    /// The Bullseye: no line, everyone types a guess.
    var bull: Bool
    /// Double Down: the last More-or-Less question, worth twice the points.
    var double: Bool?
    var c: String?
    var q: String
    var unit: String?
    var line: Double?
    var lineText: String?
    /// The answer, once revealed.
    var a: Double?
    var aText: String?
    var fact: String?
}

struct OURow: Decodable, Equatable {
    var id: String
    /// "more" or "less" (nil: no answer, or the Bullseye).
    var pick: String?
    var sure: Bool?
    /// The Bullseye guess.
    var guess: Double?
    var right: Bool
    var points: Int
    var exact: Bool?
    var streak: Int?
    /// The bonus inside `points`: the Lone Wolf (the only one right) and a streak of three or more.
    var bonus: Int?
    var wolf: Bool?
    var double: Bool?
}

/// A player and what they answered.
struct OUPick: Equatable, Identifiable {
    var player: OUPlayer
    var row: OURow
    var id: String { player.id }
}

struct OUResult: Decodable, Equatable {
    var n: Int
    /// "more" or "less"; nil on the Bullseye.
    var right: String?
    var rows: [OURow]
}

struct OUSettings: Decodable, Equatable {
    var length: Int
    var bullseye: Bool
    var setId: String
}

struct OULine: Decodable, Equatable {
    var text: String
    var next: String
}

struct OverUnderState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "intro", "vote", "reveal" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var settings: OUSettings
    var setTitle: String?
    var players: [OUPlayer]
    var question: OUQuestion?
    /// Who has locked in an answer (never what they picked).
    var locked: [String]
    var result: OUResult?
    var timer: TimerState?
    var winners: [String]
    var games: Int
    var lineText: OULine

    var isOver: Bool { phase == "over" }
    var isReveal: Bool { phase == "reveal" }

    func player(id: String?) -> OUPlayer? {
        guard let id else { return nil }
        return players.first { $0.id == id }
    }

    /// Highest score first; ties by name.
    var ranked: [OUPlayer] {
        players.sorted { a, b in a.score != b.score ? a.score > b.score : a.name.localizedCompare(b.name) == .orderedAscending }
    }

    /// The place of each score (ties share a place): 1, 2, 2, 4.
    func place(of player: OUPlayer) -> Int {
        1 + players.filter { $0.score > player.score }.count
    }

    /// The players who picked one side on the revealed question.
    func pickers(_ side: String) -> [OUPick] {
        guard let rows = result?.rows else { return [] }
        return rows.compactMap { row in
            guard row.pick == side, let p = player(id: row.id) else { return nil }
            return OUPick(player: p, row: row)
        }
    }

    /// The clock that ticks on screen (the question's), if one is running.
    var activeTimer: TimerState? {
        guard phase == "vote", let timer, timer.leftMs > 0 else { return nil }
        return timer
    }

    /// A number the way people say it: 1,083 or 1.5 or 3 billion (the engine's say()).
    static func say(_ value: Double) -> String {
        let big: [(Double, String)] = [(1e12, "trillion"), (1e9, "billion"), (1e6, "million")]
        for (size, word) in big where abs(value) >= size {
            let x = value / size
            let shown = x == x.rounded() ? String(Int(x)) : (x < 10 ? String(format: "%.1f", x) : String(Int(x.rounded())))
            return "\(shown) \(word)"
        }
        if value == value.rounded() {
            let formatter = NumberFormatter()
            formatter.numberStyle = .decimal
            formatter.locale = Locale(identifier: "en_US")
            return formatter.string(from: NSNumber(value: Int(value))) ?? String(Int(value))
        }
        var text = String(format: "%.2f", value)
        while text.hasSuffix("0") { text.removeLast() }
        return text
    }
}

extension DisplayScreen {
    /// Which Over Under screen the TV shows for a game state (the lobby is the shared lobby screen).
    static func overUnderScreen(for game: OverUnderState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .overUnder
    }
}

extension SoundPlanner {
    /// Over Under: a new question (pick; the first one roundstart; the Bullseye the dd sting), the clock starts (open), each
    /// lock-in (lock), the answer (ding, timeup first if the clock ran out, then correct as the count lands), and the
    /// winner (fanfare, applause). The thinking music plays while everyone answers. Follows public/games/overunder/tv.js.
    static func overUnderPlan(from before: OverUnderState, to after: OverUnderState, into plan: inout SoundPlan) {
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count { plan.cues.append(.join) }
        plan.playMusic = after.phase == "vote"
        if after.phase == "intro", before.phase != "intro" || before.question?.n != after.question?.n {
            if after.question?.bull == true { plan.cues.append(.dd) } else if after.question?.n == 1 { plan.cues.append(.roundstart) } else { plan.cues.append(.pick) }
        }
        if after.phase == "vote", before.phase == "intro" { plan.cues.append(.open) }
        if after.phase == "vote", before.phase == "vote", after.locked.count > before.locked.count { plan.cues.append(.lock) }
        if after.phase == "reveal", before.phase == "vote" {
            let allIn = before.locked.count >= before.players.filter(\.connected).count
            if !allIn { plan.cues.append(.timeup) }
            plan.delayedCues.append(DelayedCue(cue: .ding, after: allIn ? 0.2 : 0.9))
            plan.delayedCues.append(DelayedCue(cue: after.question?.bull == true ? .applause : .correct, after: 2.55))
        }
        if after.phase == "over", before.phase != "over" {
            plan.cues.append(.fanfare)
            plan.delayedCues.append(DelayedCue(cue: .applause, after: 1.6))
        }
    }
}
