import SwiftUI

// Battleship on the TV: the two seas side by side, as big as the screen allows, the one being shot at lit up, and the shots
// and the ships already sunk on each. The fleets are secret: nothing else shows. These follow the web TV
// (public/games/battleship/tv.js).

private enum BS {
    static let seaTop = Color(hex: 0x1B6FB5)
    static let seaBottom = Color(hex: 0x0A3A6B)
    static let gold = Color(hex: 0xFFD54A)
    static let cyan = Color(hex: 0x2EC4FF)
    static let dim = Color(hex: 0xA9C4D8)
    static let hit = Color(hex: 0xFF5A36)
}

/// The Battleship screen for the current state.
struct BattleshipContent: View {
    let state: ServerState

    var body: some View {
        if let game = state.battleship {
            BattleshipScreen(game: game)
        }
    }
}

struct BattleshipScreen: View {
    let game: BattleshipState

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x07182B), Color(hex: 0x030A14)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            RadialGradient(colors: [BS.cyan.opacity(0.22), .clear], center: .top, startRadius: 0, endRadius: 800)
                .ignoresSafeArea()
            if game.isOver {
                CelebrationBurst(colors: [.white, BS.gold, BS.cyan])
                    .transition(.opacity)
            }
            VStack(spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    HStack(spacing: 0) {
                        Text("Battle").foregroundStyle(.white)
                        Text("ship").foregroundStyle(BS.cyan)
                    }
                    .font(.system(size: 54, weight: .black, design: .rounded))
                    Spacer(minLength: 30)
                    nowText
                }
                if game.phase == "placing" {
                    BSPlacing(game: game)
                } else {
                    GeometryReader { geo in
                        // Each sea as big as the screen allows: half the width, and the height less the name line above it.
                        let side = max(200, min(geo.size.height - 120, geo.size.width / 2 - 70))
                        HStack(alignment: .top, spacing: 60) {
                            BSSide(game: game, seat: 0, side: side)
                            BSSide(game: game, seat: 1, side: side)
                        }
                        .frame(width: geo.size.width, height: geo.size.height)
                    }
                }
            }
            .padding(.horizontal, 80)
            .padding(.top, 50)
            .padding(.bottom, 56)
        }
        .animation(.easeInOut(duration: 0.3), value: game.phase)
    }

    /// Who is to fire, or who won (in the corner at the top: the bottom of a TV screen can be cut off).
    private var nowText: some View {
        VStack(alignment: .trailing, spacing: 2) {
            if game.phase == "placing" {
                Text("Hide your fleets").font(.system(size: 44, weight: .heavy, design: .rounded))
            } else if game.isOver {
                Text(game.lineText.text).font(.system(size: 46, weight: .black, design: .rounded))
                    .transition(.scale.combined(with: .opacity))
            } else {
                Text(game.player(seat: game.turn).map { "\($0.name) to fire" } ?? game.lineText.text)
                    .font(.system(size: 44, weight: .heavy, design: .rounded))
                if let last = game.last {
                    Text(Self.lastText(game: game, last: last)).font(.system(size: 26, weight: .semibold)).foregroundStyle(BS.dim)
                }
            }
        }
        .foregroundStyle(.white)
        .lineLimit(1).minimumScaleFactor(0.5)
    }

    static func lastText(game: BattleshipState, last: BSLast) -> String {
        let who = game.player(seat: last.seat)?.name ?? "Someone"
        let square = "\(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"][min(max(last.c, 0), 9)])\(last.r + 1)"
        switch last.result {
        case "miss": return "\(who) fired at \(square): miss"
        case "hit": return "\(who) fired at \(square): HIT!"
        default: return "\(who) fired at \(square): sunk the \(last.ship ?? "ship")!"
        }
    }
}

/// While the fleets are being hidden: the two players and whether they are ready.
private struct BSPlacing: View {
    let game: BattleshipState

    var body: some View {
        VStack(spacing: 40) {
            Spacer()
            HStack(spacing: 70) {
                ForEach(0 ..< 2, id: \.self) { seat in
                    let player = game.player(seat: seat)
                    VStack(spacing: 14) {
                        Circle().fill(player.map { Color(hexText: $0.color) } ?? Color.gray.opacity(0.4)).frame(width: 90, height: 90)
                        Text(player?.name ?? "Waiting\u{2026}").font(.system(size: 38, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.5)
                        Text(player?.ready == true ? "READY" : "PLACING SHIPS\u{2026}")
                            .font(.system(size: 22, weight: .heavy)).kerning(2)
                            .foregroundStyle(player?.ready == true ? BS.gold : BS.dim)
                    }
                    .padding(.vertical, 26).padding(.horizontal, 30)
                    .frame(width: 330)
                    .background(RoundedRectangle(cornerRadius: 28).fill(Color.white.opacity(player?.ready == true ? 0.15 : 0.06)))
                    .overlay(RoundedRectangle(cornerRadius: 28).strokeBorder(player?.ready == true ? BS.gold : .clear, lineWidth: 6))
                    .foregroundStyle(.white)
                }
            }
            VStack(spacing: 6) {
                Text(game.players.allSatisfy(\.ready) ? "Both fleets are hidden!" : "Place your ships on your phone")
                    .font(.system(size: 40, weight: .bold, design: .rounded))
                Text("Five ships: the Carrier, Battleship, Cruiser, Submarine and Destroyer. Nobody else can see yours.")
                    .font(.system(size: 26, weight: .medium)).foregroundStyle(BS.dim)
            }
            .foregroundStyle(.white)
            Spacer()
        }
        .frame(maxWidth: .infinity)
    }
}

/// One player's side: name and wins, the sea, and what is left of the fleet.
private struct BSSide: View {
    let game: BattleshipState
    let seat: Int
    let side: CGFloat

    var body: some View {
        let player = game.player(seat: seat)
        let target = game.phase == "playing" && game.turn == 1 - seat
        let won = game.isOver && game.winner == seat
        let sea = game.sea(seat: seat)
        let sunkNames = Set((sea?.sunk ?? []).map(\.name))
        VStack(spacing: 14) {
            HStack(spacing: 14) {
                Circle().fill(player.map { Color(hexText: $0.color) } ?? Color.gray).frame(width: 30, height: 30)
                Text(player?.name ?? "\u{2026}").font(.system(size: 36, weight: .heavy, design: .rounded)).lineLimit(1).minimumScaleFactor(0.5)
                Text(won ? "WINNER!" : target ? "UNDER FIRE" : "")
                    .font(.system(size: 20, weight: .heavy)).kerning(2)
                    .foregroundStyle(won ? BS.gold : BS.hit)
                Spacer(minLength: 0)
                Text("\(player?.wins ?? 0) \(player?.wins == 1 ? "win" : "wins")")
                    .font(.system(size: 24, weight: .semibold)).foregroundStyle(BS.dim)
            }
            .frame(width: side)
            BSSea(game: game, seat: seat, side: side)
                .frame(width: side, height: side)
                .opacity(game.phase == "playing" && !target ? 0.62 : 1)
                .overlay(RoundedRectangle(cornerRadius: side * 0.025).strokeBorder(target ? BS.hit : (won ? BS.gold : .clear), lineWidth: 6))
            HStack(spacing: 18) {
                ForEach(game.ships, id: \.name) { ship in
                    HStack(spacing: 3) {
                        ForEach(0 ..< ship.size, id: \.self) { _ in
                            RoundedRectangle(cornerRadius: 3)
                                .fill(sunkNames.contains(ship.name) ? BS.hit.opacity(0.7) : Color.white.opacity(0.85))
                                .frame(width: 14, height: 14)
                        }
                    }
                    .opacity(sunkNames.contains(ship.name) ? 0.5 : 1)
                }
            }
        }
        .foregroundStyle(.white)
        .opacity(player?.connected == false ? 0.55 : 1)
    }
}

/// A sea: water, grid, the ships sunk there (and, at the end, the ships that survived), every shot, and the crosshair.
private struct BSSea: View {
    let game: BattleshipState
    let seat: Int
    let side: CGFloat
    @State private var beat = false

    var body: some View {
        let n = game.size
        let cell = side / CGFloat(max(n, 1))
        let sea = game.sea(seat: seat)
        let target = game.phase == "playing" && game.turn == 1 - seat
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: side * 0.025)
                .fill(LinearGradient(colors: [BS.seaTop, BS.seaBottom], startPoint: .topLeading, endPoint: .bottomTrailing))
                .shadow(color: .black.opacity(0.5), radius: 20, y: 12)
            Path { path in
                for i in 0 ... n {
                    let p = CGFloat(i) * cell
                    path.move(to: CGPoint(x: p, y: 0)); path.addLine(to: CGPoint(x: p, y: cell * CGFloat(n)))
                    path.move(to: CGPoint(x: 0, y: p)); path.addLine(to: CGPoint(x: cell * CGFloat(n), y: p))
                }
            }
            .stroke(Color.white.opacity(0.16), lineWidth: 1.2)
            // Ships sunk (grey and scorched), and the survivors once the game is over.
            ForEach(Array((sea?.sunk ?? []).enumerated()), id: \.offset) { item in hull(item.element, cell: cell, sunk: true) }
            ForEach(Array((sea?.reveal ?? []).enumerated()), id: \.offset) { item in hull(item.element, cell: cell, sunk: false) }
            // Every shot.
            ForEach(0 ..< n * n, id: \.self) { i in
                let r = i / n
                let c = i % n
                if let shot = game.shot(seat: seat, row: r, col: c) {
                    let fresh = game.last.map { $0.n == game.moves && $0.r == r && $0.c == c && $0.seat == 1 - seat } ?? false
                    ZStack {
                        if shot == "miss" {
                            Circle().fill(Color.white.opacity(0.85)).frame(width: cell * 0.3, height: cell * 0.3)
                        } else {
                            Circle().fill(RadialGradient(colors: [BS.gold, BS.hit, Color(hex: 0x9A1B0A)], center: .center, startRadius: 0, endRadius: cell * 0.4))
                                .frame(width: cell * 0.62, height: cell * 0.62)
                                .shadow(color: BS.hit, radius: fresh ? 12 : 4)
                        }
                    }
                    .scaleEffect(fresh ? 1.2 : 1)
                    .frame(width: cell, height: cell)
                    .offset(x: CGFloat(c) * cell, y: CGFloat(r) * cell)
                    .transition(.scale)
                }
            }
            // The crosshair on the square the shooter has picked.
            if target, let hover = game.hover {
                ZStack {
                    Circle().strokeBorder(BS.gold, lineWidth: 5).padding(cell * 0.1)
                    Rectangle().fill(BS.gold).frame(width: 4, height: cell * 0.9)
                    Rectangle().fill(BS.gold).frame(width: cell * 0.9, height: 4)
                }
                .shadow(color: BS.gold, radius: 8)
                .scaleEffect(beat ? 1.08 : 0.92)
                .frame(width: cell, height: cell)
                .offset(x: CGFloat(hover.c) * cell, y: CGFloat(hover.r) * cell)
            }
        }
        .frame(width: side, height: side)
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: game.moves)
        .onAppear {
            withAnimation(.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) { beat = true }
        }
    }

    /// A ship's hull over the squares it covers.
    private func hull(_ ship: BSShip, cell: CGFloat, sunk: Bool) -> some View {
        let across = ship.dir != "v"
        let length = CGFloat(ship.size) * cell
        return RoundedRectangle(cornerRadius: cell * 0.3)
            .fill(sunk ? Color(hex: 0x6C7683) : Color(hex: 0x9FB3C8))
            .overlay(RoundedRectangle(cornerRadius: cell * 0.3).strokeBorder(sunk ? BS.hit.opacity(0.8) : Color.white.opacity(0.6), lineWidth: 3))
            .frame(width: across ? length - cell * 0.14 : cell * 0.86, height: across ? cell * 0.86 : length - cell * 0.14)
            .offset(x: CGFloat(ship.c) * cell + cell * 0.07, y: CGFloat(ship.r) * cell + cell * 0.07)
    }
}
