import Foundation
import SwiftUI
import AVFoundation

/// The TV owns the round clock, answers and scores. Phones use the web game's wire format.
final class BlitzHost: ObservableObject {
    struct Card: Decodable {
        let category: String
        let act: Int
        let q: String
        let fact: String
        let choices: [String]
    }
    struct Entry: Identifiable {
        let id: String
        var name: String
        var score = 500
        var pick: Int?
        var bet = 0
        var delta = 0
    }
    struct Message: Decodable {
        let id: String
        var name: String?
        var join: Bool?
        var turn: String?
        var bet: Int?
        var pick: Int?
    }
    enum Phase: String { case lobby, intro, ask, locked, reveal, finish }
    let room = String((0..<5).map { _ in "ABCDEFGHJKLMNPQRSTUVWXYZ".randomElement()! })
    var channel: String { "ball-drop:" + room }
    @Published var teams = false
    @Published var local = false
    @Published var duration = 20
    @Published private(set) var entries: [Entry] = []
    @Published private(set) var phase: Phase = .lobby
    @Published private(set) var round = 0
    @Published private(set) var seconds = 0
    @Published private(set) var online = false
    @Published private(set) var problem: String?
    private(set) var cards: [Card] = []
    private var bags: [String: [Card]] = [:]
    private var deck: [Card] = []
    private(set) var choices: [String] = []
    private var turn = ""
    private var until = Date.distantPast
    private var client: RealtimeClient?
    private var timer: Timer?
    private var lastSent = Date.distantPast
    private let sound = RewindAudio()
    @Published var muted = false { didSet { sound.mute(muted) } }
    @Published var autoAdvance = true
    var confirmingExit = false
    var card: Card? { deck.indices.contains(round) ? deck[round] : nil }
    var correct: Int { choices.firstIndex(of: card?.choices.first ?? "") ?? -1 }
    var points: Int { [100,150,200,300][act] }
    var locked: Int { entries.filter { $0.pick != nil }.count }
    var ranked: [Entry] { entries.sorted { $0.score > $1.score } }
    var winners: String {
        let best = ranked.first?.score ?? 0
        let leaders = entries.filter { $0.score == best }
        if leaders.count > 3 { return "\(leaders.count)-way tie!" }
        return leaders.map(\.name).joined(separator: " & ")
    }

    func open() {
        guard client == nil else { return }
        guard let url = Bundle.main.url(forResource: "blitz", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let questions = try? JSONDecoder().decode([Card].self, from: data),
              Set(questions.map(\.category)).count == 12,
              questions.allSatisfy({ (0..<4).contains($0.act) && Set($0.choices).count == $0.choices.count && $0.choices.count == [3,2,3,4][$0.act] })
        else { problem = "Could not load the 2026 questions."; return }
        cards = questions
        sound.mute(muted)
        sound.resume()
        sound.loop("lobby")
        let connection = RealtimeClient(url: RelayConfig.supabaseURL, key: RelayConfig.supabaseKey)
        client = connection
        connection.onStatus = { [weak self] up in
            self?.online = up
            if up { self?.publish() }
        }
        connection.onBroadcast = { [weak self] channel, event, text in
            guard let self, channel == self.channel, event == "play",
                  let message = try? JSONDecoder().decode(Message.self, from: Data(text.utf8))
            else { return }
            self.receive(message)
        }
        connection.join(channel)
        connection.connect()
        NSLog("BLITZ_ROOM %@", room)
        let clock = Timer(timeInterval: 0.2, repeats: true) { [weak self] _ in self?.tick() }
        RunLoop.main.add(clock, forMode: .common)
        timer = clock
    }

    func close() {
        timer?.invalidate()
        sound.stop()
        client?.shutdown()
        client = nil
    }

    func resume() { sound.resume(); client?.reconnectIfNeeded(); tick() }

    func setLocal(_ enabled: Bool) {
        guard phase == .lobby, enabled != local else { return }
        entries = []
        local = enabled
        if local { addSeat(); addSeat() }
        publish()
    }

    func addSeat() {
        guard local, entries.count < 12 else { return }
        let prefix = teams ? "Team" : "Player"
        let number = (1...12).first { n in !entries.contains { $0.name == "\(prefix) \(n)" } } ?? 1
        entries.append(Entry(id: UUID().uuidString, name: "\(prefix) \(number)"))
    }

    func toggleTeams() {
        teams.toggle()
        if local {
            for i in entries.indices { entries[i].name = (teams ? "Team " : "Player ") + String(i+1) }
        }
        publish()
    }

    func remove(_ id: String) {
        guard phase == .lobby else { return }
        entries.removeAll { $0.id == id }
        publish()
    }

    func receive(_ m: Message) {
        guard !local, UUID(uuidString: m.id) != nil else { return }
        if phase == .lobby, m.join == true, let raw = m.name {
            guard !entries.contains(where: { $0.id == m.id }) else { publish(); return }
            let name = String(raw.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ").prefix(18))
            guard !name.isEmpty else { return }
            if entries.count >= 12 || entries.contains(where: { $0.name.lowercased() == name.lowercased() }) {
                send("notice", ["id": m.id, "error": entries.count >= 12 ? "This room is full." : "That name is taken. Try another."])
                return
            }
            entries.append(Entry(id: m.id, name: name))
            sound.cue("coins", 0.6)
            publish()
            return
        }
        guard phase == .ask, m.turn == turn, Date() < until,
              let pick = m.pick, choices.indices.contains(pick),
              let i = entries.firstIndex(where: { $0.id == m.id }), entries[i].pick == nil else { return }
        let bet = m.bet ?? 0
        guard [0,100,300,600].contains(bet), bet <= maxBet, bet <= entries[i].score else { return }
        entries[i].bet = bet
        sound.cue(bet > 0 ? "coins" : "whoosh", 0.44, pan: i.isMultiple(of: 2) ? -0.5 : 0.5)
        entries[i].pick = pick
        if locked == entries.count { reveal() } else { publish() }
    }

    func start() {
        guard !entries.isEmpty, !cards.isEmpty, phase == .lobby || phase == .finish else { return }
        deck = []
        for act in 0..<4 {
            let topics = Set(cards.filter { $0.act == act }.map(\.category)).shuffled()
            for topic in topics {
                if bags[topic]?.isEmpty != false { bags[topic] = cards.filter { $0.category == topic }.shuffled() }
                if let c = bags[topic]?.popLast() { deck.append(c) }
            }
        }
        for i in entries.indices { entries[i].score = 500 }
        round = 0
        prepare()
    }

    var act: Int { round / 3 }
    var title: String { ["REAL OR FAKE", "HIGHER OR LOWER", "SPOT THE LIE", "HIGH STAKES"][act] }
    var rule: String {
        let prompt = ["Only one story is real. Find it.", "Trust your gut. Pick a side.", "Two facts. One lie. Catch it.", "Four answers. One last shot at the lead."][act]
        if local { return prompt + " Write down the letter." }
        return prompt + (act == 3 ? " Correct bets pay triple. Wrong bets lose the stake." : " Bet before you tap. A miss costs your bet.")
    }
    var maxBet: Int { act == 3 ? 600 : 300 }
    var multiplier: Int { act == 3 ? 3 : 1 }
    var leaderBefore = ""
    var headline: String {
        if local { return "WHO GOT IT?" }
        let count = entries.filter { $0.delta > 0 }.count
        if count == 0 { return "WIPEOUT!" }
        if entries.count > 1 && leaderBefore != winners { return "LEAD CHANGE!" }
        if count == entries.count { return "CLEAN SWEEP!" }
        if count == 1 { return "ONLY ONE GOT IT!" }
        return "\(count) GOT IT!"
    }
    private func clock(_ length: Double) {
        seconds = Int(ceil(length))
        until = Date().addingTimeInterval(length)
    }
    private func prepare() {
        guard let card else { return }
        choices = card.choices.count == 2 ? orderedPair(card.choices) : card.choices.shuffled()
        turn = UUID().uuidString
        for i in entries.indices { entries[i].pick = nil; entries[i].delta = 0; entries[i].bet = 0 }
        if round % 3 == 0 {
            phase = .intro
            clock(4.2)
            sound.loop(nil)
            sound.cue("slam")
            sound.cue(act == 3 ? "vo-final-round" : act == 0 ? "vo-ready" : "swell")
            publish()
        } else { ask() }
    }
    private func orderedPair(_ choices: [String]) -> [String] {
        let first = ["Higher","Faster","Longer","After","More","Over","Above"]
        return first.contains(choices[0]) ? choices : Array(choices.reversed())
    }
    private func ask() {
        phase = .ask
        clock(Double(duration))
        sound.loop(["pulse","lobby","danger","pulse"][act], act == 3 ? 0.53 : 0.38)
        sound.cue("whoosh", 0.72, pan: -0.55)
        publish()
    }

    func reveal() {
        guard phase == .ask else { return }
        phase = .locked
        clock(local ? 1.25 : 2.4)
        sound.loop(nil)
        sound.cue(local ? "swell" : "riser")
        if !local { sound.cue("drumroll", 0.48) }
        publish()
    }

    private func settle() {
        guard phase == .locked else { return }
        leaderBefore = winners
        let answer = correct, value = points, factor = multiplier
        for i in entries.indices {
            let bet = entries[i].bet
            let change = entries[i].pick == answer ? value + bet * factor : -bet
            entries[i].delta = change
            entries[i].score += change
        }
        phase = .reveal
        clock(10)
        sound.cue("boom", 0.67)
        if !local && entries.allSatisfy({ $0.delta <= 0 }) {
            sound.cue("gong", 0.64)
        } else {
            sound.cue("cheer", 0.62)
            sound.cue("coins", 0.62, pan: 0.42)
            if !local && entries.count > 1 && leaderBefore != winners { sound.cue("streak", 0.55) }
        }
        publish()
    }

    func award(_ id: String) {
        guard local, phase == .reveal, let i = entries.firstIndex(where: { $0.id == id }) else { return }
        let earned = entries[i].pick == nil
        let value = points, answer = correct
        entries[i].score += earned ? value : -value
        entries[i].delta = earned ? value : 0
        entries[i].pick = earned ? answer : nil
        sound.cue("coins")
    }

    func advance() {
        switch phase {
        case .lobby: start()
        case .ask: reveal()
        case .reveal:
            if round < 11 { round += 1; prepare() }
            else {
                phase = .finish
                sound.loop("prize", 0.58)
                sound.cue("cheer")
                let tied = entries.filter { $0.score == ranked.first?.score }.count > 1
                sound.cue(tied ? "vo-tie" : "vo-winner")
                publish()
            }
        case .intro, .locked, .finish: break
        }
    }

    func reset() {
        phase = .lobby
        deck = []
        round = 0
        for i in entries.indices { entries[i].pick = nil; entries[i].score = 500; entries[i].delta = 0; entries[i].bet = 0 }
        sound.loop("lobby")
        publish()
    }

    private func tick() {
        if confirmingExit { return }
        if phase == .ask || phase == .intro || phase == .locked || (phase == .reveal && !local && autoAdvance) {
            let n = max(0, Int(ceil(until.timeIntervalSinceNow)))
            if n != seconds {
                seconds = n
                if phase == .ask && n == 5 { sound.loop(nil); sound.cue("heartbeat"); sound.cue("hurry", 0.42) }
                if phase == .intro && n == 2 { sound.cue("riser", 0.75) }
            }
            if n == 0 {
                switch phase {
                case .intro: ask()
                case .ask: reveal()
                case .locked: settle()
                case .reveal: advance()
                default: break
                }
            }
        }
        if Date().timeIntervalSince(lastSent) >= 1.2 { publish() }
    }

    private func send(_ event: String, _ body: [String: Any]) {
        guard online, let data = try? JSONSerialization.data(withJSONObject: body) else { return }
        client?.send(channel, event: event, payloadJSON: String(decoding: data, as: UTF8.self))
    }

    private func publish() {
        lastSent = Date()
        guard !local, online else { return }
        let players: [[String: Any]] = entries.map { p in
            ["id": p.id, "name": p.name, "score": p.score, "pick": (p.pick as Any?) ?? NSNull(),
             "bet": p.bet, "delta": p.delta]
        }
        var visible: [String: Any] = [:]
        if let card, phase != .intro {
            var item: [String: Any] = ["q": card.q, "category": card.category, "choices": choices]
            if phase == .reveal || phase == .finish { item["correct"] = correct; item["fact"] = card.fact }
            visible[String(round)] = item
        }
        send("view", ["mode": title, "rule": rule, "maxBet": maxBet, "base": points, "factor": multiplier, "room": room, "teams": teams, "phase": phase.rawValue, "round": round,
                      "turn": turn, "players": players, "deck": visible, "duration": duration,
                      "until": until.timeIntervalSince1970 * 1000, "now": Date().timeIntervalSince1970 * 1000])
    }
}
