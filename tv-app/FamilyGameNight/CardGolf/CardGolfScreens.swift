import SwiftUI

// Card Golf on the TV: the deck, the discard pile and the card in hand in the middle, every player's eight cards round them in a
// circle in turn order (a ring in the middle shows the way round), and the score sheet between holes. The player whose turn it is
// has their name lit up. What just happened is in the top corner: the bottom of a TV screen can be cut off. Nothing here is
// secret. The cards follow the Play Nine deck (a sunset back with a flag, a sky-and-hill face). These follow the web TV
// (public/games/cardgolf/tv.js).

private enum CG {
    static let gold = Color(hex: 0xF6C21B)
    static let dim = Color(hex: 0x9FD0BC)
    static let ink = Color(hex: 0x1B1B22)
    static let darkGreen = Color(hex: 0x00673B)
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
            if game.showsScoreCard {
                LinearGradient(colors: [Color(hex: 0xFDB22F), Color(hex: 0xF79A1C)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
                RadialGradient(colors: [Color(hex: 0xFFD562), .clear], center: .top, startRadius: 0, endRadius: 800).ignoresSafeArea()
            } else {
                LinearGradient(colors: [Color(hex: 0x08201A), Color(hex: 0x040E0B)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
                RadialGradient(colors: [Color(hex: 0x3CBE64).opacity(0.24), .clear], center: .center, startRadius: 0, endRadius: 800).ignoresSafeArea()
            }
            if game.isOver {
                CelebrationBurst(colors: [CG.gold, Color(hex: 0x3FA34D), .white, Color(hex: 0x19B5A5)])
                    .transition(.opacity)
            }
            VStack(spacing: 8) {
                HStack(alignment: .firstTextBaseline, spacing: 22) {
                    HStack(spacing: 0) {
                        Text("Card ").foregroundStyle(game.showsScoreCard ? CG.ink : .white)
                        Text("Golf").foregroundStyle(game.showsScoreCard ? CG.darkGreen : CG.gold)
                    }
                    .font(.system(size: 54, weight: .black, design: .rounded))
                    Text("HOLE \(max(1, game.hole)) OF \(game.holes)")
                        .font(.system(size: 26, weight: .heavy)).kerning(2)
                        .foregroundStyle(game.showsScoreCard ? Color(hex: 0x6B4300) : CG.dim)
                    Spacer(minLength: 20)
                    nowText
                }
                if game.showsScoreCard {
                    CGSheet(game: game)
                } else {
                    CGTable(game: game)
                }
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
            switch game.phase {
            case "over":
                Text(winnersText)
                    .font(.system(size: 44, weight: .black, design: .rounded)).foregroundStyle(CG.ink)
                    .transition(.scale.combined(with: .opacity))
            case "holeover":
                Text("Hole \(game.hole) is over")
                    .font(.system(size: 34, weight: .heavy, design: .rounded)).foregroundStyle(CG.ink)
            default:
                if game.opened {
                    Text((game.finisher.flatMap { f in game.players.first { $0.seat == f }?.name }.map { "\($0) is out: one last turn each. " } ?? "") + (game.last?.text ?? game.lineText.text))
                        .font(.system(size: 28, weight: .semibold)).foregroundStyle(Color(hex: 0xCFE9DC))
                } else {
                    Text("Everyone turns over two cards")
                        .font(.system(size: 30, weight: .bold)).foregroundStyle(Color(hex: 0xCFE9DC))
                }
            }
        }
        .lineLimit(1).minimumScaleFactor(0.5)
    }

    private var winnersText: String {
        let names = game.winners.compactMap { game.player(id: $0)?.name }
        if names.count > 1 { return "\(names.joined(separator: " and ")) tie!" }
        return "\(names.first ?? "Someone") wins!"
    }
}

/// One card: face up (pale sky, a green hill, the number in handwriting-style type) or face down (a sunset with a flag in the hole).
private struct CGCardView: View {
    let slot: CGSlot?
    var width: CGFloat = 80
    /// A column that cancels (white glow) or earns a bonus (gold glow).
    var glow: Color? = nil

    var body: some View {
        let h = width * 1.4
        let shape = RoundedRectangle(cornerRadius: width * 0.1)
        ZStack {
            if let slot, slot.up, let value = slot.value {
                shape.fill(LinearGradient(colors: [Color(hex: 0x8FD3F0), Color(hex: 0xC9EDF9)], startPoint: .top, endPoint: .bottom))
                hills(width: width, height: h, dark: Color(hex: 0x4F9B3A), light: Color(hex: 0x8CC84B))
                // Two-digit and negative numbers (12, -5) are smaller so they stay inside the card.
                Text("\(value)")
                    .font(.system(size: width * ("\(value)".count > 1 ? 0.42 : 0.58), weight: .black, design: .rounded).italic())
                    .lineLimit(1).minimumScaleFactor(0.5)
                    .padding(.horizontal, width * 0.06)
                    .foregroundStyle(CG.ink)
                    .shadow(color: .white.opacity(0.9), radius: 3)
                    .offset(y: -h * 0.06)
                // The curled corner.
                VStack { HStack { Spacer(); Triangle().fill(Color.white).frame(width: width * 0.24, height: width * 0.24) }; Spacer() }
            } else if slot != nil {
                shape.fill(LinearGradient(colors: [Color(hex: 0xF9D423), Color(hex: 0xF9A11B)], startPoint: .top, endPoint: .init(x: 0.5, y: 0.75)))
                hills(width: width, height: h, dark: Color(hex: 0x4F9B3A), light: Color(hex: 0x8CC84B))
                // The flag in the hole.
                Ellipse().fill(Color(hex: 0x1B2A14)).frame(width: width * 0.26, height: width * 0.08).offset(y: h * 0.4)
                Rectangle().fill(Color(hex: 0xD9EFC9)).frame(width: max(2, width * 0.04), height: h * 0.55).offset(x: -width * 0.0, y: h * 0.1)
                Path { p in
                    let x = width * 0.5, y = h * 0.1
                    p.move(to: CGPoint(x: x, y: y)); p.addLine(to: CGPoint(x: x + width * 0.34, y: y + h * 0.08)); p.addLine(to: CGPoint(x: x, y: y + h * 0.16)); p.closeSubpath()
                }
                .fill(LinearGradient(colors: [Color(hex: 0x9BDC5E), Color(hex: 0x6CBC3C)], startPoint: .top, endPoint: .bottom))
                .frame(width: width, height: h)
            } else {
                shape.fill(Color.white.opacity(0.08))
            }
        }
        .frame(width: width, height: h)
        .clipShape(shape)
        .overlay(shape.strokeBorder(slot == nil ? Color.white.opacity(0.2) : CG.ink, lineWidth: max(2, width * 0.04)))
        .overlay(shape.strokeBorder(glow ?? .clear, lineWidth: glow == nil ? 0 : 4))
        .shadow(color: glow?.opacity(0.9) ?? .black.opacity(0.4), radius: glow == nil ? 4 : 12, y: glow == nil ? 3 : 0)
    }

    /// Two rolling hills along the bottom of the card.
    private func hills(width: CGFloat, height: CGFloat, dark: Color, light: Color) -> some View {
        ZStack {
            Ellipse().fill(dark).frame(width: width * 1.9, height: height * 0.5).offset(x: -width * 0.45, y: height * 0.5)
            Ellipse().fill(light).frame(width: width * 2.2, height: height * 0.42).offset(x: width * 0.55, y: height * 0.54)
        }
        .frame(width: width, height: height)
        .clipped()
    }
}

private struct Triangle: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.minY)); p.addLine(to: CGPoint(x: rect.maxX, y: rect.minY)); p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY)); p.closeSubpath()
        return p
    }
}

/// The table: the deck, the discard pile and the card in hand in the middle, and the players in a circle in turn order (the first at the
/// top, clockwise). A ring round the piles shows the way round.
private struct CGTable: View {
    let game: CardGolfState
    @State private var spin = 0.0

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            let n = max(1, game.players.count)
            let cardWidth: CGFloat = n <= 2 ? 104 : (n <= 4 ? 84 : 68)
            let gap = cardWidth * 0.1
            let tileW = cardWidth * 4 + gap * 3 + 30
            let tileH = cardWidth * 1.4 * 2 + gap + 86
            let rx = max(0, min(w, h * 1.5) / 2 - tileW / 2 - 8)
            let ry = max(0, h / 2 - tileH / 2 - 8)
            ZStack {
                ring(radius: h * 0.24)
                    .frame(width: h * 0.48, height: h * 0.48)
                    .position(x: w / 2, y: h / 2)
                HStack(alignment: .top, spacing: 26) {
                    pile(CGCardView(slot: CGSlot(up: false, value: nil), width: 96), "DECK \u{00B7} \(game.drawCount)")
                    pile(CGCardView(slot: game.discardTop.map { CGSlot(up: true, value: $0) }, width: 96), "DISCARD")
                    if let held = game.held {
                        pile(CGCardView(slot: CGSlot(up: true, value: held.value), width: 96, glow: .white), "IN HAND")
                            .transition(.scale.combined(with: .opacity))
                    }
                }
                .position(x: w / 2, y: h / 2)
                .animation(.spring(response: 0.4, dampingFraction: 0.7), value: game.held)
                ForEach(Array(game.players.enumerated()), id: \.element.id) { index, p in
                    let angle = -Double.pi / 2 + Double(index) * 2 * Double.pi / Double(n)
                    CGSeat(game: game, player: p, cardWidth: cardWidth)
                        .position(x: w / 2 + rx * CGFloat(cos(angle)), y: h / 2 + ry * CGFloat(sin(angle)))
                }
            }
        }
        .onAppear {
            withAnimation(.linear(duration: 26).repeatForever(autoreverses: false)) { spin = 360 }
        }
    }

    private func pile(_ card: CGCardView, _ label: String) -> some View {
        VStack(spacing: 6) {
            card
            Text(label).font(.system(size: 20, weight: .heavy)).kerning(1.5).foregroundStyle(CG.dim)
        }
    }

    /// A dashed ring with arrowheads running clockwise (the way play goes), turning slowly.
    private func ring(radius: CGFloat) -> some View {
        ZStack {
            Circle().stroke(Color.white.opacity(0.24), style: StrokeStyle(lineWidth: 5, lineCap: .round, dash: [26, 22]))
            ForEach(0 ..< 6, id: \.self) { i in
                Image(systemName: "arrowtriangle.forward.fill")
                    .font(.system(size: 30)).foregroundStyle(Color.white.opacity(0.28))
                    .offset(y: -radius)
                    .rotationEffect(.degrees(Double(i) * 60))
            }
        }
        .rotationEffect(.degrees(spin))
    }
}

/// A player's place at the table: their name (lit up when it is their turn), their eight cards, and what they are showing.
private struct CGSeat: View {
    let game: CardGolfState
    let player: CGPlayer
    let cardWidth: CGFloat

    var body: some View {
        let turn = game.phase == "playing" && game.turn == player.seat
        let finisher = game.phase == "playing" && game.finisher == player.seat
        let states = player.columnStates()
        let gap = cardWidth * 0.1
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                Circle().fill(Color(hexText: player.color)).frame(width: 22, height: 22)
                    .overlay(Circle().strokeBorder(turn ? Color(hex: 0x14170F) : .clear, lineWidth: 3))
                Text(player.name).font(.system(size: 28, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.6)
            }
            .padding(.horizontal, 14).padding(.vertical, 2)
            .background(Capsule().fill(turn ? CG.gold : .clear))
            .foregroundStyle(turn ? Color(hex: 0x14170F) : Color(hex: 0xDFF3E8))
            .shadow(color: turn ? CG.gold.opacity(0.8) : .clear, radius: 12)
            VStack(spacing: gap) {
                ForEach(0 ..< 2, id: \.self) { row in
                    HStack(spacing: gap) {
                        ForEach(0 ..< 4, id: \.self) { col in
                            let i = row * 4 + col
                            CGCardView(slot: player.grid.indices.contains(i) ? player.grid[i] : nil, width: cardWidth,
                                       glow: states[col].bonus ? CG.gold : (states[col].match ? .white : nil))
                        }
                    }
                }
            }
            HStack(spacing: 6) {
                Text("showing").font(.system(size: 20, weight: .bold)).foregroundStyle(CG.dim)
                Text("\(player.visible)").font(.system(size: 30, weight: .black, design: .rounded))
                if game.hole > 1 { Text("\u{00B7} total \(player.total)").font(.system(size: 20, weight: .bold)).foregroundStyle(CG.dim) }
            }
        }
        .foregroundStyle(.white)
        .padding(.vertical, 10).padding(.horizontal, 14)
        .background(RoundedRectangle(cornerRadius: 22).fill(Color.white.opacity(turn ? 0.15 : 0.06)))
        .overlay(RoundedRectangle(cornerRadius: 22).strokeBorder(turn ? .white : (finisher ? CG.gold : .clear), lineWidth: 4))
        .shadow(color: turn ? .white.opacity(0.35) : .clear, radius: 22)
        .scaleEffect(turn ? 1.06 : 1)
        .opacity(player.connected ? 1 : 0.55)
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: turn)
    }
}

/// The score sheet, laid out like the Play Nine score card: a column for each player, a row for each hole, a sub total after every
/// hole from the second, and the total at the bottom.
private struct CGSheet: View {
    let game: CardGolfState

    private let holeWidth: CGFloat = 150

    var body: some View {
        let playersCount = max(1, game.players.count)
        let colWidth: CGFloat = min(200, 900 / CGFloat(playersCount))
        let played = game.players.map { $0.scores.count }.max() ?? 0
        let best = game.players.map(\.total).min() ?? 0
        VStack(spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text("SCORE CARD").font(.system(size: 40, weight: .black, design: .rounded)).foregroundStyle(CG.ink)
                Spacer()
                Text("Card Golf \u{00B7} \(game.holes) holes").font(.system(size: 20, weight: .semibold)).foregroundStyle(Color(hex: 0x6A6F78))
            }
            .padding(.bottom, 4)
            VStack(spacing: 0) {
                row(header: true, hole: "HOLE", cells: game.players.map(\.name), colWidth: colWidth, shaded: false)
                ForEach(1 ... game.holes, id: \.self) { hole in
                    row(header: false, hole: "\(hole)", cells: game.players.map { $0.scores.indices.contains(hole - 1) ? "\($0.scores[hole - 1])" : "" }, colWidth: colWidth, shaded: false, flag: true)
                    if hole >= 2 && hole < game.holes {
                        row(header: false, hole: "SUB TOTAL", cells: game.players.map { p in hole <= p.scores.count ? "\(p.scores.prefix(hole).reduce(0, +))" : "" }, colWidth: colWidth, shaded: true)
                    }
                }
                row(header: false, hole: "TOTAL", cells: game.players.map { $0.scores.isEmpty ? "" : "\($0.total)" }, colWidth: colWidth, shaded: true, total: true,
                    highlight: game.players.map { played == game.holes && $0.total == best })
            }
            .overlay(Rectangle().strokeBorder(Color(hex: 0x5D6168), lineWidth: 1))
        }
        .padding(.horizontal, 26).padding(.vertical, 16)
        .background(RoundedRectangle(cornerRadius: 18).fill(.white))
        .shadow(color: .black.opacity(0.3), radius: 24, y: 14)
        .frame(maxHeight: .infinity)
    }

    private func row(header: Bool, hole: String, cells: [String], colWidth: CGFloat, shaded: Bool, flag: Bool = false, total: Bool = false, highlight: [Bool] = []) -> some View {
        HStack(spacing: 0) {
            Group {
                if flag {
                    Text(hole).font(.system(size: 22, weight: .black, design: .rounded))
                        .frame(minWidth: 34).padding(.horizontal, 4)
                        .overlay(RoundedRectangle(cornerRadius: 5).strokeBorder(CG.ink, lineWidth: 2))
                } else {
                    Text(hole).font(.system(size: header ? 24 : 17, weight: .black, design: .rounded))
                }
            }
            .foregroundStyle(CG.ink)
            .frame(width: holeWidth, alignment: .leading).padding(.leading, 10)
            ForEach(Array(cells.enumerated()), id: \.offset) { index, text in
                Text(text)
                    .font(.system(size: header ? 24 : (total ? 34 : 28), weight: header ? .heavy : .black, design: .rounded).italic())
                    .foregroundStyle(highlight.indices.contains(index) && highlight[index] ? CG.darkGreen : (text.hasPrefix("-") ? Color(hex: 0xB3261E) : CG.ink))
                    .lineLimit(1).minimumScaleFactor(0.5)
                    .frame(width: colWidth)
                    .overlay(Rectangle().fill(Color(hex: 0x5D6168)).frame(width: 1), alignment: .leading)
            }
        }
        .frame(height: total ? 52 : 40)
        .background(shaded ? Color(hex: total ? 0xC8CCD2 : 0xD9DBDF) : .white)
        .overlay(Rectangle().fill(Color(hex: 0x5D6168)).frame(height: 1), alignment: .top)
    }
}
