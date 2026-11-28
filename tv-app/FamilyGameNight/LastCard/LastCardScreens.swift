import SwiftUI

// Last Card on the TV: the top card and the draw pile in the middle, everyone's card counts down the side, and what just
// happened underneath. Hands stay on the phones: the TV never sees a card in one. These follow the web TV
// (public/games/lastcard/tv.js).

private enum LC {
    static let red = Color(hex: 0xE53935)
    static let yellow = Color(hex: 0xFDD835)
    static let green = Color(hex: 0x43A047)
    static let blue = Color(hex: 0x1E88E5)
    static let ink = Color(hex: 0x0E1330)
    static let dim = Color(hex: 0xAEB7E6)

    static func color(_ name: String?) -> Color {
        switch name {
        case "red": return red
        case "yellow": return yellow
        case "green": return green
        case "blue": return blue
        default: return .white
        }
    }
    static func symbol(_ card: LCCard) -> String {
        switch card.kind {
        case "skip": return "\u{2298}"
        case "reverse": return "\u{21C4}"
        case "draw2": return "+2"
        case "wild": return "\u{2605}"
        case "wild4": return "+4"
        default: return card.kind
        }
    }
}

/// The Last Card screen for the current state.
struct LastCardContent: View {
    let state: ServerState

    var body: some View {
        if let game = state.lastCard {
            LastCardScreen(game: game)
        }
    }
}

struct LastCardScreen: View {
    let game: LastCardState

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x0B1230), Color(hex: 0x060A1C)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            RadialGradient(colors: [Color(hex: 0x2878FF).opacity(0.22), .clear], center: .center, startRadius: 0, endRadius: 800)
                .ignoresSafeArea()
            if game.isOver {
                CelebrationBurst(colors: [LC.red, LC.yellow, LC.green, LC.blue])
                    .transition(.opacity)
            }
            VStack(spacing: 20) {
                HStack(spacing: 0) {
                    Text("Last ").foregroundStyle(.white)
                    Text("Card").foregroundStyle(LC.yellow)
                }
                .font(.system(size: 64, weight: .black, design: .rounded))
                HStack(alignment: .center, spacing: 60) {
                    LCTable(game: game).frame(maxWidth: .infinity)
                    LCPlayerList(game: game)
                }
                .frame(maxHeight: .infinity)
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
            if game.isOver {
                Text("\(game.player(id: game.winner)?.name ?? "Someone") wins!")
                    .font(.system(size: 60, weight: .black, design: .rounded))
                    .foregroundStyle(.white)
                    .transition(.scale.combined(with: .opacity))
                Text("Anyone can press Play again on their phone")
                    .font(.system(size: 28, weight: .semibold)).foregroundStyle(LC.dim)
            } else {
                Text(game.lineText.text)
                    .font(.system(size: 48, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                Text(catchLine)
                    .font(.system(size: 28, weight: .semibold)).foregroundStyle(LC.dim)
                    .lineLimit(1).minimumScaleFactor(0.6)
            }
        }
        .frame(height: 130)
        .animation(.spring(response: 0.45, dampingFraction: 0.7), value: game.isOver)
    }

    private var catchLine: String {
        let what = game.last?.text ?? ""
        if let name = game.player(id: game.catchable)?.name {
            return "\(name) has one card left and has not called! \(what)"
        }
        return what
    }
}

/// A card face: its colour, a white oval and the number or symbol.
private struct LCCardView: View {
    let card: LCCard
    var width: CGFloat = 200

    var body: some View {
        let h = width * 1.43
        let face: AnyShapeStyle = card.color == "wild"
            ? AnyShapeStyle(AngularGradient(colors: [LC.red, LC.blue, LC.green, LC.yellow, LC.red], center: .center))
            : AnyShapeStyle(LC.color(card.color))
        ZStack {
            RoundedRectangle(cornerRadius: width * 0.12).fill(.white)
            RoundedRectangle(cornerRadius: width * 0.09).fill(face).padding(width * 0.06)
            Ellipse().fill(card.color == "wild" ? LC.ink : Color.white.opacity(0.92))
                .frame(width: width * 0.78, height: h * 0.52)
                .rotationEffect(.degrees(-24))
            Text(LC.symbol(card))
                .font(.system(size: width * 0.44, weight: .black, design: .rounded))
                .foregroundStyle(card.color == "wild" ? .white : LC.color(card.color))
        }
        .frame(width: width, height: h)
        .shadow(color: .black.opacity(0.45), radius: 8, y: 5)
    }
}

/// The back of a card (the draw pile).
private struct LCCardBack: View {
    var width: CGFloat = 140
    var body: some View {
        let h = width * 1.43
        ZStack {
            RoundedRectangle(cornerRadius: width * 0.12).fill(.white)
            RoundedRectangle(cornerRadius: width * 0.09).fill(Color(hex: 0x14171F)).padding(width * 0.06)
            Ellipse().fill(LC.red).frame(width: width * 0.7, height: h * 0.5).rotationEffect(.degrees(-24))
            Text("LAST").font(.system(size: width * 0.2, weight: .black, design: .rounded)).foregroundStyle(LC.yellow).rotationEffect(.degrees(-24))
        }
        .frame(width: width, height: h)
        .shadow(color: .black.opacity(0.45), radius: 8, y: 5)
    }
}

/// The middle of the table: the draw pile, the direction of play, and the top card ringed in the colour to match.
private struct LCTable: View {
    let game: LastCardState

    var body: some View {
        HStack(spacing: 60) {
            VStack(spacing: 10) {
                LCCardBack()
                Text("\(game.drawCount) to draw").font(.system(size: 26, weight: .heavy)).foregroundStyle(LC.dim)
            }
            Text(game.dir == -1 ? "\u{21BA}" : "\u{21BB}")
                .font(.system(size: 80, weight: .bold)).foregroundStyle(LC.dim)
            if let top = game.top {
                LCCardView(card: top, width: 240)
                    .padding(18)
                    .overlay(RoundedRectangle(cornerRadius: 36).strokeBorder(LC.color(game.color), lineWidth: 10))
                    .shadow(color: LC.color(game.color).opacity(0.6), radius: 40)
                    .id(top.id)
                    .transition(.asymmetric(insertion: .move(edge: .top).combined(with: .scale(scale: 1.3)).combined(with: .opacity), removal: .opacity))
            }
        }
        .animation(.spring(response: 0.5, dampingFraction: 0.7), value: game.top?.id)
    }
}

/// Everyone's card count, with whose turn it is and who is down to one card.
private struct LCPlayerList: View {
    let game: LastCardState

    var body: some View {
        let columns = game.players.count > 5 ? 2 : 1
        LazyVGrid(columns: Array(repeating: GridItem(.fixed(300), spacing: 14), count: columns), spacing: 14) {
            ForEach(game.players) { p in
                row(p)
            }
        }
    }

    private func row(_ p: LCPlayer) -> some View {
        let turn = game.phase == "playing" && game.turn == p.seat
        let won = game.isOver && game.winner == p.id
        return HStack(spacing: 14) {
            Circle().fill(Color(hexText: p.color)).frame(width: 30, height: 30)
            VStack(alignment: .leading, spacing: 0) {
                Text(p.name).font(.system(size: 30, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
                Text(sub(p, turn: turn, won: won)).font(.system(size: 18, weight: .bold)).foregroundStyle(LC.dim).kerning(1)
            }
            Spacer(minLength: 4)
            Text("\(p.cards)").font(.system(size: 40, weight: .black, design: .rounded))
                .foregroundStyle(p.cards == 1 ? LC.yellow : .white)
        }
        .foregroundStyle(.white)
        .padding(.vertical, 12).padding(.horizontal, 16)
        .background(RoundedRectangle(cornerRadius: 20).fill(Color.white.opacity(turn || won ? 0.16 : 0.07)))
        .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(won ? LC.yellow : (turn ? .white : .clear), lineWidth: 4))
        .scaleEffect(turn ? 1.04 : 1)
        .opacity(p.connected ? 1 : 0.5)
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: turn)
    }

    private func sub(_ p: LCPlayer, turn: Bool, won: Bool) -> String {
        if won { return "WINNER!" }
        if p.cards == 1 { return p.called ? "LAST CARD!" : "ONE LEFT" }
        if !p.connected { return "AWAY" }
        if turn { return "YOUR MOVE" }
        if p.wins > 0 { return "\(p.wins) \(p.wins == 1 ? "WIN" : "WINS")" }
        return ""
    }
}
