import SwiftUI

// No-Brainer on the TV: the question and its four answers in the middle, the clock under them, and everyone's brain down the
// right side, filled with the brain cells they have left. At the answer the right one lights up, everyone's name sits under the
// answer they chose, and whoever missed gets a DUH! and loses brain cells. A big "Question 3" before each question, and the
// standings with a crowned brain at the end. What is happening now is at the top: the bottom of a TV screen can be cut off.
// These follow the web TV (public/games/nobrainer/tv.js and nobrainer.css).

enum NB {
    static let bgTop = Color(hex: 0x1D0B3A)
    static let bgBottom = Color(hex: 0x0B0420)
    static let pink = Color(hex: 0xFF4FA3)
    static let brain = Color(hex: 0xFF7AC0)
    static let brainEmpty = Color(hex: 0x4B3F63)
    static let fold = Color(hex: 0x2A0F2F)
    static let lime = Color(hex: 0xB6FF3B)
    static let ink = Color(hex: 0x170726)
    static let dim = Color(hex: 0xB9A7DA)
    static let red = Color(hex: 0xFF5A5F)
    static let good = Color(hex: 0x3DF29B)
    static let plum = Color(hex: 0x5B1A72)
    /// The four answers: pink, cyan, sunshine, orange.
    static let choices: [Color] = [Color(hex: 0xFF4FA3), Color(hex: 0x22D3EE), Color(hex: 0xFACC15), Color(hex: 0xFB923C)]
    static let letters = ["A", "B", "C", "D"]
    static func levelColor(_ level: Int) -> Color {
        switch level {
        case 1: return Color(hex: 0xFF7AC0)
        case 3: return Color(hex: 0xFDE047)
        default: return Color(hex: 0x67E8F9)
        }
    }
    static func choiceColor(_ i: Int) -> Color { choices[i % choices.count] }
}

/// The No-Brainer screen for the current state.
struct NoBrainerContent: View {
    let state: ServerState

    var body: some View {
        if let game = state.noBrainer {
            NoBrainerScreen(game: game)
        }
    }
}

struct NoBrainerScreen: View {
    let game: NoBrainerState
    @State private var receivedAt = Date()

    var body: some View {
        ZStack {
            NBBackground(over: game.isOver)
            if game.isOver {
                CelebrationBurst(colors: [NB.pink, NB.brain, Color(hex: 0x22D3EE), Color(hex: 0xFACC15), .white, NB.lime])
                    .transition(.opacity)
            }
            VStack(spacing: 26) {
                NBTopBar(game: game)
                content
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .padding(.horizontal, 80)
            .padding(.top, 50)
            .padding(.bottom, 56)
        }
        .animation(.easeInOut(duration: 0.3), value: game.phase)
        .onChange(of: game.timer) { _, _ in receivedAt = Date() }
        .onAppear { receivedAt = Date() }
    }

    @ViewBuilder private var content: some View {
        switch game.phase {
        case "over":
            NBFinal(game: game)
        case "intro":
            HStack(alignment: .top, spacing: 40) {
                NBIntro(game: game).frame(maxWidth: .infinity, maxHeight: .infinity)
                NBSidebar(game: game).frame(width: 470)
            }
        default:
            HStack(alignment: .top, spacing: 40) {
                NBQuestionArea(game: game, receivedAt: receivedAt).frame(maxWidth: .infinity, maxHeight: .infinity)
                NBSidebar(game: game).frame(width: 470)
            }
        }
    }
}

/// Deep violet with a faint grid on the wall, a pink glow on the left and a cyan one bottom right.
private struct NBBackground: View {
    let over: Bool

    var body: some View {
        ZStack {
            LinearGradient(colors: [over ? Color(hex: 0x2A0D52) : NB.bgTop, NB.bgBottom], startPoint: .topLeading, endPoint: .bottomTrailing)
            Canvas { context, size in
                let step: CGFloat = 54
                var path = Path()
                var x: CGFloat = 0
                while x <= size.width { path.move(to: CGPoint(x: x, y: 0)); path.addLine(to: CGPoint(x: x, y: size.height)); x += step }
                var y: CGFloat = 0
                while y <= size.height { path.move(to: CGPoint(x: 0, y: y)); path.addLine(to: CGPoint(x: size.width, y: y)); y += step }
                context.stroke(path, with: .color(.white.opacity(0.035)), lineWidth: 1)
            }
            RadialGradient(colors: [NB.pink.opacity(over ? 0.35 : 0.22), .clear], center: UnitPoint(x: 0.3, y: 0.45), startRadius: 0, endRadius: 900)
            RadialGradient(colors: [Color(hex: 0x22D3EE).opacity(0.13), .clear], center: UnitPoint(x: 0.92, y: 0.92), startRadius: 0, endRadius: 700)
        }
        .ignoresSafeArea()
    }
}

// MARK: - The brain

/// The outline of the brain: two lobes, mirrored down the middle, drawn in a 64 x 56 box and scaled to fit.
struct NBBrainShape: Shape {
    func path(in rect: CGRect) -> Path {
        let sx = rect.width / 64, sy = rect.height / 56
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + x * sx, y: rect.minY + y * sy) }
        var path = Path()
        path.move(to: p(32, 9))
        let curves: [(CGFloat, CGFloat, CGFloat, CGFloat, CGFloat, CGFloat)] = [
            (29, 7, 26, 6, 20, 6), (14, 6, 10, 10, 10, 15), (5, 16, 2, 20, 2, 25), (2, 29, 4, 32, 7, 34),
            (6, 40, 10, 46, 17, 46), (19, 50, 23, 52, 27, 51), (29, 51, 31, 50, 32, 49),
            (33, 50, 35, 51, 37, 51), (41, 52, 45, 50, 47, 46), (54, 46, 58, 40, 57, 34), (60, 32, 62, 29, 62, 25),
            (62, 20, 59, 16, 54, 15), (54, 10, 50, 6, 44, 6), (38, 6, 35, 7, 32, 9),
        ]
        for c in curves { path.addCurve(to: p(c.4, c.5), control1: p(c.0, c.1), control2: p(c.2, c.3)) }
        path.closeSubpath()
        return path
    }
}

/// The brain's folds: down the middle, and four squiggles in each lobe.
struct NBBrainFolds: Shape {
    func path(in rect: CGRect) -> Path {
        let sx = rect.width / 64, sy = rect.height / 56
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: rect.minX + x * sx, y: rect.minY + y * sy) }
        let folds: [[CGFloat]] = [
            [32, 11, 30, 21, 34, 30, 32, 47], [12, 22, 17, 20, 20, 24, 24, 21], [10, 32, 15, 30, 18, 35, 24, 31], [18, 40, 22, 37, 25, 41, 28, 38], [20, 13, 22, 17, 26, 16, 27, 20],
            [52, 22, 47, 20, 44, 24, 40, 21], [54, 32, 49, 30, 46, 35, 40, 31], [46, 40, 42, 37, 39, 41, 36, 38], [44, 13, 42, 17, 38, 16, 37, 20],
        ]
        var path = Path()
        for f in folds {
            path.move(to: p(f[0], f[1]))
            path.addCurve(to: p(f[6], f[7]), control1: p(f[2], f[3]), control2: p(f[4], f[5]))
        }
        return path
    }
}

/// A brain filled from the bottom up to `fill` (0 to 1): a full head of brain cells is all pink, a drained one is grey.
struct NBBrain: View {
    let fill: Double
    var width: CGFloat = 60

    var body: some View {
        let h = width * 56 / 64
        let f = min(1, max(0, fill))
        ZStack {
            NBBrainShape().fill(NB.brainEmpty)
            NBBrainShape().fill(NB.brain)
                .mask(alignment: .bottom) {
                    Rectangle().frame(height: h * (4 + 48 * f) / 56)
                }
            NBBrainFolds().stroke(NB.fold.opacity(0.55), style: StrokeStyle(lineWidth: max(1, width * 2.6 / 64), lineCap: .round))
            NBBrainShape().stroke(NB.fold, style: StrokeStyle(lineWidth: max(1.5, width * 3 / 64), lineJoin: .round))
        }
        .frame(width: width, height: h)
        .animation(.easeOut(duration: 0.8), value: f)
    }
}

// MARK: - The top bar

private struct NBTopBar: View {
    let game: NoBrainerState

    var body: some View {
        HStack(alignment: .center, spacing: 28) {
            HStack(spacing: 0) {
                Text("No-").foregroundStyle(.white)
                Text("Brainer").foregroundStyle(NB.pink)
            }
            .font(BW.display(64))
            .shadow(color: NB.plum, radius: 0, x: 0, y: 5)
            Spacer(minLength: 20)
            now
        }
    }

    @ViewBuilder private var now: some View {
        switch game.phase {
        case "reveal":
            Text(game.lineText.next)
                .font(BW.body(42, .heavy))
                .foregroundStyle((game.reveal?.missed ?? 0) > 0 ? Color(hex: 0xFFD1E6) : NB.good)
                .lineLimit(1).minimumScaleFactor(0.5)
        case "over":
            Text("Play again on a phone").font(BW.body(36, .heavy)).foregroundStyle(Color(hex: 0xE9DCFF))
        case "intro":
            Text("\(game.number) of \(game.total)").font(BW.title(38)).foregroundStyle(Color(hex: 0xE9DCFF))
        default:
            HStack(spacing: 22) {
                Text("Question \(game.number) of \(game.total)").font(BW.title(36)).foregroundStyle(Color(hex: 0xE9DCFF))
                if let q = game.question { NBLevelBadge(question: q, size: 28) }
            }
        }
    }
}

/// "GIMME  miss it: -3"
struct NBLevelBadge: View {
    let question: NBQuestion
    var size: CGFloat = 28

    var body: some View {
        HStack(spacing: size * 0.5) {
            Text(question.levelName.uppercased()).font(BW.body(size, .black))
            Text("miss it: \u{2212}\(question.cost)").font(BW.body(size * 0.9, .heavy)).opacity(0.8)
        }
        .foregroundStyle(NB.ink)
        .padding(.horizontal, size * 0.8).padding(.vertical, size * 0.25)
        .background(Capsule().fill(NB.levelColor(question.level)))
        .shadow(color: NB.levelColor(question.level).opacity(0.5), radius: size * 0.8)
    }
}

// MARK: - Before a question

private struct NBIntro: View {
    let game: NoBrainerState

    var body: some View {
        VStack(spacing: 26) {
            Text("QUESTION").font(BW.title(40)).kerning(12).foregroundStyle(NB.dim)
            Text("\(game.number)")
                .font(BW.display(260))
                .foregroundStyle(.white)
                .shadow(color: NB.plum, radius: 0, x: 0, y: 12)
                .shadow(color: NB.pink.opacity(0.7), radius: 50)
            if let q = game.question {
                Text(q.cat).font(BW.body(52, .black)).foregroundStyle(.white)
                NBLevelBadge(question: q, size: 44)
                Text(q.final == true ? "Final question: a miss costs \(q.cost)!" : q.level == 1 ? "Everybody knows this one\u{2026}" : (q.level == 3 ? "A tough one: it only costs 1 to miss" : "You really should know this"))
                    .font(BW.body(34, .heavy)).foregroundStyle(NB.dim)
            }
        }
        .transition(.scale(scale: 0.9).combined(with: .opacity))
    }
}

// MARK: - The question, and the answer

private struct NBQuestionArea: View {
    let game: NoBrainerState
    let receivedAt: Date

    var body: some View {
        VStack(spacing: 28) {
            if let q = game.question {
                NBQuestionCard(question: q, revealed: game.phase == "reveal")
                NBChoiceGrid(game: game, question: q)
                    .frame(maxHeight: .infinity)
                if game.phase == "reveal" {
                    if let fact = q.fact {
                        (Text("Did you know? ").foregroundColor(NB.lime) + Text(fact).foregroundColor(Color(hex: 0xE9DCFF)))
                            .font(BW.body(32, .semibold))
                            .lineLimit(2).minimumScaleFactor(0.6)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 30).padding(.vertical, 18)
                            .background(RoundedRectangle(cornerRadius: 22).fill(Color.white.opacity(0.07)))
                            .transition(.opacity)
                    }
                } else if let timer = game.timer {
                    HStack(spacing: 24) {
                        CountdownBar(timer: timer, receivedAt: receivedAt, tint: NB.lime)
                        CountdownNumber(timer: timer, receivedAt: receivedAt, size: 60)
                            .foregroundStyle(.white)
                            .frame(minWidth: 90, alignment: .trailing)
                    }
                }
            }
        }
    }
}

private struct NBQuestionCard: View {
    let question: NBQuestion
    let revealed: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(revealed ? question.cat.uppercased() : "\(question.cat.uppercased()) \u{00B7} \(question.levelName.uppercased())")
                .font(BW.body(26, .black)).kerning(3).foregroundStyle(Color(hex: 0x8A3FB8))
            Text(question.text ?? "")
                .font(BW.title(54))
                .foregroundStyle(NB.ink)
                .lineLimit(3).minimumScaleFactor(0.5)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 44).padding(.vertical, 30)
        .background(RoundedRectangle(cornerRadius: 34).fill(LinearGradient(colors: [.white, Color(hex: 0xF1E9FF)], startPoint: .top, endPoint: .bottom)))
        .shadow(color: NB.plum, radius: 0, x: 0, y: 10)
        .shadow(color: .black.opacity(0.45), radius: 30, y: 18)
    }
}

private struct NBChoiceGrid: View {
    let game: NoBrainerState
    let question: NBQuestion

    var body: some View {
        let choices = question.choices ?? []
        let columns = choices.count == 3 ? 3 : 2
        let rows = Int((Double(choices.count) / Double(columns)).rounded(.up))
        VStack(spacing: 26) {
            ForEach(0 ..< max(1, rows), id: \.self) { r in
                HStack(spacing: 26) {
                    ForEach(0 ..< columns, id: \.self) { c in
                        let i = r * columns + c
                        if i < choices.count {
                            NBChoice(index: i, text: choices[i], correct: question.correct, pickers: game.phase == "reveal" ? game.pickers(of: i) : [])
                        } else {
                            Color.clear
                        }
                    }
                }
            }
        }
    }
}

private struct NBChoice: View {
    let index: Int
    let text: String
    /// The right answer's index, once revealed.
    let correct: Int?
    let pickers: [NBPlayer]

    var body: some View {
        let color = NB.choiceColor(index)
        let revealed = correct != nil
        let isRight = correct == index
        let shape = RoundedRectangle(cornerRadius: 28, style: .continuous)
        HStack(spacing: 24) {
            Text(isRight ? "\u{2713}" : NB.letters[index % 4])
                .font(BW.display(38))
                .foregroundStyle(isRight ? Color(hex: 0x0A8F55) : NB.ink)
                .frame(width: 76, height: 76)
                .background(RoundedRectangle(cornerRadius: 18).fill(isRight ? .white : color))
            Text(text)
                .font(BW.body(42, .heavy))
                .foregroundStyle(isRight ? NB.ink : .white)
                .lineLimit(2).minimumScaleFactor(0.5)
            Spacer(minLength: 0)
        }
        .opacity(revealed && !isRight ? 0.35 : 1)
        .padding(.horizontal, 28)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(shape.fill(isRight ? color : (revealed ? Color.white.opacity(0.03) : color.opacity(0.22))))
        .overlay(shape.strokeBorder(isRight ? .white : color.opacity(revealed ? 0.35 : 1), lineWidth: isRight ? 7 : 5))
        .shadow(color: isRight ? color.opacity(0.8) : .clear, radius: 40)
        .scaleEffect(isRight ? 1.03 : 1)
        .overlay(alignment: .bottomTrailing) {
            if !pickers.isEmpty {
                HStack(spacing: 8) {
                    ForEach(pickers) { p in
                        Text(p.name)
                            .font(BW.body(22, .black))
                            .foregroundStyle(NB.ink)
                            .padding(.horizontal, 14).padding(.vertical, 4)
                            .background(Capsule().fill(Color(hexText: p.color)))
                            .shadow(color: .black.opacity(0.4), radius: 6, y: 3)
                    }
                }
                .offset(x: -22, y: 18)
            }
        }
        .animation(.spring(response: 0.45, dampingFraction: 0.6), value: correct)
    }
}

// MARK: - Everyone's brain

private struct NBSidebar: View {
    let game: NoBrainerState

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("BRAIN CELLS").font(BW.body(24, .black)).kerning(4).foregroundStyle(NB.dim)
            ForEach(game.standings) { p in
                NBSideRow(game: game, player: p)
            }
            Spacer(minLength: 0)
        }
        .animation(.spring(response: 0.5, dampingFraction: 0.8), value: game.standings.map(\.id))
    }
}

private struct NBSideRow: View {
    let game: NoBrainerState
    let player: NBPlayer

    var body: some View {
        let pick = game.phase == "reveal" ? game.pick(for: player.id) : nil
        let missed = pick?.missed ?? false
        let knew = pick != nil && !missed && pick?.choice == game.question?.correct
        let locked = game.phase == "question" && player.answered
        HStack(spacing: 14) {
            NBBrain(fill: game.fill(player), width: 58)
            Circle().fill(Color(hexText: player.color)).frame(width: 18, height: 18)
            Text(player.name).font(BW.body(32, .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
            Spacer(minLength: 6)
            if missed {
                Text("DUH!")
                    .font(BW.display(26))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 10).padding(.vertical, 2)
                    .background(RoundedRectangle(cornerRadius: 8).fill(NB.red))
                    .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(.white, lineWidth: 3))
                    .rotationEffect(.degrees(-12))
                    .transition(.scale(scale: 2.4).combined(with: .opacity))
                if let lost = pick?.lost, lost > 0 {
                    Text("\u{2212}\(lost)").font(BW.display(30)).foregroundStyle(NB.red)
                }
            }
            if (pick?.gained ?? 0) > 0 {
                Text("+1").font(BW.display(30)).foregroundStyle(NB.lime)
            }
            Text("\(player.brains)").font(BW.display(40)).foregroundStyle(.white).monospacedDigit()
            if game.phase == "question" {
                Text(locked ? "\u{2713}" : "\u{2026}").font(BW.body(34, .black)).foregroundStyle(NB.lime).frame(width: 34)
            }
        }
        .padding(.horizontal, 20).padding(.vertical, 12)
        .background(RoundedRectangle(cornerRadius: 22).fill(rowFill(missed: missed, knew: knew, locked: locked)))
        .opacity(player.connected ? 1 : 0.5)
        .animation(.spring(response: 0.4, dampingFraction: 0.6), value: missed)
    }

    private func rowFill(missed: Bool, knew: Bool, locked: Bool) -> Color {
        if missed { return NB.red.opacity(0.22) }
        if knew { return NB.good.opacity(0.16) }
        if locked { return NB.lime.opacity(0.14) }
        return Color.white.opacity(0.06)
    }
}

// MARK: - The end

private struct NBFinal: View {
    let game: NoBrainerState

    var body: some View {
        let champ = game.winners.first.flatMap { game.player(id: $0) }
        HStack(spacing: 70) {
            VStack(spacing: 14) {
                Text("\u{1F451}").font(.system(size: 110)).offset(y: 40).zIndex(1)
                NBBrain(fill: champ.map { game.fill($0) } ?? 1, width: 380)
                    .shadow(color: NB.brain.opacity(0.55), radius: 50)
                Text(winnersText).font(BW.display(76)).foregroundStyle(.white)
                    .shadow(color: NB.plum, radius: 0, x: 0, y: 8)
                    .lineLimit(1).minimumScaleFactor(0.5)
                if let champ {
                    Text("\(champ.brains) of \(game.startBrains) brain cells left").font(BW.body(36, .heavy)).foregroundStyle(Color(hex: 0xFFD1E6))
                }
            }
            .frame(maxWidth: .infinity)
            VStack(spacing: 16) {
                ForEach(game.standings) { p in
                    NBStandingRow(player: p, game: game, won: game.winners.contains(p.id))
                }
            }
            .frame(maxWidth: .infinity)
        }
    }

    private var winnersText: String {
        let names = game.winnerNames
        if names.count > 1 { return "\(names.joined(separator: " & ")) tie!" }
        return "\(names.first ?? "Someone") wins!"
    }
}

private struct NBStandingRow: View {
    let player: NBPlayer
    let game: NoBrainerState
    let won: Bool

    var body: some View {
        HStack(spacing: 22) {
            Text("\(player.rank)").font(BW.display(34)).foregroundStyle(NB.dim).frame(width: 50)
            NBBrain(fill: game.fill(player), width: 62)
            Text(player.name).font(BW.body(36, .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.6)
            Spacer(minLength: 10)
            Text(player.misses == 1 ? "1 miss" : "\(player.misses) misses").font(BW.body(26, .semibold)).foregroundStyle(NB.dim)
            Text("\(player.brains)").font(BW.display(44)).foregroundStyle(.white).monospacedDigit()
        }
        .padding(.horizontal, 26).padding(.vertical, 14)
        .background(RoundedRectangle(cornerRadius: 22).fill(won ? NB.brain.opacity(0.25) : Color.white.opacity(0.08)))
        .overlay(RoundedRectangle(cornerRadius: 22).strokeBorder(won ? NB.brain : .clear, lineWidth: 4))
        .overlay(alignment: .leading) { Rectangle().fill(Color(hexText: player.color)).frame(width: 8).clipShape(RoundedRectangle(cornerRadius: 4)) }
    }
}
