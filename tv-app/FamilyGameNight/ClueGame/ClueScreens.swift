import SwiftUI

// Clue on the TV: the players down the left with how many cards each holds and whose move it is, the case in the middle
// (three face-down cards, opening when the game ends) with the suggestion being answered under it, and the record of the last
// suggestions on the right. Nobody's cards are ever shown. These follow the web TV (public/games/clue/tv.js).

private enum CL {
    static let accent = Color(hex: 0xE8B04A)
    static let dim = Color(hex: 0xA9CFC6)
    static let cardTop = Color(hex: 0x34504B)
    static let cardBottom = Color(hex: 0x223633)
    static let back = Color(hex: 0x2D4541)
}

/// The Clue screen for the current state.
struct ClueContent: View {
    let state: ServerState

    var body: some View {
        if let game = state.clueGame {
            ClueScreen(game: game)
        }
    }
}

struct ClueScreen: View {
    let game: ClueGameState

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x1D3330), Color(hex: 0x0B1514)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            RadialGradient(colors: [CL.accent.opacity(0.2), .clear], center: .top, startRadius: 0, endRadius: 800)
                .ignoresSafeArea()
            if game.isOver {
                CelebrationBurst(colors: [.white, CL.accent, Color(hex: 0x7FD6C2)])
                    .transition(.opacity)
            }
            VStack(spacing: 14) {
                HStack(alignment: .firstTextBaseline) {
                    HStack(spacing: 0) {
                        Text("C").foregroundStyle(.white)
                        Text("lue").foregroundStyle(CL.accent)
                    }
                    .font(.system(size: 54, weight: .black, design: .rounded))
                    Spacer(minLength: 30)
                    nowText
                }
                HStack(alignment: .center, spacing: 36) {
                    CLPeople(game: game).frame(width: 340)
                    CLCase(game: game).frame(maxWidth: .infinity)
                    CLRecord(game: game).frame(width: 470)
                }
                .frame(maxHeight: .infinity)
            }
            .padding(.horizontal, 80)
            .padding(.top, 50)
            .padding(.bottom, 56)
        }
        .animation(.easeInOut(duration: 0.3), value: game.phase)
    }

    /// What is going on, in the corner at the top (the bottom of a TV screen can be cut off).
    private var nowText: some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text(game.lineText.text)
                .font(.system(size: game.isOver ? 46 : 40, weight: .heavy, design: .rounded))
            Text(game.lineText.next)
                .font(.system(size: 26, weight: .semibold)).foregroundStyle(CL.dim)
        }
        .foregroundStyle(.white)
        .lineLimit(1).minimumScaleFactor(0.5)
    }
}

/// The players: colour, name, cards held (or "Your move", "Out of the case"), wins.
private struct CLPeople: View {
    let game: ClueGameState

    var body: some View {
        VStack(spacing: 12) {
            ForEach(game.players) { player in
                CLPerson(game: game, player: player)
            }
        }
    }
}

private struct CLPerson: View {
    let game: ClueGameState
    let player: ClPlayer

    var body: some View {
        let turn = game.phase == "playing" && game.turn == player.seat
        let won = game.isOver && game.winner == player.seat
        HStack(spacing: 16) {
            Circle().fill(Color(hexText: player.color)).frame(width: 60, height: 60)
            VStack(alignment: .leading, spacing: 2) {
                Text(player.name)
                    .font(.system(size: 32, weight: .heavy, design: .rounded))
                    .strikethrough(player.out)
                    .lineLimit(1).minimumScaleFactor(0.5)
                Text(sub(turn: turn, won: won))
                    .font(.system(size: 22, weight: .semibold)).foregroundStyle(CL.dim)
                    .lineLimit(1).minimumScaleFactor(0.6)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 14).padding(.horizontal, 18)
        .foregroundStyle(.white)
        .background(RoundedRectangle(cornerRadius: 22).fill(Color.white.opacity(turn || won ? 0.15 : 0.07)))
        .overlay(RoundedRectangle(cornerRadius: 22).strokeBorder(won ? Color(hex: 0xFFD54A) : (turn ? CL.accent : .clear), lineWidth: 6))
        .shadow(color: turn ? CL.accent.opacity(0.5) : .clear, radius: 24)
        .scaleEffect(turn ? 1.03 : 1)
        .opacity(player.out ? 0.45 : (player.connected ? 1 : 0.55))
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: turn)
    }

    private func sub(turn: Bool, won: Bool) -> String {
        let wins = player.wins > 0 ? " \u{00B7} \(player.wins) \(player.wins == 1 ? "win" : "wins")" : ""
        if won { return "Solved it!" + wins }
        if player.out { return "Out of the case" + wins }
        if turn { return (game.stage == "waiting" ? "Asking\u{2026}" : "Your move") + wins }
        if !player.connected { return "Away" + wins }
        return "\(player.cards) cards" + wins
    }
}

/// The case in the middle: three face-down cards (face up when the game is over) and the suggestion being answered.
private struct CLCase: View {
    let game: ClueGameState
    private let labels = ["Who", "With what", "Where"]

    var body: some View {
        VStack(spacing: 22) {
            Text(game.isOver ? "THE ANSWER" : "THE SECRET")
                .font(.system(size: 22, weight: .heavy)).kerning(3).foregroundStyle(CL.dim)
            HStack(spacing: 22) {
                ForEach(0 ..< 3, id: \.self) { index in
                    CLCardView(card: answer(index), label: labels[index], width: 190, ring: game.isOver ? CL.accent : nil)
                }
            }
            ask
        }
    }

    private func answer(_ index: Int) -> ClCard? {
        guard game.isOver, let solution = game.solution, index < solution.count else { return nil }
        return game.card(solution[index])
    }

    @ViewBuilder private var ask: some View {
        if game.isOver {
            if let last = game.last, !last.byDefault {
                panel(title: "\(game.name(seat: last.seat)) accused", cards: last.cards, result: "Right!")
            } else {
                Text("The last detective standing").font(.system(size: 30, weight: .heavy, design: .rounded)).foregroundStyle(CL.dim)
            }
        } else if let s = game.suggestion {
            panel(title: "\(game.name(seat: s.seat)) suggests", cards: s.cards,
                  result: s.waiting == nil ? game.outcome(passed: s.passed, shownBy: s.shownBy, waiting: nil) : "Waiting for \(game.name(seat: s.waiting)) to choose a card")
        } else {
            Text("\(game.name(seat: game.turn)): make a suggestion on your phone")
                .font(.system(size: 30, weight: .heavy, design: .rounded)).foregroundStyle(CL.dim)
                .multilineTextAlignment(.center)
                .padding(.vertical, 40)
        }
    }

    private func panel(title: String, cards: [Int], result: String) -> some View {
        VStack(spacing: 12) {
            Text(title).font(.system(size: 32, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.5)
            HStack(spacing: 16) {
                ForEach(cards, id: \.self) { id in
                    CLCardView(card: game.card(id), label: "", width: 140, ring: nil)
                }
            }
            Text(result)
                .font(.system(size: 28, weight: .heavy, design: .rounded)).foregroundStyle(CL.accent)
                .lineLimit(2).minimumScaleFactor(0.6).multilineTextAlignment(.center)
        }
        .foregroundStyle(.white)
        .padding(.vertical, 18).padding(.horizontal, 24)
        .frame(maxWidth: .infinity)
        .background(RoundedRectangle(cornerRadius: 26).fill(Color.white.opacity(0.06)))
    }
}

/// One card: its icon and name on a coloured card, or a face-down card with a question mark and a label.
private struct CLCardView: View {
    let card: ClCard?
    let label: String
    let width: CGFloat
    let ring: Color?

    var body: some View {
        VStack(spacing: 4) {
            Capsule().fill(card.map { Color(hexText: $0.color) } ?? Color.gray.opacity(0.6)).frame(width: width * 0.6, height: 7)
            Text(card?.icon ?? "?").font(.system(size: width * 0.36, weight: .black, design: .rounded)).opacity(card == nil ? 0.6 : 1)
            Text(card?.name ?? label)
                .font(.system(size: max(14, width * 0.12), weight: .heavy, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.6)
        }
        .padding(.vertical, width * 0.07).padding(.horizontal, width * 0.04)
        .frame(width: width)
        .foregroundStyle(card == nil ? CL.dim : .white)
        .background(RoundedRectangle(cornerRadius: 16).fill(card == nil
            ? LinearGradient(colors: [CL.back, CL.back.opacity(0.8)], startPoint: .top, endPoint: .bottom)
            : LinearGradient(colors: [CL.cardTop, CL.cardBottom], startPoint: .top, endPoint: .bottom)))
        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(ring ?? .clear, lineWidth: 5))
        .shadow(color: ring?.opacity(0.8) ?? .clear, radius: ring == nil ? 0 : 14)
    }
}

/// The record of the last suggestions and accusations, newest first.
private struct CLRecord: View {
    let game: ClueGameState

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("RECORD").font(.system(size: 22, weight: .heavy)).kerning(3).foregroundStyle(CL.dim)
            let entries = Array(game.log.suffix(6).reversed())
            if entries.isEmpty {
                Text("No suggestions yet").font(.system(size: 24, weight: .semibold)).foregroundStyle(CL.dim)
            }
            ForEach(entries) { entry in
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(game.name(seat: entry.seat))\(entry.kind == "accuse" ? " accused" : ""): \(names(entry.cards))")
                        .font(.system(size: 24, weight: .heavy, design: .rounded))
                        .lineLimit(2).minimumScaleFactor(0.6)
                    Text(result(entry))
                        .font(.system(size: 21, weight: .semibold)).foregroundStyle(CL.dim)
                        .lineLimit(1).minimumScaleFactor(0.6)
                }
                .padding(.vertical, 8).padding(.horizontal, 14)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 14).fill(entry.kind == "accuse" ? (entry.correct == true ? Color.green.opacity(0.2) : Color.red.opacity(0.2)) : Color.white.opacity(0.06)))
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
    }

    private func names(_ cards: [Int]) -> String {
        cards.compactMap { game.card($0) }.map { "\($0.icon) \($0.name)" }.joined(separator: " \u{00B7} ")
    }

    private func result(_ entry: ClLogEntry) -> String {
        if entry.kind == "accuse" { return entry.correct == true ? "Right!" : "Wrong: out of the case" }
        return game.outcome(passed: entry.passed ?? [], shownBy: entry.shownBy, waiting: nil)
    }
}
