import Foundation
import SwiftUI
import AVFoundation

/// The TV owns the round clock, answers and scores. Phones use the web game's wire format.
final class BlitzHost: ObservableObject {
    struct Card: Decodable {
        let category: String
        let voice: String?
        let show: Int?
        let number: Int?
        let act: Int
        let q: String
        let fact: String
        let choices: [String]
    }
    struct Entry: Identifiable {
        let id: String
        var name: String
        var prediction: Int?
        var committed = false
        var score = 500
        var pick: Int?
        var bet = 0
        var delta = 0
    }
    struct Message: Decodable {
        let id: String
        var name: String?
        var prediction: Int?
        var join: Bool?
        var turn: String?
        var bet: Int?
        var pick: Int?
    }
    enum Phase: String { case lobby, intro, wager, ask, locked, reveal, finish }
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
    private var shows: [Int] = []
    private var polls: [Card] = []
    private var remainingPolls: [Card] = []
    @Published private(set) var poll: Card?
    var polling: Bool { poll != nil }
    var groupShow: Bool { !rex && !local && entries.count > 1 }
    var votesA: Int { entries.filter { $0.pick == 0 }.count }
    var soloMargin: Int { correct >= 1900 && correct <= 2026 ? 1 : max(1, correct / 10) }
    var fastest: Bool { !polling && act == 2 && !local }
    var timeLimit: Int { polling ? max(25,duration) : fastest ? duration / 2 + 2 : duration }
    private var usedLines: Set<String> = []
    private func remark(_ line: String) {
        if usedLines.insert(line).inserted { sound.say("mc__" + line) }
    }
    private var stories: [Card] = []
    @Published var rex = false
    private var truth = 0
    private var spoke = false
    private(set) var claim = 0
    var total: Int { rex ? 3 : 12 }
    var guess: Bool { !polling && act == 1 }
    var solo: Bool { rex && !local && entries.count == 1 }
    var rival: Int { 2000 - (entries.first?.score ?? 1000) }
    var verdict: String { rival == 1000 ? "IT’S A DRAW" : rival < 1000 ? "YOU BEAT REX" : "REX WINS" }
    var tip: String { rex ? card?.choices[claim] ?? "" : "" }
    var committed: Int { entries.filter(\.committed).count }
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
    var card: Card? { poll ?? (deck.indices.contains(round) ? deck[round] : nil) }
    var correct: Int { polling ? -1 : card?.number ?? choices.firstIndex(of: card?.choices.first ?? "") ?? -1 }
    var points: Int { rex && !local ? 0 : [100,150,200,300][act] }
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
              let pollFile = Bundle.main.url(forResource: "roomvote", withExtension: "json"),
              let pollData = try? Data(contentsOf: pollFile),
              let prompts = try? JSONDecoder().decode([Card].self, from: pollData),
              !prompts.isEmpty, prompts.allSatisfy({ $0.choices.count == 2 }),
              let path = Bundle.main.url(forResource: "rex", withExtension: "json"),
              let raw = try? Data(contentsOf: path),
              let trio = try? JSONDecoder().decode([Card].self, from: raw),
              trio.count == 3, trio.allSatisfy({ $0.choices.count == 3 }),
              let questions = try? JSONDecoder().decode([Card].self, from: data),
              Set(questions.map(\.category)).count == 12,
              (0..<10).allSatisfy({ set in questions.filter { $0.show == set }.count == 12 }),
              questions.allSatisfy({ (0..<4).contains($0.act) && Set($0.choices).count == $0.choices.count && $0.choices.count == [3,0,2,4][$0.act] })
        else { problem = "Could not load the 2026 questions."; return }
        polls = prompts
        stories = trio
        cards = questions
        sound.mute(muted)
        sound.resume()
        sound.loop("lobby", 0.26)
        sound.say("mc__welcome")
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
        guard m.turn == turn, Date() < until,
              let i = entries.firstIndex(where: { $0.id == m.id }), entries[i].pick == nil else { return }
        if phase == .wager {
            guard !entries[i].committed, let bet = m.bet, [0,100,300,600].contains(bet),
                  bet <= entries[i].score else { return }
            entries[i].bet = bet
            entries[i].committed = true
            sound.cue("coins", 0.3)
            if committed == entries.count { ask() } else { publish() }
            return
        }
        guard phase == .ask, let pick = m.pick,
              (guess ? (0...999999).contains(pick) : choices.indices.contains(pick)) else { return }
        if polling {
            guard let prediction = m.prediction, (0...entries.count).contains(prediction),
                  (pick == 0 ? prediction > 0 : prediction < entries.count) else { return }
            entries[i].prediction = prediction
        }
        let bet = act == 3 ? entries[i].bet : m.bet ?? 0
        let bets = rex ? (round == 2 ? [100,300,600] : [100,200,300]) : [0,100,300,600]
        guard bets.contains(bet), bet <= maxBet, bet <= entries[i].score else { return }
        entries[i].bet = bet
        sound.cue(bet > 0 ? "coins" : "whoosh", 0.44, pan: i.isMultiple(of: 2) ? -0.5 : 0.5)
        entries[i].pick = pick
        if locked == entries.count { reveal() } else { publish() }
    }

    func start() {
        guard !entries.isEmpty, !cards.isEmpty, phase == .lobby || phase == .finish else { return }
        usedLines.removeAll()
        poll = nil
        if rex {
            deck = stories
            truth = Int.random(in: 0..<3)
        } else {
            if shows.isEmpty { shows = Array(0..<10).shuffled() }
            let show = shows.removeLast()
            deck = []
            for act in 0..<4 {
                deck += cards.filter { $0.show == show && $0.act == act }.shuffled()
            }
        }
        for i in entries.indices { entries[i].score = rex ? 1000 : 500 }
        round = 0
        prepare()
    }

    var act: Int { round / 3 }
    var title: String { polling ? "READ THE ROOM" : rex ? "BEAT REX" : ["WHAT HAPPENED?", "CLOSEST WINS", "TRUE OR BLUFF", "HIGH STAKES"][act] }
    var rule: String {
        if rex { return "Three tips. Two lies. " + (local ? "Write down the real answer." : "Pick a stake, then a card. Win or lose your stake.") }
        if polling { return "Vote, then predict how many picked A, including you." }
        if guess && !local && entries.count == 1 { return "Get within 10% to score. For years, get within one year." }
        if guess { return local ? "Write down a number. Nearest wins." : "Enter a number. Nearest wins. Ties get full points." }
        let prompt = ["Three choices. One real answer.", "", "True or bluff? Make the call before the clock runs out.", "Four answers. One last shot at the lead."][act]
        if local { return prompt + " Write down the letter." }
        return act == 3 ? "Bet before you see each question. A hit pays triple. A miss costs your bet." : prompt + (act == 2 ? " Each hit is worth 200." : " Tap your answer to lock it in.")
    }
    var maxBet: Int { rex ? (round == 2 ? 600 : 300) : act == 3 ? 600 : 0 }
    var multiplier: Int { act == 3 ? 3 : 1 }
    var leaderBefore = ""
    var headline: String {
        if polling { return locked == 0 ? "NO VOTES" : votesA * 2 == locked ? "SPLIT DECISION" : votesA == 0 || votesA == locked ? "UNANIMOUS!" : votesA * 2 > locked ? "A TAKES IT" : "B TAKES IT" }
        if local { return "WHO GOT IT?" }
        if rex { return claim == 0 ? "REX TOLD THE TRUTH" : "REX WAS BLUFFING" }
        let count = entries.filter { $0.delta > 0 }.count
        if entries.count == 1 { return count == 0 ? "MISSED IT" : "GOT IT!" }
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
    private func startPoll() {
        if remainingPolls.isEmpty { remainingPolls = polls.shuffled() }
        poll = remainingPolls.removeLast()
        prepare()
    }

    private func prepare() {
        guard let card else { return }
        choices = polling ? card.choices : act == 2 ? ["True","Bluff"] : card.choices.shuffled()
        spoke = false
        claim = rex && round != truth ? Int.random(in: 1...2) : 0
        turn = UUID().uuidString
        for i in entries.indices { entries[i].pick = nil; entries[i].delta = 0; entries[i].bet = 0; entries[i].committed = false; entries[i].prediction = nil }
        if !polling && round % 3 == 0 {
            phase = .intro
            clock(rex ? 5.8 : 4.3)
            sound.loop(nil)
            sound.cue("slam", 0.55)
            if rex { sound.say("rex__intro") }
            else if act == 1 { remark("closest") }
            else if act == 3 && !local { remark("final") }
            else { sound.cue("swell", 0.45) }
            publish()
        } else { beginPrompt() }
    }

    private func beginPrompt() {
        if act == 3 && !local {
            phase = .wager
            clock(10)
            if round == 9 { remark("wager") } else { sound.cue("coins",0.5) }
            sound.loop("danger", 0.23)
            publish()
        } else { ask() }
    }

    private func ask() {
        turn = UUID().uuidString
        phase = .ask
        if rex { sound.say("rex__q\(round)") }
        else if let clip = card?.voice { sound.say(clip) }
        clock(Double(timeLimit))
        sound.loop(polling ? "prize" : ["pulse","lobby","danger","pulse"][act], 0.31)
        sound.cue("whoosh", 0.72, pan: -0.55)
        publish()
    }

    func reveal() {
        guard phase == .ask else { return }
        if rex && !local {
            for i in entries.indices where entries[i].pick == nil { entries[i].bet = 100 }
        }
        phase = .locked
        clock(polling ? 1.8 : fastest ? 0.85 : rex ? 2.1 : 1.55)
        sound.hush()
        sound.loop(nil)
        sound.cue(fastest ? "whoosh" : "drumroll", 0.52)
        publish()
    }

    private func settle() {
        guard phase == .locked else { return }
        leaderBefore = winners
        let answer = correct, value = points, factor = multiplier
        let actualVotes = votesA
        let canScore = locked >= 2
        let closest = entries.compactMap(\.pick).map { abs($0 - answer) }.min()
        for i in entries.indices {
            let bet = entries[i].bet
            let hit = entries[i].pick.map { pick in
                if !guess { return pick == answer }
                if entries.count == 1 { return abs(pick - answer) <= soloMargin }
                return abs(pick - answer) == closest
            } ?? false
            let change: Int
            if polling {
                let error = abs((entries[i].prediction ?? -100) - actualVotes)
                change = !canScore ? 0 : error == 0 ? 500 : error == 1 && locked >= 4 ? 200 : 0
            } else {
                change = hit ? value + bet * factor : -bet
            }
            entries[i].delta = change
            entries[i].score += change
        }
        phase = .reveal
        clock(polling ? 10 : fastest ? 5 : 7)
        sound.cue("boom", 0.43)
        if rex { sound.say("rex__a\(round)") }
        else if !local && !polling && entries.count > 1 {
            let count = entries.filter { $0.delta > 0 }.count
            let previous = leaderBefore
            if previous != winners && ranked[0].score > ranked[1].score { remark("lead") }
            else if count == entries.count { remark("sweep") }
            else if count == 1 { remark("one") }
        }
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
            if groupShow && !polling && round % 3 == 2 && round < 9 {
                startPoll()
                return
            }
            poll = nil
            if round + 1 < total { round += 1; prepare() }
            else {
                phase = .finish
                sound.loop("prize", 0.43)
                sound.cue("cheer")
                let tied = entries.filter { $0.score == ranked.first?.score }.count > 1
                if solo { sound.say(rival == 1000 ? "mc__tie" : rival < 1000 ? "rex__win" : "rex__lose") }
                else { sound.say(tied ? "mc__tie" : teams ? "mc__champ" : "mc__nye") }
                publish()
            }
        case .intro, .wager, .locked, .finish: break
        }
    }

    func reset() {
        phase = .lobby
        poll = nil
        sound.hush()
        deck = []
        round = 0
        for i in entries.indices { entries[i].pick = nil; entries[i].score = 500; entries[i].delta = 0; entries[i].bet = 0; entries[i].committed = false; entries[i].prediction = nil }
        sound.loop("lobby", 0.26)
        publish()
    }

    private func tick() {
        if confirmingExit { return }
        if rex && phase == .ask && !spoke && until.timeIntervalSinceNow <= Double(duration) - 5.9 {
            spoke = true
            sound.say("tip__\(round * 3 + claim)")
        }
        if phase == .wager || phase == .ask || phase == .intro || phase == .locked || (phase == .reveal && !local && autoAdvance) {
            let n = max(0, Int(ceil(until.timeIntervalSinceNow)))
            if n != seconds {
                seconds = n
                if phase == .ask && n == (fastest ? 3 : 5) { sound.loop(nil); sound.cue("heartbeat"); sound.cue("hurry", 0.42) }
                if phase == .intro && n == 2 { sound.cue("riser", 0.75) }
            }
            if n == 0 {
                switch phase {
                case .intro: beginPrompt()
                case .wager: ask()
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
        let hidden = phase == .wager || phase == .ask || (polling && phase == .locked)
        let players: [[String: Any]] = entries.map { p in
            let pick = hidden ? p.pick.map { _ in -1 } : p.pick
            return ["id": p.id, "name": p.name, "score": p.score, "pick": (pick as Any?) ?? NSNull(),
                    "prediction": hidden ? -1 : (p.prediction ?? -1), "committed": p.committed, "bet": hidden ? 0 : p.bet, "delta": p.delta]
        }
        var visible: [String: Any] = [:]
        if let card, phase != .intro, phase != .wager {
            var item: [String: Any] = ["q": card.q, "category": card.category, "choices": choices]
            if phase == .reveal || phase == .finish { item["correct"] = correct; item["fact"] = card.fact }
            visible[String(round)] = item
        }
        send("view", ["poll": polling, "votesA": hidden ? 0 : votesA, "mode": title, "guess": guess, "rex": rex, "tip": tip, "total": total, "rule": rule, "maxBet": maxBet, "base": points, "factor": multiplier, "room": room, "teams": teams, "phase": phase.rawValue, "round": round,
                      "turn": turn, "players": players, "deck": visible, "duration": phase == .wager ? 10 : timeLimit,
                      "until": until.timeIntervalSince1970 * 1000, "now": Date().timeIntervalSince1970 * 1000])
    }
}
