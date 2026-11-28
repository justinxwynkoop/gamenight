import SwiftUI

// Connect Four on the TV: the board in the middle, the two players either side with whose move it is, and the disc the
// player to move is hovering over a column. These follow the web TV (public/games/connectfour/tv.js).

private enum C4 {
    static let red = Color(hex: 0xEF4444)
    static let redDark = Color(hex: 0xB91C1C)
    static let redLight = Color(hex: 0xFFB4B4)
    static let yellow = Color(hex: 0xFACC15)
    static let yellowDark = Color(hex: 0xCA8A04)
    static let yellowLight = Color(hex: 0xFFF3B0)
    static let board = Color(hex: 0x2A5FF0)
    static let boardDark = Color(hex: 0x0F2F9C)
    static let dim = Color(hex: 0xAEB7E6)

    static func main(_ seat: Int) -> Color { seat == 0 ? red : yellow }
    static func dark(_ seat: Int) -> Color { seat == 0 ? redDark : yellowDark }
    static func light(_ seat: Int) -> Color { seat == 0 ? redLight : yellowLight }
}

/// The Connect Four screen for the current state.
struct ConnectFourContent: View {
    let state: ServerState

    var body: some View {
        if let game = state.connectFour {
            ConnectFourScreen(game: game)
        }
    }
}

struct ConnectFourScreen: View {
    let game: ConnectFourState

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x0B1230), Color(hex: 0x060A1C)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            RadialGradient(colors: [Color(hex: 0x5078FF).opacity(0.3), .clear], center: .top, startRadius: 0, endRadius: 800)
                .ignoresSafeArea()
            if game.isOver && !game.draw {
                CelebrationBurst(colors: [C4.red, C4.yellow, .white])
                    .transition(.opacity)
            }
            VStack(spacing: 20) {
                HStack(spacing: 0) {
                    Text("Connect ").foregroundStyle(.white)
                    Text("Four").foregroundStyle(C4.yellow)
                }
                .font(.system(size: 64, weight: .black, design: .rounded))
                HStack(alignment: .center, spacing: 50) {
                    C4PlayerCard(game: game, seat: 0).frame(maxWidth: .infinity)
                    C4Board(game: game)
                        .frame(width: 880, height: 880 * 6 / 7 + 130)
                    C4PlayerCard(game: game, seat: 1).frame(maxWidth: .infinity)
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
                    .font(.system(size: 28, weight: .semibold)).foregroundStyle(C4.dim)
            } else {
                Text(game.lineText.text)
                    .font(.system(size: 48, weight: .heavy, design: .rounded)).foregroundStyle(.white)
                Text(game.hover != nil ? "The disc is hovering: drop it!" : "Pick a column on your phone")
                    .font(.system(size: 28, weight: .semibold)).foregroundStyle(C4.dim)
            }
        }
        .frame(height: 130)
        .animation(.spring(response: 0.45, dampingFraction: 0.7), value: game.isOver)
    }
}

/// One player: their disc, name, whose move it is, and how many games they have won.
private struct C4PlayerCard: View {
    let game: ConnectFourState
    let seat: Int

    var body: some View {
        let player = game.player(seat: seat)
        let turn = game.phase == "playing" && game.turn == seat
        let won = game.isOver && game.winner == seat
        VStack(spacing: 14) {
            C4Disc(seat: seat).frame(width: 120, height: 120)
            Text(player?.name ?? "Waiting\u{2026}")
                .font(.system(size: 42, weight: .heavy, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.5)
            Text(won ? "WINNER!" : turn ? "YOUR MOVE" : (player?.connected == false ? "AWAY" : seat == 0 ? "RED" : "YELLOW"))
                .font(.system(size: 26, weight: .heavy)).kerning(3)
                .foregroundStyle(turn || won ? .white : C4.dim)
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("\(player?.wins ?? 0)").font(.system(size: 56, weight: .black, design: .rounded))
                Text(player?.wins == 1 ? "win" : "wins").font(.system(size: 26, weight: .semibold)).foregroundStyle(C4.dim)
            }
        }
        .padding(.vertical, 30).padding(.horizontal, 24)
        .frame(maxWidth: 380)
        .foregroundStyle(.white)
        .background(RoundedRectangle(cornerRadius: 30).fill(Color.white.opacity(turn || won ? 0.14 : 0.06)))
        .overlay(RoundedRectangle(cornerRadius: 30).strokeBorder(turn || won ? C4.main(seat) : .clear, lineWidth: 5))
        .shadow(color: turn ? C4.main(seat).opacity(0.5) : .clear, radius: 30)
        .scaleEffect(turn ? 1.05 : 1)
        .opacity(player?.connected == false ? 0.55 : 1)
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: turn)
    }
}

/// A shiny red or yellow disc.
private struct C4Disc: View {
    let seat: Int
    var body: some View {
        Circle()
            .fill(RadialGradient(colors: [C4.light(seat), C4.main(seat), C4.dark(seat)], center: UnitPoint(x: 0.34, y: 0.3), startRadius: 0, endRadius: 90))
            .overlay(Circle().strokeBorder(Color.black.opacity(0.18), lineWidth: 2))
            .shadow(color: .black.opacity(0.3), radius: 4, y: 3)
    }
}

/// The board: the discs sit behind a blue frame with round holes, a new disc falls in from above, and the winning four pulse.
private struct C4Board: View {
    let game: ConnectFourState
    @State private var bob = false
    @State private var pulse = false

    private struct Square: Identifiable, Equatable {
        var row: Int, col: Int, seat: Int
        var id: Int { row * 100 + col }
    }

    private var squares: [Square] {
        var out: [Square] = []
        for r in 0 ..< game.rows {
            for c in 0 ..< game.cols {
                if let seat = game.disc(row: r, col: c) { out.append(Square(row: r, col: c, seat: seat)) }
            }
        }
        return out
    }

    var body: some View {
        GeometryReader { geo in
            let cell = min(geo.size.width / CGFloat(game.cols), (geo.size.height - 130) / CGFloat(game.rows))
            let boardW = cell * CGFloat(game.cols)
            let boardH = cell * CGFloat(game.rows)
            let originX = (geo.size.width - boardW) / 2
            let originY = geo.size.height - boardH
            ZStack(alignment: .topLeading) {
                // The discs, behind the frame.
                ZStack(alignment: .topLeading) {
                    ForEach(squares) { sq in
                        ZStack {
                            C4Disc(seat: sq.seat).padding(cell * 0.06)
                            if game.isWinning(row: sq.row, col: sq.col) {
                                Circle().strokeBorder(.white, lineWidth: 7).padding(cell * 0.04)
                                    .shadow(color: .white, radius: 14)
                                    .opacity(pulse ? 1 : 0.35)
                                    .scaleEffect(pulse ? 1.04 : 0.95)
                            }
                        }
                        .frame(width: cell, height: cell)
                        .opacity(game.isOver && !game.isWinning(row: sq.row, col: sq.col) ? 0.55 : 1)
                        .offset(x: CGFloat(sq.col) * cell, y: CGFloat(sq.row) * cell)
                        .transition(.move(edge: .top))
                    }
                }
                .frame(width: boardW, height: boardH, alignment: .topLeading)
                .offset(x: originX, y: originY)
                .animation(.interpolatingSpring(stiffness: 120, damping: 11), value: game.moves)

                // The frame with the round holes, over the discs.
                C4Frame(cols: game.cols, rows: game.rows, cell: cell)
                    .frame(width: boardW, height: boardH)
                    .offset(x: originX, y: originY)
                    .allowsHitTesting(false)

                // The disc the player to move is hovering over a column.
                if game.phase == "playing", let col = game.hover, let seat = game.turn {
                    C4Disc(seat: seat)
                        .frame(width: cell * 0.88, height: cell * 0.88)
                        .opacity(0.9)
                        .offset(x: originX + CGFloat(col) * cell + cell * 0.06, y: originY - cell * 1.02 + (bob ? cell * 0.12 : 0))
                        .animation(.spring(response: 0.3, dampingFraction: 0.7), value: col)
                }
            }
        }
        .onAppear {
            withAnimation(.easeInOut(duration: 0.9).repeatForever(autoreverses: true)) { bob = true; pulse = true }
        }
    }
}

/// The blue board with a round hole for every square (an even-odd fill cuts them out).
private struct C4Frame: View {
    let cols: Int
    let rows: Int
    let cell: CGFloat

    var body: some View {
        ZStack {
            Path { path in
                path.addRoundedRect(in: CGRect(x: 0, y: 0, width: cell * CGFloat(cols), height: cell * CGFloat(rows)), cornerSize: CGSize(width: cell * 0.3, height: cell * 0.3))
                for r in 0 ..< rows {
                    for c in 0 ..< cols {
                        let inset = cell * 0.06
                        path.addEllipse(in: CGRect(x: CGFloat(c) * cell + inset, y: CGFloat(r) * cell + inset, width: cell - inset * 2, height: cell - inset * 2))
                    }
                }
            }
            .fill(LinearGradient(colors: [C4.board, C4.boardDark], startPoint: .top, endPoint: .bottom), style: FillStyle(eoFill: true))
            .shadow(color: .black.opacity(0.5), radius: 20, y: 14)
            // A light rim round each hole.
            Path { path in
                for r in 0 ..< rows {
                    for c in 0 ..< cols {
                        let inset = cell * 0.06
                        path.addEllipse(in: CGRect(x: CGFloat(c) * cell + inset, y: CGFloat(r) * cell + inset, width: cell - inset * 2, height: cell - inset * 2))
                    }
                }
            }
            .stroke(Color.black.opacity(0.35), lineWidth: 3)
            RoundedRectangle(cornerRadius: cell * 0.3)
                .strokeBorder(Color.white.opacity(0.16), lineWidth: 4)
        }
    }
}
