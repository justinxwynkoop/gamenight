import SwiftUI

// Over Under on the TV: the question on a big cream card, the line in a glowing pill, MORE (hot orange) on the left and
// LESS (icy blue) on the right, and everyone along the bottom lighting up as they lock in. On the reveal the number counts
// up on a meter with the line marked, the right side is stamped, and each player drops in under the side they picked. The
// Bullseye puts everyone's guess on a number line; the winner gets a podium and fireworks. These follow the web TV
// (public/games/overunder/tv.js and overunder.css).

private enum OU {
    static let more = Color(hex: 0xFF7A1A)
    static let more2 = Color(hex: 0xFFB02E)
    static let moreDeep = Color(hex: 0xC2410C)
    static let less = Color(hex: 0x22B8F0)
    static let less2 = Color(hex: 0x3B6BFF)
    static let lessHi = Color(hex: 0x67E8F9)
    static let ink = Color(hex: 0x0C0A24)
    static let card = Color(hex: 0xFDF8EE)
    static let cardEdge = Color(hex: 0xD9CDB3)
    static let gold = Color(hex: 0xFFD23F)
    static let dim = Color(hex: 0xB9B4E0)
    static let purple = Color(hex: 0x8B5CF6)
    static let soft = Color(hex: 0x4B4470)
    static let countMs: Double = 2.4

    static var pill: LinearGradient { LinearGradient(colors: [more, purple, less], startPoint: .leading, endPoint: .trailing) }
    static func fill(_ side: String) -> LinearGradient {
        side == "more"
            ? LinearGradient(colors: [more2, more, moreDeep], startPoint: .top, endPoint: .bottom)
            : LinearGradient(colors: [lessHi, less, less2], startPoint: .top, endPoint: .bottom)
    }
    static func ordinal(_ n: Int) -> String { Standings.ordinal(n) }
}

/// The Over Under screen for the current state.
struct OverUnderContent: View {
    let state: ServerState
    let receivedAt: Date

    var body: some View {
        if let game = state.overUnder {
            OverUnderScreen(game: game, receivedAt: receivedAt)
        }
    }
}

struct OverUnderScreen: View {
    let game: OverUnderState
    let receivedAt: Date

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x1A1040), Color(hex: 0x08061A)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            RadialGradient(colors: [OU.more.opacity(0.28), .clear], center: UnitPoint(x: 0.04, y: 0.55), startRadius: 0, endRadius: 760)
                .ignoresSafeArea()
            RadialGradient(colors: [OU.less.opacity(0.26), .clear], center: UnitPoint(x: 0.96, y: 0.55), startRadius: 0, endRadius: 760)
                .ignoresSafeArea()
            if game.isOver {
                CelebrationBurst(colors: [OU.more, OU.gold, OU.less, OU.purple, .white])
                    .transition(.opacity)
            }
            VStack(spacing: 26) {
                OUHeader(game: game)
                content
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                if !game.isOver || game.players.count > 3 {
                    OUPlayersRow(game: game)
                }
            }
            .padding(.horizontal, 70)
            .padding(.top, 46)
            .padding(.bottom, 50)
        }
        .animation(.easeInOut(duration: 0.3), value: game.phase)
    }

    @ViewBuilder
    private var content: some View {
        if game.isOver {
            OUWinner(game: game)
        } else if let q = game.question {
            if game.phase == "intro" {
                OUIntro(question: q)
                    .transition(.scale.combined(with: .opacity))
            } else if q.bull {
                OUBullseye(game: game, question: q, receivedAt: receivedAt)
                    .id("bull-\(q.n)-\(game.phase)")
            } else {
                OUStage(game: game, question: q, receivedAt: receivedAt)
                    .id("q-\(q.n)-\(game.phase)")
            }
        }
    }
}

/// OVER ▲▼ UNDER
private struct OULogo: View {
    var size: CGFloat = 44
    var body: some View {
        HStack(spacing: size * 0.16) {
            Text("OVER").foregroundStyle(OU.more).shadow(color: OU.more.opacity(0.6), radius: size * 0.3)
            VStack(spacing: -size * 0.08) {
                Text("\u{25B2}")
                Text("\u{25BC}")
            }
            .font(.system(size: size * 0.4, weight: .black))
            .foregroundStyle(.white.opacity(0.9))
            Text("UNDER").foregroundStyle(OU.less).shadow(color: OU.less.opacity(0.6), radius: size * 0.3)
        }
        .font(BW.display(size))
        .lineLimit(1)
    }
}

private struct OUHeader: View {
    let game: OverUnderState
    var body: some View {
        HStack(alignment: .center, spacing: 20) {
            OULogo()
            Spacer(minLength: 30)
            if let q = game.question, !game.isOver {
                if let c = q.c, !c.isEmpty {
                    Text(c.uppercased())
                        .font(BW.body(28, .heavy))
                        .padding(.horizontal, 24).padding(.vertical, 8)
                        .background(Capsule().fill(Color.white.opacity(0.1)))
                        .overlay(Capsule().stroke(Color.white.opacity(0.25), lineWidth: 2))
                }
                Text(q.bull ? "The Bullseye" : "Question \(q.n) of \(q.regular)")
                    .font(BW.body(28, .heavy))
                    .foregroundStyle(OU.ink)
                    .padding(.horizontal, 24).padding(.vertical, 8)
                    .background(Capsule().fill(OU.gold))
                if q.double == true {
                    Text("×2 DOUBLE POINTS")
                        .font(BW.body(28, .heavy))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 24).padding(.vertical, 8)
                        .background(Capsule().fill(LinearGradient(colors: [Color(hexText: "#FF5A1F"), Color(hexText: "#FF2D55")], startPoint: .leading, endPoint: .trailing)))
                }
            }
        }
        .foregroundStyle(.white)
    }
}

/// Everyone along the bottom: locked in (never what they picked) and their score.
private struct OUPlayersRow: View {
    let game: OverUnderState
    var body: some View {
        let list = game.isReveal || game.isOver ? game.ranked : game.players
        HStack(spacing: 16) {
            ForEach(Array((game.isOver ? Array(list.dropFirst(3)) : list).enumerated()), id: \.element.id) { _, p in
                let locked = game.phase == "vote" && game.locked.contains(p.id)
                OUChip(player: p, trailing: "\(p.score)", locked: locked, waiting: game.phase == "vote" && !locked)
            }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.6)
    }
}

private struct OUChip: View {
    let player: OUPlayer
    var trailing: String? = nil
    var trailingColor: Color = .white
    var locked = false
    var waiting = false
    var size: CGFloat = 30

    var body: some View {
        HStack(spacing: 12) {
            Circle().fill(Color(playerHex: player.color)).frame(width: size * 0.8, height: size * 0.8)
                .shadow(color: Color(playerHex: player.color), radius: 6)
            Text(player.name + (locked ? " \u{1F512}" : ""))
                .font(BW.body(size, .heavy))
            if let trailing {
                Text(trailing)
                    .font(BW.display(size * 0.8))
                    .foregroundStyle(trailingColor)
                    .padding(.horizontal, 10).padding(.vertical, 2)
                    .background(Capsule().fill(Color.black.opacity(0.35)))
            }
        }
        .foregroundStyle(.white)
        .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 10)
        .background(Capsule().fill(locked ? AnyShapeStyle(LinearGradient(colors: [OU.gold.opacity(0.4), Color.white.opacity(0.12)], startPoint: .leading, endPoint: .trailing)) : AnyShapeStyle(Color.white.opacity(0.09))))
        .overlay(Capsule().stroke(locked ? OU.gold : Color.white.opacity(0.14), lineWidth: 3))
        .opacity(player.connected ? (waiting ? 0.75 : 1) : 0.45)
        .scaleEffect(locked ? 1.04 : 1)
        .animation(.spring(response: 0.35, dampingFraction: 0.55), value: locked)
    }
}

private struct OUIntro: View {
    let question: OUQuestion
    var body: some View {
        VStack(spacing: 30) {
            if question.bull {
                Image("OuBullseye").resizable().scaledToFit().frame(width: 230, height: 230)
            }
            Text(question.bull ? "THE BULLSEYE" : "QUESTION \(question.n)")
                .font(BW.display(140))
                .foregroundStyle(OU.pill)
                .shadow(color: .black.opacity(0.4), radius: 0, y: 6)
                .lineLimit(1).minimumScaleFactor(0.5)
            Text(question.bull ? "No line this time. Type your best guess: closest wins 30 points, dead on wins 50." : question.double == true ? "Double down: every point counts twice" : (question.c ?? "More or less?"))
                .font(BW.body(question.bull ? 36 : 48, .heavy))
                .foregroundStyle(question.bull ? OU.dim : .white)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 1300)
        }
    }
}

/// The count-up: how far through it is, 0 to 1, from when this view appeared.
private struct OUCount {
    let start: Date
    func progress(at date: Date) -> Double { min(1, max(0, date.timeIntervalSince(start) / OU.countMs)) }
    static func ease(_ t: Double) -> Double { 1 - pow(1 - t, 3) }
}

/// MORE | the card | LESS, during the question and its reveal.
private struct OUStage: View {
    let game: OverUnderState
    let question: OUQuestion
    let receivedAt: Date
    @State private var start = Date()

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: !game.isReveal)) { context in
            let t = OUCount(start: start).progress(at: context.date)
            let verdict = game.isReveal && t >= 1 ? game.result?.right : nil
            HStack(alignment: .top, spacing: 28) {
                OUSide(game: game, side: "more", verdict: verdict)
                OUCard(game: game, question: question, receivedAt: receivedAt, t: t)
                    .frame(maxWidth: .infinity)
                    .layoutPriority(1)
                OUSide(game: game, side: "less", verdict: verdict)
            }
        }
    }
}

private struct OUSide: View {
    let game: OverUnderState
    let side: String
    /// The right answer, once the count has landed.
    let verdict: String?

    var body: some View {
        let right = verdict == side
        let wrong = verdict != nil && !right
        ZStack(alignment: .bottom) {
            VStack(spacing: 14) {
                Image(side == "more" ? "OuMore" : "OuLess").resizable().scaledToFit().frame(width: 130, height: 130)
                    .shadow(color: .black.opacity(0.3), radius: 8, y: 8)
                Text(side == "more" ? "MORE" : "LESS")
                    .font(BW.display(64))
                    .foregroundStyle(.white)
                    .shadow(color: .black.opacity(0.25), radius: 0, y: 5)
                if verdict != nil {
                    VStack(spacing: 10) {
                        ForEach(game.pickers(side)) { pick in
                            let player = pick.player
                            let row = pick.row
                            HStack(spacing: 10) {
                                Circle().fill(Color(playerHex: player.color)).frame(width: 20, height: 20)
                                Text(player.name).font(BW.body(26, .heavy)).lineLimit(1)
                                Spacer(minLength: 6)
                                Text(row.points > 0 ? "+\(row.points)" : "\(row.points)")
                                    .font(BW.display(24))
                                    .foregroundStyle(row.right ? Color(hex: 0xB6FF9A) : Color(hex: 0xFFB4B4))
                            }
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14).padding(.vertical, 8)
                            .background(Capsule().fill(Color.black.opacity(0.35)))
                            .transition(.move(edge: .top).combined(with: .opacity))
                        }
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.vertical, 26).padding(.horizontal, 16)
            if right {
                Text(side == "more" ? "MORE!" : "LESS!")
                    .font(BW.display(62))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 22).padding(.vertical, 6)
                    .background(RoundedRectangle(cornerRadius: 16).fill(OU.ink.opacity(0.85)))
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(.white, lineWidth: 7))
                    .rotationEffect(.degrees(-12))
                    .padding(.bottom, 60)
                    .transition(.scale(scale: 3).combined(with: .opacity))
            }
        }
        .frame(width: 330)
        .frame(maxHeight: .infinity)
        .background(RoundedRectangle(cornerRadius: 34, style: .continuous).fill(OU.fill(side)))
        .overlay(RoundedRectangle(cornerRadius: 34, style: .continuous).stroke(.white, lineWidth: right ? 8 : 0))
        .shadow(color: (side == "more" ? OU.more : OU.less).opacity(right ? 0.85 : 0.35), radius: right ? 50 : 30)
        .saturation(wrong ? 0.15 : 1)
        .brightness(wrong ? -0.3 : 0)
        .scaleEffect(right ? 1.02 : (wrong ? 0.94 : 1))
        .animation(.spring(response: 0.45, dampingFraction: 0.6), value: verdict)
    }
}

/// The cream question card: the question, the line, and the clock (or, on the reveal, the meter and the fact).
private struct OUCard: View {
    let game: OverUnderState
    let question: OUQuestion
    let receivedAt: Date
    let t: Double

    var body: some View {
        VStack(spacing: 30) {
            Spacer(minLength: 0)
            Text(question.q)
                .font(BW.body(58, .heavy))
                .multilineTextAlignment(.center)
                .lineLimit(4).minimumScaleFactor(0.6)
            HStack(alignment: .center, spacing: 14) {
                Text("More or less than").font(BW.body(34, .heavy)).foregroundStyle(OU.soft)
                Text(question.lineText ?? "")
                    .font(BW.display(56))
                    .foregroundStyle(.white)
                    .lineLimit(1).minimumScaleFactor(0.5)
                    .padding(.horizontal, 28).padding(.vertical, 8)
                    .background(Capsule().fill(OU.pill))
                    .shadow(color: OU.purple.opacity(0.55), radius: 24)
                Text("?").font(BW.body(34, .heavy)).foregroundStyle(OU.soft)
            }
            if game.isReveal, let a = question.a, let line = question.line {
                OUMeter(answer: a, line: line, lineText: question.lineText ?? "", unit: question.unit, t: t)
                    .padding(.top, 20)
                if let fact = question.fact, !fact.isEmpty, t >= 1 {
                    Text(fact)
                        .font(BW.body(30, .semibold))
                        .foregroundStyle(OU.soft)
                        .multilineTextAlignment(.center)
                        .lineLimit(3).minimumScaleFactor(0.7)
                        .transition(.opacity)
                }
            } else if let timer = game.timer, game.phase == "vote" {
                HStack(spacing: 20) {
                    CountdownBar(timer: timer, receivedAt: receivedAt, tint: OU.more)
                    CountdownNumber(timer: timer, receivedAt: receivedAt, size: 54)
                        .frame(minWidth: 80, alignment: .trailing)
                }
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(OU.ink)
        .padding(.horizontal, 54).padding(.vertical, 36)
        .frame(maxHeight: .infinity)
        .background(
            RoundedRectangle(cornerRadius: 34, style: .continuous).fill(OU.card)
                .shadow(color: OU.cardEdge, radius: 0, y: 14)
                .shadow(color: .black.opacity(0.55), radius: 40, y: 20)
        )
    }
}

/// The meter: the fill grows to the answer while the number counts up; the line is marked. A log scale when the two are
/// far apart, so both show.
private struct OUMeter: View {
    let answer: Double
    let line: Double
    let lineText: String
    let unit: String?
    let t: Double

    private var big: Double { max(answer, line) }
    private var small: Double { max(min(answer, line), big / 1000) }
    private func pos(_ x: Double) -> Double {
        let v = max(0, x)
        if big / small > 25 {
            let m = small / 10
            return min(1, log10(1 + v / m) / log10(1 + big * 1.2 / m))
        }
        return min(1, v / (big * 1.2))
    }

    var body: some View {
        let now = answer * OUCount.ease(t)
        let done = t >= 1
        let past = now > line
        let shown = done ? answer : (answer == answer.rounded() ? now.rounded() : (now * 10).rounded() / 10)
        VStack(spacing: 18) {
            GeometryReader { proxy in
                let w = proxy.size.width
                ZStack(alignment: .leading) {
                    Capsule().fill(Color(hex: 0xE9E1CF))
                    Capsule()
                        .fill(past ? AnyShapeStyle(LinearGradient(colors: [OU.more2, OU.more], startPoint: .leading, endPoint: .trailing))
                              : (done ? AnyShapeStyle(LinearGradient(colors: [OU.lessHi, OU.less], startPoint: .leading, endPoint: .trailing))
                                 : AnyShapeStyle(LinearGradient(colors: [Color(hex: 0xA78BFA), OU.purple], startPoint: .leading, endPoint: .trailing))))
                        .frame(width: max(0, w * pos(now)))
                    RoundedRectangle(cornerRadius: 5).fill(OU.ink)
                        .frame(width: 10, height: 74)
                        .offset(x: w * pos(line) - 5)
                    Text("Line \(lineText)")
                        .font(BW.body(22, .heavy))
                        .padding(.horizontal, 12).padding(.vertical, 3)
                        .background(Capsule().fill(OU.gold))
                        .fixedSize()
                        .offset(x: max(0, min(w - 220, w * pos(line) - 90)), y: -58)
                }
            }
            .frame(height: 54)
            HStack(alignment: .firstTextBaseline, spacing: 16) {
                Text(OverUnderState.say(shown))
                    .font(BW.display(116))
                    .monospacedDigit()
                    .foregroundStyle(done ? (answer > line ? OU.moreDeep : Color(hex: 0x1D4ED8)) : OU.ink)
                    .lineLimit(1).minimumScaleFactor(0.4)
                if let unit, !unit.isEmpty {
                    Text(unit).font(BW.body(40, .heavy)).foregroundStyle(OU.soft).lineLimit(1)
                }
            }
            .scaleEffect(done ? 1.06 : 1)
            .animation(.spring(response: 0.35, dampingFraction: 0.45), value: done)
        }
    }
}

/// The Bullseye: the question, then everyone's guess on a number line with the answer flagged.
private struct OUBullseye: View {
    let game: OverUnderState
    let question: OUQuestion
    let receivedAt: Date

    var body: some View {
        VStack(spacing: 30) {
            Image("OuBullseye").resizable().scaledToFit().frame(width: 140, height: 140)
                .shadow(color: .black.opacity(0.4), radius: 12, y: 8)
                .padding(.top, -90)
            Text(question.q)
                .font(BW.body(58, .heavy))
                .multilineTextAlignment(.center)
                .lineLimit(3).minimumScaleFactor(0.6)
            if game.isReveal {
                HStack(alignment: .firstTextBaseline, spacing: 22) {
                    Text("The answer").font(BW.body(36, .heavy)).foregroundStyle(OU.soft)
                    Text(question.aText ?? "").font(BW.display(96)).foregroundStyle(Color(hex: 0xBE123C))
                        .lineLimit(1).minimumScaleFactor(0.5)
                }
                OUNumberLine(game: game, answer: question.a ?? 0)
                    .frame(height: 300)
                if let fact = question.fact, !fact.isEmpty {
                    Text(fact).font(BW.body(30, .semibold)).foregroundStyle(OU.soft).multilineTextAlignment(.center).lineLimit(2)
                }
            } else {
                Text("Type your best guess on your phone").font(BW.body(40, .heavy)).foregroundStyle(OU.soft)
                if let timer = game.timer, game.phase == "vote" {
                    HStack(spacing: 20) {
                        CountdownBar(timer: timer, receivedAt: receivedAt, tint: OU.more)
                        CountdownNumber(timer: timer, receivedAt: receivedAt, size: 54)
                            .frame(minWidth: 80, alignment: .trailing)
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(OU.ink)
        .padding(.horizontal, 60).padding(.vertical, 40)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(
            RoundedRectangle(cornerRadius: 34, style: .continuous).fill(OU.card)
                .shadow(color: OU.cardEdge, radius: 0, y: 14)
                .shadow(color: .black.opacity(0.55), radius: 40, y: 20)
        )
        .padding(.top, 50)
    }
}

private struct OUNumberLine: View {
    let game: OverUnderState
    let answer: Double
    @State private var shown = false

    var body: some View {
        let rows = (game.result?.rows ?? []).filter { $0.guess != nil }
        let values = [answer] + rows.compactMap(\.guess)
        let lo = values.min() ?? 0
        let hi = values.max() ?? 1
        let span = hi - lo == 0 ? max(1, hi) : hi - lo
        GeometryReader { proxy in
            let w = proxy.size.width
            let mid = proxy.size.height * 0.62
            let x = { (v: Double) -> CGFloat in w * (0.06 + 0.88 * CGFloat((v - lo) / span)) }
            ZStack(alignment: .topLeading) {
                Capsule().fill(LinearGradient(colors: [OU.less, OU.purple, OU.more], startPoint: .leading, endPoint: .trailing))
                    .frame(width: w, height: 10)
                    .position(x: w / 2, y: mid)
                ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                    if let p = game.player(id: row.id), let guess = row.guess {
                        VStack(spacing: 4) {
                            Text(p.name)
                                .font(BW.body(26, .heavy))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 14).padding(.vertical, 4)
                                .background(Capsule().fill(Color(playerHex: p.color)))
                                .overlay(Capsule().stroke(row.right ? OU.gold : .clear, lineWidth: 5))
                                .shadow(color: row.right ? OU.gold : .clear, radius: 14)
                            Text(OverUnderState.say(guess)).font(BW.body(22, .heavy)).foregroundStyle(OU.soft)
                            if row.right {
                                Text(row.exact == true ? "+50" : "+30").font(BW.display(26)).foregroundStyle(Color(hex: 0x15803D))
                            }
                        }
                        .fixedSize()
                        .position(x: x(guess), y: mid - (index % 2 == 0 ? 70 : 170))
                        .opacity(shown ? 1 : 0)
                        .offset(y: shown ? 0 : -30)
                        .animation(.spring(response: 0.5, dampingFraction: 0.6).delay(0.4 + Double(index) * 0.25), value: shown)
                    }
                }
                VStack(spacing: 2) {
                    Image("OuBullseye").resizable().scaledToFit().frame(width: 64, height: 64)
                    Text(OverUnderState.say(answer))
                        .font(BW.display(26)).foregroundStyle(.white)
                        .padding(.horizontal, 12).padding(.vertical, 2)
                        .background(Capsule().fill(Color(hex: 0xBE123C)))
                }
                .fixedSize()
                .position(x: x(answer), y: mid + 40)
            }
        }
        .onAppear { shown = true }
    }
}

private struct OUWinner: View {
    let game: OverUnderState

    var body: some View {
        let list = game.ranked
        let top = Array(list.prefix(3))
        let order: [OUPlayer] = top.count == 3 ? [top[1], top[0], top[2]] : (top.count == 2 ? [top[1], top[0]] : top)
        let names = game.winners.compactMap { game.player(id: $0)?.name }
        VStack(spacing: 18) {
            Image("OuTrophy").resizable().scaledToFit().frame(width: 190, height: 190)
                .shadow(color: OU.gold.opacity(0.7), radius: 40)
            Text(names.count > 1 ? "\(names.joined(separator: " & ")) tie!" : "\(names.first ?? "Someone") wins!")
                .font(BW.display(88))
                .foregroundStyle(OU.gold)
                .lineLimit(1).minimumScaleFactor(0.5)
            Text("Play again on a phone").font(BW.body(30, .semibold)).foregroundStyle(OU.dim)
            Spacer(minLength: 10)
            HStack(alignment: .bottom, spacing: 28) {
                ForEach(order) { p in
                    let place = game.place(of: p)
                    VStack(spacing: 12) {
                        HStack(spacing: 10) {
                            Circle().fill(Color(playerHex: p.color)).frame(width: 26, height: 26)
                            Text(p.name).font(BW.body(34, .heavy)).foregroundStyle(.white).lineLimit(1)
                        }
                        VStack(spacing: 4) {
                            Text("\(p.score)").font(BW.display(70))
                            Text(OU.ordinal(place)).font(BW.body(30, .heavy)).opacity(0.85)
                        }
                        .foregroundStyle(place == 1 ? OU.ink : .white)
                        .frame(width: 300, height: place == 1 ? 300 : (place == 2 ? 220 : 160))
                        .background(
                            UnevenRoundedRectangle(topLeadingRadius: 24, bottomLeadingRadius: 0, bottomTrailingRadius: 0, topTrailingRadius: 24)
                                .fill(place == 1 ? LinearGradient(colors: [OU.gold, Color(hex: 0xD97706)], startPoint: .top, endPoint: .bottom)
                                      : LinearGradient(colors: [OU.purple, Color(hex: 0x4C1D95)], startPoint: .top, endPoint: .bottom))
                        )
                    }
                }
            }
        }
    }
}
