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
    static func isPlayColor(_ name: String?) -> Bool { ["red", "yellow", "green", "blue"].contains(name ?? "") }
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
            VStack(spacing: 8) {
                HStack(alignment: .firstTextBaseline) {
                    HStack(spacing: 0) {
                        Text("Last ").foregroundStyle(.white)
                        Text("Card").foregroundStyle(LC.yellow)
                    }
                    .font(.system(size: 54, weight: .black, design: .rounded))
                    Spacer(minLength: 30)
                    nowText
                }
                LCTable(game: game)
            }
            .padding(.horizontal, 80)
            .padding(.top, 50)
            .padding(.bottom, 56)
        }
        .animation(.easeInOut(duration: 0.3), value: game.phase)
    }

    /// What just happened, or who won (in the corner at the top: the bottom of a TV screen can be cut off).
    private var nowText: some View {
        Group {
            if game.isOver {
                Text("\(game.player(id: game.winner)?.name ?? "Someone") wins!")
                    .font(.system(size: 46, weight: .black, design: .rounded))
                    .foregroundStyle(.white)
                    .transition(.scale.combined(with: .opacity))
            } else if let name = game.player(id: game.catchable)?.name {
                Text("\(name) has one card left and has not called!")
                    .font(.system(size: 30, weight: .bold)).foregroundStyle(LC.yellow)
            } else {
                Text(game.last?.text ?? game.lineText.text)
                    .font(.system(size: 30, weight: .semibold)).foregroundStyle(Color(hex: 0xCFD6FF))
            }
        }
        .lineLimit(1).minimumScaleFactor(0.5)
        .animation(.spring(response: 0.45, dampingFraction: 0.7), value: game.isOver)
    }
}

/// A card face: its colour, a white oval and the number or symbol.
private struct LCCardView: View {
    let card: LCCard
    var width: CGFloat = 200
    /// The colour a played Wild was given: the card is then drawn in that colour (still showing its star or +4).
    var chosen: String? = nil

    var body: some View {
        let h = width * 1.43
        let color = card.color == "wild" && LC.isPlayColor(chosen) ? chosen! : card.color
        let face: AnyShapeStyle = color == "wild"
            ? AnyShapeStyle(AngularGradient(colors: [LC.red, LC.blue, LC.green, LC.yellow, LC.red], center: .center))
            : AnyShapeStyle(LC.color(color))
        ZStack {
            RoundedRectangle(cornerRadius: width * 0.12).fill(.white)
            RoundedRectangle(cornerRadius: width * 0.09).fill(face).padding(width * 0.06)
            Ellipse().fill(color == "wild" ? LC.ink : Color.white.opacity(0.92))
                .frame(width: width * 0.78, height: h * 0.52)
                .rotationEffect(.degrees(-24))
            Text(LC.symbol(card))
                .font(.system(size: width * 0.44, weight: .black, design: .rounded))
                .foregroundStyle(color == "wild" ? .white : LC.color(color))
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

/// The table: the card in play in the middle with the draw pile beside it, and the players in a circle around it in turn order (the
/// first at the top, clockwise) so the direction of play can be seen: a ring round the cards turns the way the game is going.
private struct LCTable: View {
    let game: LastCardState
    @State private var spin = 0.0

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            // The circle is an ellipse that fills the space, but no wider than 1.5 times its height.
            let rx = min(w, h * 1.5) / 2 * 0.82
            let ry = h / 2 * 0.80
            let n = max(1, game.players.count)
            ZStack {
                ring(radius: h * 0.26)
                    .frame(width: h * 0.52, height: h * 0.52)
                    .position(x: w / 2, y: h / 2)
                HStack(spacing: 30) {
                    VStack(spacing: 8) {
                        LCCardBack(width: 96)
                        Text("\(game.drawCount) to draw").font(.system(size: 22, weight: .heavy)).foregroundStyle(LC.dim)
                    }
                    if let top = game.top {
                        LCCardView(card: top, width: 160, chosen: game.color)
                            .padding(12)
                            .overlay(RoundedRectangle(cornerRadius: 30).strokeBorder(LC.color(game.color), lineWidth: 8))
                            .shadow(color: LC.color(game.color).opacity(0.6), radius: 36)
                            .id(top.id)
                            .transition(.asymmetric(insertion: .move(edge: .top).combined(with: .scale(scale: 1.3)).combined(with: .opacity), removal: .opacity))
                    }
                }
                .position(x: w / 2, y: h / 2)
                ForEach(Array(game.players.enumerated()), id: \.element.id) { index, p in
                    let angle = -Double.pi / 2 + Double(index) * 2 * Double.pi / Double(n)
                    LCSeat(game: game, player: p)
                        .position(x: w / 2 + rx * CGFloat(cos(angle)), y: h / 2 + ry * CGFloat(sin(angle)))
                }
            }
            .animation(.spring(response: 0.5, dampingFraction: 0.7), value: game.top?.id)
        }
        .onAppear {
            withAnimation(.linear(duration: 22).repeatForever(autoreverses: false)) { spin = 360 }
        }
    }

    /// A dashed ring with arrowheads running clockwise (flipped when the game goes the other way), turning slowly.
    private func ring(radius: CGFloat) -> some View {
        ZStack {
            Circle().stroke(Color.white.opacity(0.3), style: StrokeStyle(lineWidth: 5, lineCap: .round, dash: [26, 22]))
            ForEach(0 ..< 6, id: \.self) { i in
                Image(systemName: "arrowtriangle.forward.fill")
                    .font(.system(size: 34)).foregroundStyle(Color.white.opacity(0.32))
                    .offset(y: -radius)
                    .rotationEffect(.degrees(Double(i) * 60))
            }
        }
        // It always turns the same way; a reversal flips the whole ring over (animated), so it never jumps. (Turning the other way with
        // a negated angle would swing the ring to the mirrored position in one frame.)
        .rotationEffect(.degrees(spin))
        .scaleEffect(x: game.dir == -1 ? -1 : 1, y: 1)
        .animation(.easeInOut(duration: 0.7), value: game.dir)
    }
}

/// A player's place at the table: their name (lit up when it is their turn), cards left, and a badge when they are down to one.
private struct LCSeat: View {
    let game: LastCardState
    let player: LCPlayer

    var body: some View {
        let turn = game.phase == "playing" && game.turn == player.seat
        let won = game.isOver && game.winner == player.id
        VStack(spacing: 4) {
            HStack(spacing: 10) {
                Circle().fill(Color(hexText: player.color)).frame(width: 24, height: 24)
                    .overlay(Circle().strokeBorder(turn ? Color(hex: 0x14170F) : .clear, lineWidth: 3))
                Text(player.name).font(.system(size: 30, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
            }
            .padding(.horizontal, turn ? 16 : 0).padding(.vertical, turn ? 4 : 0)
            .background(Capsule().fill(turn ? LC.yellow : .clear))
            .foregroundStyle(turn ? Color(hex: 0x14170F) : Color(hex: 0xDFE4FF))
            .shadow(color: turn ? LC.yellow.opacity(0.8) : .clear, radius: 14)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text("\(player.cards)").font(.system(size: 38, weight: .black, design: .rounded))
                    .foregroundStyle(player.cards == 1 ? LC.yellow : .white)
                Text(player.cards == 1 ? "card" : "cards").font(.system(size: 20, weight: .bold)).foregroundStyle(LC.dim)
            }
            if let note = note(won: won) {
                Text(note).font(.system(size: 18, weight: .heavy)).kerning(1).foregroundStyle(LC.yellow)
            }
        }
        .foregroundStyle(.white)
        .padding(.vertical, 10).padding(.horizontal, 22)
        .frame(minWidth: 200, maxWidth: 300)
        .background(RoundedRectangle(cornerRadius: 22).fill(Color.white.opacity(turn || won ? 0.16 : 0.06)))
        .overlay(RoundedRectangle(cornerRadius: 22).strokeBorder(won ? LC.yellow : (turn ? .white : .clear), lineWidth: 5))
        .shadow(color: turn ? .white.opacity(0.35) : .clear, radius: 24)
        .scaleEffect(turn ? 1.12 : 1)
        .opacity(player.connected ? 1 : 0.5)
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: turn)
    }

    private func note(won: Bool) -> String? {
        if won { return "WINNER!" }
        if player.cards == 1 { return player.called ? "LAST CARD!" : "ONE LEFT" }
        if !player.connected { return "AWAY" }
        return nil
    }
}
