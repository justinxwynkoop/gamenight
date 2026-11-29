import SwiftUI

// Connect Four on the TV: the board in the middle, as big as the screen allows, the two players small on either side (the one
// to move is lit up, with a bright chip), whose move it is in the top corner, and a chip that falls smoothly into its place.
// Nothing sits along the bottom edge: a TV can cut it off. These follow the web TV (public/games/connectfour/tv.js).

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
            VStack(spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    HStack(spacing: 0) {
                        Text("Connect ").foregroundStyle(.white)
                        Text("Four").foregroundStyle(C4.yellow)
                    }
                    .font(.system(size: 54, weight: .black, design: .rounded))
                    Spacer(minLength: 30)
                    nowText
                }
                GeometryReader { geo in
                    // The board with the hovering chip above it is a square: its height is its width.
                    let side = max(200, min(geo.size.height, geo.size.width - 2 * (C4PlayerCard.width + 50)))
                    HStack(spacing: 50) {
                        C4PlayerCard(game: game, seat: 0)
                        C4Board(game: game).frame(width: side, height: side)
                        C4PlayerCard(game: game, seat: 1)
                    }
                    .frame(width: geo.size.width, height: geo.size.height)
                }
            }
            .padding(.horizontal, 80)
            .padding(.top, 50)
            .padding(.bottom, 56)
        }
        .animation(.easeInOut(duration: 0.3), value: game.phase)
    }

    /// Who is to move, or who won (in the corner at the top: the bottom of a TV screen can be cut off).
    private var nowText: some View {
        Group {
            if game.isOver {
                Text(game.draw ? "It\u{2019}s a draw!" : game.lineText.text)
                    .font(.system(size: 46, weight: .black, design: .rounded))
                    .transition(.scale.combined(with: .opacity))
            } else {
                Text(game.player(seat: game.turn).map { "\($0.name)\u{2019}s move" } ?? game.lineText.text)
                    .font(.system(size: 44, weight: .heavy, design: .rounded))
            }
        }
        .foregroundStyle(.white)
        .lineLimit(1).minimumScaleFactor(0.5)
        .animation(.spring(response: 0.45, dampingFraction: 0.7), value: game.isOver)
    }
}

/// One player, small: their chip, name, and games won. While a game is on, the player to move has a bright border and chip, and the
/// other's chip is dimmed.
private struct C4PlayerCard: View {
    static let width: CGFloat = 230
    let game: ConnectFourState
    let seat: Int

    var body: some View {
        let player = game.player(seat: seat)
        let playing = game.phase == "playing"
        let turn = playing && game.turn == seat
        let won = game.isOver && game.winner == seat
        let dimmed = playing && !turn
        VStack(spacing: 8) {
            C4Disc(seat: seat)
                .frame(width: 84, height: 84)
                .scaleEffect(turn ? 1.18 : (dimmed ? 0.88 : 1))
                .brightness(turn ? 0.1 : 0)
                .saturation(dimmed ? 0.55 : 1)
                .opacity(dimmed ? 0.42 : 1)
                .shadow(color: turn ? C4.main(seat).opacity(0.9) : .clear, radius: 18)
            Text(player?.name ?? "Waiting\u{2026}")
                .font(.system(size: 32, weight: .heavy, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.5)
            Text(won ? "WINNER!" : turn ? "YOUR MOVE" : (player?.connected == false ? "AWAY" : seat == 0 ? "RED" : "YELLOW"))
                .font(.system(size: 20, weight: .heavy)).kerning(2)
                .foregroundStyle(turn || won ? .white : C4.dim)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text("\(player?.wins ?? 0)").font(.system(size: 38, weight: .black, design: .rounded))
                Text(player?.wins == 1 ? "win" : "wins").font(.system(size: 22, weight: .semibold)).foregroundStyle(C4.dim)
            }
        }
        .padding(.vertical, 20).padding(.horizontal, 14)
        .frame(width: Self.width)
        .foregroundStyle(.white)
        .background(RoundedRectangle(cornerRadius: 26).fill(Color.white.opacity(turn || won ? 0.15 : 0.05)))
        .overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(turn || won ? C4.main(seat) : .clear, lineWidth: 7))
        .shadow(color: turn ? C4.main(seat).opacity(0.55) : .clear, radius: 28)
        .scaleEffect(turn ? 1.05 : 1)
        .opacity(player?.connected == false ? 0.55 : (dimmed ? 0.8 : 1))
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

/// A disc in the board. The newest one falls from above the board in one smooth drop (it speeds up like a real chip) and bounces
/// once as it lands, timed with the web TV's (ConnectFourMotion): further down takes longer.
private struct FallingDisc: View {
    let seat: Int
    let row: Int
    let cell: CGFloat
    let fresh: Bool
    @State private var fell = false
    @State private var bounce = false

    var body: some View {
        C4Disc(seat: seat)
            .padding(cell * 0.06)
            .offset(y: fresh && !fell ? -CGFloat(row + 1) * cell : (bounce ? -cell * 0.07 : 0))
            .onAppear {
                guard fresh else { return }
                let total = ConnectFourMotion.fallSeconds(row: row)
                let impact = total * ConnectFourMotion.impact
                withAnimation(.timingCurve(0.45, 0, 0.92, 0.55, duration: impact)) { fell = true }
                Task { @MainActor in
                    try? await Task.sleep(for: .seconds(impact))
                    withAnimation(.easeOut(duration: total * 0.1)) { bounce = true }
                    try? await Task.sleep(for: .seconds(total * 0.1))
                    withAnimation(.easeIn(duration: total * 0.1)) { bounce = false }
                }
            }
    }
}

/// The board: the discs sit behind a blue frame with round holes, the winning four pulse, and the chip the player to move is
/// hovering over a column bobs above the board.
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
            let cell = min(geo.size.width / CGFloat(game.cols), geo.size.height / CGFloat(game.rows + 1))
            let boardW = cell * CGFloat(game.cols)
            let boardH = cell * CGFloat(game.rows)
            let originX = (geo.size.width - boardW) / 2
            let originY = geo.size.height - boardH
            ZStack(alignment: .topLeading) {
                // The discs, behind the frame.
                ZStack(alignment: .topLeading) {
                    ForEach(squares) { sq in
                        let fresh = game.last.map { $0.n == game.moves && $0.row == sq.row && $0.col == sq.col } ?? false
                        ZStack {
                            FallingDisc(seat: sq.seat, row: sq.row, cell: cell, fresh: fresh)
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
                    }
                }
                .frame(width: boardW, height: boardH, alignment: .topLeading)
                .offset(x: originX, y: originY)

                // The frame with the round holes, over the discs.
                C4Frame(cols: game.cols, rows: game.rows, cell: cell)
                    .frame(width: boardW, height: boardH)
                    .offset(x: originX, y: originY)
                    .allowsHitTesting(false)

                // The chip the player to move is hovering over a column: bright, and bobbing a little.
                if game.phase == "playing", let col = game.hover, let seat = game.turn {
                    C4Disc(seat: seat)
                        .frame(width: cell * 0.88, height: cell * 0.88)
                        .brightness(0.08)
                        .shadow(color: C4.main(seat).opacity(0.8), radius: 14)
                        .offset(x: originX + CGFloat(col) * cell + cell * 0.06, y: originY - cell * 0.96 + (bob ? cell * 0.1 : 0))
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
