import SwiftUI

// Card Golf on the TV: the deck, the discard pile and the card in hand on the left, every player's six cards around the
// table, and the score card between holes. Nothing here is secret. These follow the web TV
// (public/games/cardgolf/tv.js).

private enum CG {
    static let teal = Color(hex: 0x19B5A5)
    static let green = Color(hex: 0x3FA34D)
    static let gold = Color(hex: 0xF2B90F)
    static let red = Color(hex: 0xE0463A)
    static let dim = Color(hex: 0x9FD0BC)

    /// Cool for low and negative cards, hot for high ones.
    static func tone(_ value: Int) -> Color {
        if value <= 0 { return teal }
        if value <= 4 { return green }
        if value <= 8 { return Color(hex: 0xC99700) }
        return red
    }
}

/// The Card Golf screen for the current state.
struct CardGolfContent: View {
    let state: ServerState

    var body: some View {
        if let game = state.cardGolf {
            CardGolfScreen(game: game)
        }
    }
}

struct CardGolfScreen: View {
    let game: CardGolfState

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x08201A), Color(hex: 0x040E0B)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            RadialGradient(colors: [Color(hex: 0x28AA5A).opacity(0.22), .clear], center: .center, startRadius: 0, endRadius: 800)
                .ignoresSafeArea()
            if game.isOver {
                CelebrationBurst(colors: [CG.gold, CG.green, .white, CG.teal])
                    .transition(.opacity)
            }
            VStack(spacing: 20) {
                HStack(alignment: .firstTextBaseline, spacing: 24) {
                    HStack(spacing: 0) {
                        Text("Card ").foregroundStyle(.white)
                        Text("Golf").foregroundStyle(CG.gold)
                    }
                    .font(.system(size: 64, weight: .black, design: .rounded))
                    Text("HOLE \(max(1, game.hole)) OF \(game.holes)")
                        .font(.system(size: 28, weight: .heavy)).kerning(2).foregroundStyle(CG.dim)
                    Spacer()
                }
                if game.showsScoreCard {
                    CGScoreCard(game: game).frame(maxHeight: .infinity)
                } else {
                    HStack(alignment: .center, spacing: 50) {
                        CGPiles(game: game)
                        CGPlayers(game: game).frame(maxWidth: .infinity)
                    }
                    .frame(maxHeight: .infinity)
                }
                status
            }
            .padding(.horizontal, 70)
            .padding(.top, 36)
            .padding(.bottom, 30)
        }
        .animation(.easeInOut(duration: 0.3), value: game.phase)
    }

    private var status: some View {
        VStack(spacing: 6) {
            switch game.phase {
            case "over":
                Text(winnersText)
                    .font(.system(size: 60, weight: .black, design: .rounded)).foregroundStyle(.white)
                    .transition(.scale.combined(with: .opacity))
                Text("Anyone can press Play again on their phone")
                    .font(.system(size: 28, weight: .semibold)).foregroundStyle(CG.dim)
            case "holeover":
                Text("Hole \(game.hole) is over")
                    .font(.system(size: 48, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                Text("Anyone can press Next hole on their phone")
                    .font(.system(size: 28, weight: .semibold)).foregroundStyle(CG.dim)
            default:
                if game.opened {
                    Text(game.lineText.text)
                        .font(.system(size: 48, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                    Text(game.last?.text ?? "")
                        .font(.system(size: 28, weight: .semibold)).foregroundStyle(CG.dim)
                        .lineLimit(1).minimumScaleFactor(0.6)
                } else {
                    Text("Turn over two of your cards")
                        .font(.system(size: 48, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                    Text(waiting)
                        .font(.system(size: 28, weight: .semibold)).foregroundStyle(CG.dim)
                }
            }
        }
        .frame(height: 130)
    }

    private var waiting: String {
        let names = game.players.filter { $0.flipped < 2 }.map(\.name)
        return names.isEmpty ? "" : "Waiting for \(names.joined(separator: ", "))"
    }

    private var winnersText: String {
        let names = game.winners.compactMap { game.player(id: $0)?.name }
        if names.count > 1 { return "\(names.joined(separator: " and ")) tie!" }
        return "\(names.first ?? "Someone") wins!"
    }
}

/// One card: face up with its number, or face down.
private struct CGCardView: View {
    let slot: CGSlot?
    var width: CGFloat = 80
    var highlight = false

    var body: some View {
        let h = width * 1.4
        ZStack {
            if let slot, slot.up, let value = slot.value {
                RoundedRectangle(cornerRadius: width * 0.12).fill(.white)
                RoundedRectangle(cornerRadius: width * 0.09).strokeBorder(CG.tone(value).opacity(0.85), lineWidth: max(3, width * 0.05)).padding(width * 0.07)
                Text("\(value)").font(.system(size: width * 0.5, weight: .black, design: .rounded)).foregroundStyle(CG.tone(value))
            } else if slot != nil {
                RoundedRectangle(cornerRadius: width * 0.12).fill(Color(hex: 0x1F7A54))
                RoundedRectangle(cornerRadius: width * 0.12).strokeBorder(.white, lineWidth: max(3, width * 0.05))
                Text("\u{26F3}").font(.system(size: width * 0.42))
            } else {
                RoundedRectangle(cornerRadius: width * 0.12).fill(Color.white.opacity(0.08))
                RoundedRectangle(cornerRadius: width * 0.12).strokeBorder(Color.white.opacity(0.2), lineWidth: 2)
            }
        }
        .frame(width: width, height: h)
        .overlay(RoundedRectangle(cornerRadius: width * 0.12).strokeBorder(highlight ? Color.white : .clear, lineWidth: 4))
        .shadow(color: highlight ? .white.opacity(0.7) : .black.opacity(0.4), radius: highlight ? 14 : 5, y: 3)
    }
}

/// The deck, the discard pile and the card in hand.
private struct CGPiles: View {
    let game: CardGolfState

    var body: some View {
        VStack(spacing: 28) {
            pile(CGCardView(slot: CGSlot(up: false, value: nil), width: 150), "DECK \u{00B7} \(game.drawCount)")
            pile(CGCardView(slot: game.discardTop.map { CGSlot(up: true, value: $0) }, width: 150), "DISCARD")
            if let held = game.held {
                pile(CGCardView(slot: CGSlot(up: true, value: held.value), width: 150, highlight: true), "IN HAND")
                    .transition(.scale.combined(with: .opacity))
            }
        }
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: game.held)
    }

    private func pile(_ card: CGCardView, _ label: String) -> some View {
        VStack(spacing: 8) {
            card
            Text(label).font(.system(size: 22, weight: .heavy)).kerning(2).foregroundStyle(CG.dim)
        }
    }
}

/// Every player's six cards, in up to three columns of tiles.
private struct CGPlayers: View {
    let game: CardGolfState

    var body: some View {
        let count = game.players.count
        let columns = count <= 3 ? max(1, count) : (count == 4 ? 2 : 3)
        let width: CGFloat = count <= 2 ? 120 : (count <= 4 ? 100 : 84)
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 24), count: columns), spacing: 24) {
            ForEach(game.players) { p in
                tile(p, width: width)
            }
        }
    }

    private func tile(_ p: CGPlayer, width: CGFloat) -> some View {
        let turn = game.phase == "playing" && game.turn == p.seat
        let finisher = game.phase == "playing" && game.finisher == p.seat
        return VStack(spacing: 10) {
            HStack(spacing: 8) {
                Circle().fill(Color(hexText: p.color)).frame(width: 24, height: 24)
                Text(p.name).font(.system(size: 30, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
            }
            VStack(spacing: width * 0.12) {
                ForEach(0 ..< 2, id: \.self) { row in
                    HStack(spacing: width * 0.12) {
                        ForEach(0 ..< 3, id: \.self) { col in
                            let i = row * 3 + col
                            CGCardView(slot: p.grid.indices.contains(i) ? p.grid[i] : nil, width: width, highlight: matched(p, col))
                        }
                    }
                }
            }
            Text("showing \(p.visible)\(game.hole > 1 ? "  \u{00B7}  total \(p.total)" : "")")
                .font(.system(size: 22, weight: .bold)).foregroundStyle(CG.dim)
        }
        .foregroundStyle(.white)
        .padding(.vertical, 16).padding(.horizontal, 14)
        .background(RoundedRectangle(cornerRadius: 24).fill(Color.white.opacity(turn ? 0.15 : 0.06)))
        .overlay(RoundedRectangle(cornerRadius: 24).strokeBorder(turn ? .white : (finisher ? CG.gold : .clear), lineWidth: 4))
        .scaleEffect(turn ? 1.03 : 1)
        .opacity(p.connected ? 1 : 0.55)
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: turn)
    }

    /// A column whose two cards are both face up and equal scores nothing.
    private func matched(_ p: CGPlayer, _ col: Int) -> Bool {
        guard p.grid.count == 6 else { return false }
        let a = p.grid[col], b = p.grid[col + 3]
        return a.up && b.up && a.value != nil && a.value == b.value
    }
}

/// The score card: a row per player, a column per hole, and the total.
private struct CGScoreCard: View {
    let game: CardGolfState

    var body: some View {
        let holesPlayed = game.players.map { $0.scores.count }.max() ?? 0
        let best = game.players.map(\.total).min() ?? 0
        VStack(spacing: 8) {
            ForEach(game.players) { p in
                HStack(spacing: 0) {
                    Text(p.name).font(.system(size: 34, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
                        .frame(width: 280, alignment: .leading)
                    ForEach(0 ..< holesPlayed, id: \.self) { i in
                        Text(p.scores.indices.contains(i) ? "\(p.scores[i])" : "")
                            .font(.system(size: 28, weight: .semibold)).foregroundStyle(CG.dim)
                            .frame(width: 64)
                    }
                    Text("\(p.total)").font(.system(size: 44, weight: .black, design: .rounded))
                        .foregroundStyle(p.total == best ? CG.gold : .white)
                        .frame(width: 120, alignment: .trailing)
                }
                .padding(.vertical, 10).padding(.horizontal, 20)
                .background(RoundedRectangle(cornerRadius: 18).fill(Color.white.opacity(p.total == best ? 0.16 : 0.06)))
            }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: 1100)
        .frame(maxHeight: .infinity)
    }
}
