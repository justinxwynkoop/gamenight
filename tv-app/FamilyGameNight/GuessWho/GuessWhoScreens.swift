import SwiftUI

// Guess Who on the TV: the board of 24 faces in the middle, the two players either side with their faces-left counts and whose
// turn it is to ask. The board is always whole (each player's flipped-down faces are private to their phone). When the game
// ends both secret faces light up. These follow the web TV (public/games/guesswho/tv.js).

private enum GW {
    static let accent = Color(hex: 0xFFB020)
    static let dim = Color(hex: 0xCDB8F0)
    static let cardTop = Color(hex: 0x5B3A96)
    static let cardBottom = Color(hex: 0x37216A)
}

/// The Guess Who screen for the current state.
struct GuessWhoContent: View {
    let state: ServerState

    var body: some View {
        if let game = state.guessWho {
            GuessWhoScreen(game: game)
        }
    }
}

struct GuessWhoScreen: View {
    let game: GuessWhoState
    private let columns = 6

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x2A1646), Color(hex: 0x120A24)], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            RadialGradient(colors: [GW.accent.opacity(0.2), .clear], center: .top, startRadius: 0, endRadius: 800)
                .ignoresSafeArea()
            if game.isOver {
                CelebrationBurst(colors: [.white, GW.accent, Color(hex: 0xB07BFF)])
                    .transition(.opacity)
            }
            VStack(spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    HStack(spacing: 0) {
                        Text("Guess ").foregroundStyle(.white)
                        Text("Who?").foregroundStyle(GW.accent)
                    }
                    .font(.system(size: 54, weight: .black, design: .rounded))
                    Spacer(minLength: 30)
                    nowText
                }
                GeometryReader { geo in
                    let gap: CGFloat = 12
                    let rows = CGFloat(game.board.count / columns + (game.board.count % columns == 0 ? 0 : 1))
                    // A card is a face (100 x 120) and a name line: about 1.4 times as tall as it is wide.
                    let byHeight = (geo.size.height - gap * (rows - 1)) / rows / 1.4
                    let byWidth = (geo.size.width - 2 * (GWPlayerCard.width + 40) - gap * CGFloat(columns - 1)) / CGFloat(columns)
                    let cardWidth = max(60, min(byHeight, byWidth))
                    HStack(spacing: 40) {
                        GWPlayerCard(game: game, seat: 0)
                        GWBoard(game: game, columns: columns, cardWidth: cardWidth, gap: gap)
                        GWPlayerCard(game: game, seat: 1)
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

    /// Who is to ask, or who won (in the corner at the top: the bottom of a TV screen can be cut off).
    private var nowText: some View {
        VStack(alignment: .trailing, spacing: 2) {
            if game.isOver {
                Text(game.lineText.text).font(.system(size: 46, weight: .black, design: .rounded))
                    .transition(.scale.combined(with: .opacity))
                Text(game.lineText.next).font(.system(size: 26, weight: .semibold)).foregroundStyle(GW.dim)
            } else {
                Text(game.player(seat: game.turn).map { "\($0.name) to ask" } ?? game.lineText.text)
                    .font(.system(size: 44, weight: .heavy, design: .rounded))
                Text("a yes or no question, out loud").font(.system(size: 26, weight: .semibold)).foregroundStyle(GW.dim)
            }
        }
        .foregroundStyle(.white)
        .lineLimit(1).minimumScaleFactor(0.5)
    }
}

/// One player, small: name, faces left, wins. The player whose turn it is to ask has a bright border.
private struct GWPlayerCard: View {
    static let width: CGFloat = 250
    let game: GuessWhoState
    let seat: Int

    var body: some View {
        let player = game.player(seat: seat)
        let turn = game.phase == "playing" && game.turn == seat
        let won = game.isOver && game.winner == seat
        VStack(spacing: 8) {
            Circle().fill(player.map { Color(hexText: $0.color) } ?? Color.gray.opacity(0.4)).frame(width: 84, height: 84)
            Text(player?.name ?? "Waiting\u{2026}")
                .font(.system(size: 34, weight: .heavy, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.5)
            Text(won ? "WINNER!" : turn ? "YOUR QUESTION" : (player?.connected == false ? "AWAY" : " "))
                .font(.system(size: 20, weight: .heavy)).kerning(2)
                .foregroundStyle(turn || won ? .white : GW.dim)
            Text("\(player?.left ?? game.board.count)").font(.system(size: 60, weight: .black, design: .rounded))
            Text(player?.left == 1 ? "face left" : "faces left").font(.system(size: 22, weight: .semibold)).foregroundStyle(GW.dim)
            Text("\(player?.wins ?? 0) \(player?.wins == 1 ? "win" : "wins")")
                .font(.system(size: 22, weight: .semibold)).foregroundStyle(GW.dim)
        }
        .padding(.vertical, 22).padding(.horizontal, 14)
        .frame(width: Self.width)
        .foregroundStyle(.white)
        .background(RoundedRectangle(cornerRadius: 26).fill(Color.white.opacity(turn || won ? 0.15 : 0.06)))
        .overlay(RoundedRectangle(cornerRadius: 26).strokeBorder(won ? Color(hex: 0xFFD54A) : (turn ? GW.accent : .clear), lineWidth: 7))
        .shadow(color: turn ? GW.accent.opacity(0.5) : .clear, radius: 28)
        .scaleEffect(turn ? 1.04 : 1)
        .opacity(player?.connected == false ? 0.55 : 1)
        .animation(.spring(response: 0.4, dampingFraction: 0.7), value: turn)
    }
}

/// The board: every face with its name; once the game is over the two secret faces are ringed in their owners' colours and a
/// wrong guess is marked.
private struct GWBoard: View {
    let game: GuessWhoState
    let columns: Int
    let cardWidth: CGFloat
    let gap: CGFloat

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.fixed(cardWidth), spacing: gap), count: columns), spacing: gap) {
            ForEach(game.board) { face in
                GWCard(face: face, game: game, width: cardWidth)
            }
        }
        .frame(width: cardWidth * CGFloat(columns) + gap * CGFloat(columns - 1))
    }
}

private struct GWCard: View {
    let face: GWCharacter
    let game: GuessWhoState
    let width: CGFloat

    var body: some View {
        let owner = game.isOver ? game.owner(of: face.id) : nil
        let wrong = game.isOver && owner == nil && game.last?.guess == face.id
        let faded = game.isOver && owner == nil && !wrong
        let ring: Color? = owner.flatMap { game.player(seat: $0) }.map { Color(hexText: $0.color) } ?? (wrong ? Color(hex: 0xFF5A5A) : nil)
        VStack(spacing: 3) {
            GWFace(character: face)
                .background(RoundedRectangle(cornerRadius: 8).fill(Color.white.opacity(0.1)))
                .clipShape(RoundedRectangle(cornerRadius: 8))
            Text(face.name)
                .font(.system(size: max(14, width * 0.18), weight: .heavy, design: .rounded))
                .lineLimit(1).minimumScaleFactor(0.6)
        }
        .padding(width * 0.06)
        .frame(width: width)
        .foregroundStyle(.white)
        .background(RoundedRectangle(cornerRadius: 12).fill(LinearGradient(colors: [GW.cardTop, GW.cardBottom], startPoint: .top, endPoint: .bottom)))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(ring ?? .clear, style: StrokeStyle(lineWidth: 5, dash: wrong ? [8, 5] : [])))
        .shadow(color: ring?.opacity(0.8) ?? .clear, radius: owner != nil ? 14 : 0)
        .opacity(faded ? 0.38 : 1)
        .saturation(faded ? 0 : 1)
        .scaleEffect(owner != nil ? 1.05 : 1)
        .animation(.spring(response: 0.45, dampingFraction: 0.7), value: game.phase)
    }
}
