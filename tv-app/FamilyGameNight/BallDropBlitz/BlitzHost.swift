import Foundation
import SwiftUI
import AVFoundation

/// The TV owns the round clock, answers and scores. Phones use the web game's wire format.
final class BlitzHost: ObservableObject {
    struct Card: Decodable {
        let category: String
        let q: String
        let choices: [String]
    }
    struct Entry: Identifiable {
        let id: String
        var name: String
        var score = 0
        var pick: Int?
        var starRound: Int?
    }
    struct Message: Decodable {
        let id: String
        var name: String?
        var join: Bool?
        var turn: String?
        var star: Bool?
        var pick: Int?
    }
    enum Phase: String { case lobby, ask, reveal, count, finish }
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
    private let sound = BlitzSounds()
    var card: Card? { deck.indices.contains(round) ? deck[round] : nil }
    var correct: Int { choices.firstIndex(of: card?.choices.first ?? "") ?? -1 }
    var points: Int { round >= 9 ? 200 : 100 }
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
              questions.allSatisfy({ Set($0.choices).count == 4 && $0.choices.count == 4 })
        else { problem = "Could not load the 2026 questions."; return }
        cards = questions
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
        client?.shutdown()
        client = nil
    }

    func resume() { client?.reconnectIfNeeded(); tick() }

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
            sound.play("pick")
            publish()
            return
        }
        guard phase == .ask, m.turn == turn, Date() < until,
              let pick = m.pick, choices.indices.contains(pick),
              let i = entries.firstIndex(where: { $0.id == m.id }), entries[i].pick == nil else { return }
        if m.star == true && entries[i].starRound == nil { entries[i].starRound = round }
        entries[i].pick = pick
        if locked == entries.count { reveal() } else { publish() }
    }

    func start() {
        guard !entries.isEmpty, !cards.isEmpty, phase == .lobby || phase == .finish else { return }
        let topics = Set(cards.map(\.category)).shuffled()
        deck = []
        for topic in topics {
            if bags[topic]?.isEmpty != false { bags[topic] = cards.filter { $0.category == topic }.shuffled() }
            if let c = bags[topic]?.popLast() { deck.append(c) }
        }
        for i in entries.indices { entries[i].score = 0; entries[i].starRound = nil }
        round = 0
        ask()
    }

    private func ask() {
        guard let card else { return }
        choices = card.choices.shuffled()
        turn = UUID().uuidString
        for i in entries.indices { entries[i].pick = nil }
        seconds = duration
        until = Date().addingTimeInterval(Double(duration))
        phase = .ask
        sound.play(round == 9 ? "dd" : "open")
        publish()
    }

    func reveal() {
        guard phase == .ask else { return }
        let answer = correct, value = points
        for i in entries.indices where entries[i].pick == answer {
            let bonus = entries[i].starRound == round
            entries[i].score += bonus ? 2 * value : value
        }
        phase = .reveal
        sound.play("correct")
        publish()
    }

    func award(_ id: String) {
        guard local, phase == .reveal, let i = entries.firstIndex(where: { $0.id == id }) else { return }
        let earned = entries[i].pick == nil
        let delta = earned ? points : -points
        let answer = correct
        entries[i].score += delta
        entries[i].pick = earned ? answer : nil
        sound.play("pick")
    }

    func advance() {
        switch phase {
        case .lobby: start()
        case .ask: reveal()
        case .reveal:
            if round < 11 { round += 1; ask() }
            else {
                seconds = 10
                until = Date().addingTimeInterval(10)
                phase = .count
                publish()
            }
        case .count, .finish: break
        }
    }

    func reset() {
        phase = .lobby
        deck = []
        round = 0
        for i in entries.indices { entries[i].pick = nil; entries[i].score = 0; entries[i].starRound = nil }
        publish()
    }

    private func tick() {
        if phase == .ask || phase == .count {
            let n = max(0, Int(ceil(until.timeIntervalSinceNow)))
            if n != seconds {
                seconds = n
                if n > 0 && (phase == .count || n <= 3) { sound.play("pick") }
            }
            if n == 0 {
                if phase == .ask { reveal() }
                else { phase = .finish; sound.play("fanfare"); publish() }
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
             "starRound": p.starRound ?? -1]
        }
        var visible: [String: Any] = [:]
        if let card {
            var item: [String: Any] = ["q": card.q, "category": card.category, "choices": choices]
            if phase != .ask { item["correct"] = correct }
            visible[String(round)] = item
        }
        send("view", ["stars": true, "room": room, "teams": teams, "phase": phase.rawValue, "round": round,
                      "turn": turn, "players": players, "deck": visible, "duration": duration,
                      "until": until.timeIntervalSince1970 * 1000, "now": Date().timeIntervalSince1970 * 1000])
    }
}

/// Use only the effects already bundled with the family's games.
private final class BlitzSounds {
    private var samples: [String: AVAudioPlayer] = [:]
    func play(_ cue: String) {
        if samples[cue] == nil, let url = Bundle.main.url(forResource: "guysvsgals__" + cue, withExtension: "m4a") {
            samples[cue] = try? AVAudioPlayer(contentsOf: url)
        }
        samples[cue]?.currentTime = 0
        samples[cue]?.play()
    }
}
