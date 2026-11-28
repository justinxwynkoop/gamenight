import SwiftUI

// Reversi on the TV: the board in the middle, the two players either side with their disc counts and whose move it is,
// the squares the player to move can play, and the one they have picked. These follow the web TV
// (public/games/reversi/tv.js).

private enum RV {
    static let feltTop = Color(hex: 0x1F9A4D)
    static let feltBottom = Color(hex: 0x0D5A2B)
    static let gold = Color(hex: 0xFACC15)
    static let dim = Color(hex: 0xA9C4BB)
}

/// The Reversi screen for the current state.
struct ReversiContent: View {
    let state: ServerState

    var body: some View {
        if let game = state.reversi {
            ReversiScreen(game: game)
        }
    }
}

struct ReversiScreen: View {
    let game: ReversiState

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x0A1A18), Color(hex: 0x050C0C)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            RadialGradient(colors: [Color(hex: 0x28BE6E).opacity(0.28), .clear], center: .top, startRadius: 0, endRadius: 800)
                .ignoresSafeArea()
            if game.isOver && !game.draw {
                CelebrationBurst(colors: [.white, RV.gold, Color(hex: 0x2FA845)])
                    .transition(.opacity)
            }
            VStack(spacing: 20) {
                HStack(spacing: 0) {
                    Text("Rever").foregroundStyle(.white)
                    Text("si").foregroundStyle(RV.gold)
                }
                .font(.system(size: 64, weight: .black, design: .rounded))
                HStack(alignment: .center, spacing: 50) {
                    RVPlayerCard(game: game, seat: 0).frame(maxWidth: .infinity)
                    RVBoard(game: game)
                        .aspectRatio(1, contentMode: .fit)
                        .frame(maxHeight: 740)
                    RVPlayerCard(game: game, seat: 1).frame(maxWidth: .infinity)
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
                Text(game.draw ? "It\u{2019}s a draw!" : game.lineText.text)
                    .font(.system(size: 60, weight: .black, design: .rounded))
                    .foregroundStyle(.white)
                    .transition(.scale.combined(with: .opacity))
                Text("Either player can press Play again on their phone")
                    .font(.system(size: 28, weight: .semibold)).foregroundStyle(RV.dim)
            } else {
                Text(game.lineText.text)
                    .font(.system(size: 48, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                Text(game.lineText.next)
                    .font(.system(size: 28, weight: .semibold)).foregroundStyle(RV.dim)
                    .lineLimit(1).minimumScaleFactor(0.6)
            }
        }
        .frame(height: 130)
        .animation(.spring(response: 0.45, dampingFraction: 0.7), value: game.isOver)
    }
}

/// A shiny black or white disc.
private struct RVDisc: View {
    let seat: Int
    var body: some View {
        Circle()
            .fill(seat == 0
                  ? RadialGradient(colors: [Color(hex: 0x5A5F73), Color(hex: 0x272A36), Color(hex: 0x15171F)], center: UnitPoint(x: 0.34, y: 0.3), startRadius: 0, endRadius: 90)
                  : RadialGradient(colors: [.white, Color(hex: 0xF5F6FA), Color(hex: 0xB9BDD0)], center: UnitPoint(x: 0.34, y: 0.3), startRadius: 0, endRadius: 90))
            .overlay(Circle().strokeBorder(Color.white.opacity(seat == 0 ? 0.25 : 0.4), lineWidth: 1))
            .shadow(color: .black.opacity(0.4), radius: 4, y: 3)
    }
}

/// One player: their disc, name, whose move it is, how many discs and games they have.
private struct RVPlayerCard: View {
    let game: ReversiState
    let seat: Int

    var body: some View {
        let player = game.player(seat: seat)
        let turn = game.phase == "playing" && game.turn == seat
        let won = game.isOver && game.winner == seat
        VStack(spacing: 14) {
            RVDisc(seat: seat).frame(width: 120, height: 120)
            Text(player?.name ?? "Waiting\u{2026}")
                .font(.system(size: 42, weight: .heavy, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.5)
            Text(won ? "WINNER!" : turn ? "YOUR MOVE" : (player?.connected == false ? "AWAY" : seat == 0 ? "BLACK" : "WHITE"))
                .font(.system(size: 26, weight: .heavy)).kerning(3)
                .foregroundStyle(turn || won ? .white : RV.dim)
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("\(player?.discs ?? 0)").font(.system(size: 64, weight: .black, design: .rounded))
                Text(player?.discs == 1 ? "disc" : "discs").font(.system(size: 26, weight: .semibold)).foregroundStyle(RV.dim)
            }
            Text("\(player?.wins ?? 0) \(player?.wins == 1 ? "win" : "wins")")
                .font(.system(size: 26, weight: .semibold)).foregroundStyle(RV.dim)
        }
        .padding(.vertical, 30).padding(.horizontal, 24)
        .frame(maxWidth: 380)
        .foregroundStyle(.white)
        .background(RoundedRectangle(cornerRadius: 30).fill(Color.white.opacity(turn || won ? 0.14 : 0.06)))
        .overlay(RoundedRectangle(cornerRadius: 30).strokeBorder(turn || won ? RV.gold : .clear, lineWidth: 5))
        .shadow(color: turn ? RV.gold.opacity(0.4) : .clear, radius: 30)
        .scaleEffect(turn ? 1.05 : 1)
        .opacity(player?.connected == false ? 0.55 : 1)
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: turn)
    }
}

/// The felt board with its grid, every disc, a dot on each square the player to move can play, and the picked square.
private struct RVBoard: View {
    let game: ReversiState
    @State private var beat = false

    var body: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height)
            let pad = side * 0.016
            let cell = (side - pad * 2) / CGFloat(game.size)
            ZStack(alignment: .topLeading) {
                RoundedRectangle(cornerRadius: side * 0.03)
                    .fill(LinearGradient(colors: [RV.feltTop, RV.feltBottom], startPoint: .topLeading, endPoint: .bottomTrailing))
                    .overlay(RoundedRectangle(cornerRadius: side * 0.03).strokeBorder(Color.white.opacity(0.12), lineWidth: 4))
                    .shadow(color: .black.opacity(0.5), radius: 24, y: 14)
                // The grid.
                Path { path in
                    for i in 0 ... game.size {
                        let p = pad + CGFloat(i) * cell
                        path.move(to: CGPoint(x: p, y: pad)); path.addLine(to: CGPoint(x: p, y: pad + cell * CGFloat(game.size)))
                        path.move(to: CGPoint(x: pad, y: p)); path.addLine(to: CGPoint(x: pad + cell * CGFloat(game.size), y: p))
                    }
                }
                .stroke(Color.black.opacity(0.35), lineWidth: 1.5)
                ForEach(0 ..< game.size * game.size, id: \.self) { i in
                    let r = i / game.size
                    let c = i % game.size
                    ZStack {
                        if game.phase == "playing" && game.isLegal(row: r, col: c) {
                            Circle().fill(Color.white.opacity(0.38)).frame(width: cell * 0.28, height: cell * 0.28)
                        }
                        if let seat = game.disc(row: r, col: c) {
                            RVDisc(seat: seat).padding(cell * 0.09)
                                .overlay {
                                    if game.last?.row == r && game.last?.col == c {
                                        Circle().fill(RV.gold).frame(width: cell * 0.2, height: cell * 0.2)
                                    }
                                }
                                .overlay {
                                    if game.willFlip(row: r, col: c) {
                                        Circle().strokeBorder(RV.gold, lineWidth: 4).padding(cell * 0.07)
                                    }
                                }
                                .transition(.scale)
                        }
                        if let h = game.hover, h.row == r, h.col == c, let turn = game.turn {
                            ZStack {
                                RVDisc(seat: turn).padding(cell * 0.09).opacity(0.55)
                                Circle().strokeBorder(RV.gold, lineWidth: 5).padding(cell * 0.06)
                                    .shadow(color: RV.gold, radius: 10)
                                    .scaleEffect(beat ? 1.06 : 0.94)
                            }
                        }
                    }
                    .frame(width: cell, height: cell)
                    .offset(x: pad + CGFloat(c) * cell, y: pad + CGFloat(r) * cell)
                }
            }
            .frame(width: side, height: side)
            .animation(.spring(response: 0.4, dampingFraction: 0.7), value: game.moves)
        }
        .onAppear {
            withAnimation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) { beat = true }
        }
    }
}
