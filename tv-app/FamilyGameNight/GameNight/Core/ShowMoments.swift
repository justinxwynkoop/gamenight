import Foundation

// The show layer: the big moments every game calls out (a new leader, the final round, a streak, the winner), each
// with a headline and sounds. The rules decide what is a moment (games/show.js in the repository) and put the last few in
// the view as `game.show`; the TV plays each new one once (GameNight/Display/ShowStage.swift draws it, SoundDirector plays
// its sounds). The browser TV does the same in public/show.js.

/// `game.show` in a view: a number that only goes up, and the last few moments.
struct ShowView: Decodable, Equatable {
    var seq: Int
    var moments: [ShowMoment]

    init(seq: Int, moments: [ShowMoment]) {
        self.seq = seq
        self.moments = moments
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        seq = try c.decodeIfPresent(Int.self, forKey: .seq) ?? 0
        moments = (try? c.decodeIfPresent([ShowMoment].self, forKey: .moments)) ?? []
    }

    private enum CodingKeys: String, CodingKey { case seq, moments }
}

struct ShowMoment: Decodable, Equatable, Identifiable {
    var id: Int
    /// The headline, or nil for sounds alone.
    var text: String?
    /// A line under it; "**Name**" is drawn in bold, in `color`.
    var sub: String?
    /// gold, hot, good, bad, cool, fun or dark: the headline's colours.
    var tone: String?
    /// A player's colour ("#ff4fa3"), for the bold name.
    var color: String?
    /// Milliseconds before it starts, and before its headline shows after that.
    var at: Int?
    var textAt: Int?
    /// How long the headline stays up, in milliseconds.
    var hold: Int?
    var big: Bool?
    var sounds: [ShowSound]

    init(id: Int, text: String? = nil, sub: String? = nil, tone: String? = nil, color: String? = nil, at: Int? = nil,
         textAt: Int? = nil, hold: Int? = nil, big: Bool? = nil, sounds: [ShowSound] = []) {
        self.id = id; self.text = text; self.sub = sub; self.tone = tone; self.color = color
        self.at = at; self.textAt = textAt; self.hold = hold; self.big = big; self.sounds = sounds
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(Int.self, forKey: .id)
        text = try c.decodeIfPresent(String.self, forKey: .text)
        sub = try c.decodeIfPresent(String.self, forKey: .sub)
        tone = try c.decodeIfPresent(String.self, forKey: .tone)
        color = try c.decodeIfPresent(String.self, forKey: .color)
        at = try c.decodeIfPresent(Int.self, forKey: .at)
        textAt = try c.decodeIfPresent(Int.self, forKey: .textAt)
        hold = try c.decodeIfPresent(Int.self, forKey: .hold)
        big = try c.decodeIfPresent(Bool.self, forKey: .big)
        sounds = (try? c.decodeIfPresent([ShowSound].self, forKey: .sounds)) ?? []
    }

    private enum CodingKeys: String, CodingKey { case id, text, sub, tone, color, at, textAt, hold, big, sounds }

    /// How long the headline stays up, kept within reason.
    var holdSeconds: Double { Double(min(4000, max(900, hold ?? 1700))) / 1000 }

    /// The line under the headline split into plain text and the **bold** names.
    var subParts: [(text: String, bold: Bool)] {
        guard let sub else { return [] }
        var parts: [(String, Bool)] = []
        var rest = Substring(sub)
        while let open = rest.range(of: "**") {
            if open.lowerBound > rest.startIndex { parts.append((String(rest[rest.startIndex..<open.lowerBound]), false)) }
            let after = rest[open.upperBound...]
            guard let close = after.range(of: "**") else { parts.append((String(rest[open.lowerBound...]), false)); return parts }
            parts.append((String(after[after.startIndex..<close.lowerBound]), true))
            rest = after[close.upperBound...]
        }
        if !rest.isEmpty { parts.append((String(rest), false)) }
        return parts
    }
}

/// One sound of a moment: a name ("drumroll") and when it plays, in milliseconds after the moment starts.
struct ShowSound: Decodable, Equatable {
    var name: String
    var at: Int

    init(name: String, at: Int = 0) {
        self.name = name
        self.at = at
    }

    init(from decoder: Decoder) throws {
        if let single = try? decoder.singleValueContainer(), let name = try? single.decode(String.self) {
            self.name = name
            at = 0
            return
        }
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = try c.decode(String.self, forKey: .n)
        at = try c.decodeIfPresent(Int.self, forKey: .at) ?? 0
    }

    private enum CodingKeys: String, CodingKey { case n, at }
}

/// Decides which moments are new: the first view of a game (or one in its lobby) only notes where things are, so a TV
/// that opens in the middle of a game never replays what it missed.
struct ShowTracker: Equatable {
    private(set) var lastSeq: Int?
    private(set) var game: String?

    /// The moments to play now, in order.
    mutating func newMoments(game id: String?, show: ShowView?, inLobby: Bool, firstView: Bool) -> [ShowMoment] {
        if id != game {
            game = id
            lastSeq = nil
        }
        guard let show else { return [] }
        guard let seen = lastSeq, !firstView, !inLobby else {
            lastSeq = show.seq
            return []
        }
        let from = show.seq < seen ? 0 : seen   // the game was restarted
        lastSeq = show.seq
        return show.moments.filter { $0.id > from }.sorted { $0.id < $1.id }
    }
}

/// The names of the show layer's own sounds (public/builtin-sounds/show/, show__<name>.m4a in the app).
enum ShowSounds {
    static let names: Set<String> = [
        "drumroll", "riser", "boom", "slam", "whoosh", "swell", "cheer", "clap", "laugh", "fail", "flop", "zoom", "heartbeat",
        "hurry", "popper", "streak", "leader", "lonewolf", "jackpot", "boing", "gong", "coins",
        "vo-final-round", "vo-winner", "vo-sudden-death", "vo-tie-breaker", "vo-combo", "vo-flawless", "vo-ready", "vo-begin",
        "vo-tie", "vo-hurry-up", "vo-time-over", "vo-congratulations", "vo-new-record",
    ]
}
