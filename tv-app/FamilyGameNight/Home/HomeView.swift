import SwiftUI

/// The first screen: pick a game. Every game is a tile on one neon rail, in zones (Music, Trivia, Party, Cards, 2 Player).
/// Moving the remote slides the rail under the focused tile, which grows and glows in its colour while the background
/// takes it too; up and down jump to the next zone; clicking opens the game. What the focused game is, how many play and
/// what it needs are in a fixed panel under the rail.
struct HomeView: View {
    @State private var selected: FamilyGame?
    /// The game last opened, so focus returns to its tile when you come back.
    @State private var lastOpened: FamilyGame?
    @FocusState private var focused: FamilyGame?
    /// Play/Pause on the remote turns the menu's theme music off and on; remembered between launches.
    @AppStorage("menuMusicOn") private var musicOn = true
    @State private var appeared = false

    private let games = FamilyGame.menuOrder

    var body: some View {
        ZStack {
            if let game = selected {
                GameHost(game: game, exit: close)
                    .transition(.opacity)
            } else {
                menu
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.25), value: selected)
    }

    private var highlighted: FamilyGame { focused ?? lastOpened ?? games[0] }
    private var highlightedIndex: Int { games.firstIndex(of: highlighted) ?? 0 }

    private var menu: some View {
        ZStack {
            HomeBackground(accent: highlighted.accent)

            VStack(spacing: 0) {
                title
                    .padding(.top, 22)
                    .opacity(appeared ? 1 : 0)
                    .offset(y: appeared ? 0 : -40)

                ZoneStrip(current: highlighted.zone)
                    .padding(.top, 16)
                    .opacity(appeared ? 1 : 0)

                rail

                ZStack {
                    InfoPanel(game: highlighted)
                        .id(highlighted)
                        .transition(.opacity)
                }
                .animation(.easeInOut(duration: 0.2), value: highlighted)
                .padding(.horizontal, 80)
                .opacity(appeared ? 1 : 0)

                footer
                    .padding(.top, 16)
                    .padding(.bottom, 16)
            }
        }
        .onAppear {
            focused = Self.focusForScreenshots ?? lastOpened ?? games.first
            // The CI screenshot job launches with GN_HOME_OPEN=<game> to picture that game's lobby.
            if let game = Self.openForScreenshots, lastOpened == nil { open(game) }
            withAnimation(.easeOut(duration: 0.7)) { appeared = true }
            if musicOn { MenuMusic.shared.start() }
        }
        .onPlayPauseCommand {
            musicOn.toggle()
            if musicOn { MenuMusic.shared.start() } else { MenuMusic.shared.stop() }
        }
        // Up and down have no tile to move to on a single rail, so they jump to the first game of the next zone.
        .onMoveCommand { direction in
            switch direction {
            case .up: jumpZone(-1)
            case .down: jumpZone(1)
            default: break
            }
        }
    }

    /// The rail: all the games side by side, scrolled so the focused tile is in the middle. Tiles away from the middle turn
    /// to face it a little, like the sides of a cover-flow.
    private var rail: some View {
        GeometryReader { geo in
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: FamilyGame.railSpacing) {
                        ForEach(Array(games.enumerated()), id: \.offset) { index, game in
                            Button { open(game) } label: { RailTile(game: game) }
                                .buttonStyle(RailButtonStyle(accent: game.accent))
                                .focused($focused, equals: game)
                                .id(game)
                                .accessibilityLabel(game.title)
                                .rotation3DEffect(.degrees(tilt(index)), axis: (x: 0, y: 1, z: 0), perspective: 0.5)
                                .animation(.spring(response: 0.45, dampingFraction: 0.85), value: highlighted)
                                .opacity(appeared ? 1 : 0)
                                .offset(y: appeared ? 0 : 80)
                                .animation(.spring(response: 0.6, dampingFraction: 0.8).delay(0.15 + Double(min(index, 8)) * 0.07), value: appeared)
                        }
                    }
                    // Room at both ends so the first and last tiles can reach the middle.
                    .padding(.horizontal, max(0, (geo.size.width - FamilyGame.railTileWidth) / 2))
                    .padding(.top, 40)
                    .padding(.bottom, 12)
                }
                .onChange(of: focused) { _, game in
                    guard let game else { return }
                    withAnimation(.easeOut(duration: 0.35)) { proxy.scrollTo(game, anchor: .center) }
                }
            }
        }
        .frame(height: 410)
    }

    /// How far a tile on the rail is turned: none in the middle, more the further away, up to three tiles' worth.
    private func tilt(_ index: Int) -> Double {
        -Double(max(-3, min(3, index - highlightedIndex))) * 11
    }

    /// Moves focus to the first game of the zone before (-1) or after (1) the one that has it.
    private func jumpZone(_ step: Int) {
        var starts: [Int] = []
        for (i, game) in games.enumerated() where i == 0 || games[i - 1].zone != game.zone { starts.append(i) }
        guard let here = starts.lastIndex(where: { $0 <= highlightedIndex }) else { return }
        focused = games[starts[max(0, min(starts.count - 1, here + step))]]
    }

    private var title: some View {
        HStack(alignment: .firstTextBaseline, spacing: 24) {
            Text("FAMILY")
                .font(.system(size: 54, weight: .heavy, design: .monospaced))
                .tracking(8)
                .foregroundStyle(Color(red: 0.10, green: 0.85, blue: 1.0))
                .shadow(color: Color(red: 0.10, green: 0.85, blue: 1.0).opacity(0.9), radius: 18)
            Text("GAME NIGHT")
                .font(.system(size: 78, weight: .black, design: .monospaced))
                .tracking(6)
                .foregroundStyle(.white)
                .shadow(color: .white.opacity(0.6), radius: 4)
                .shadow(color: Color(red: 1.0, green: 0.25, blue: 0.82), radius: 22)
                .shadow(color: Color(red: 1.0, green: 0.25, blue: 0.82).opacity(0.8), radius: 50)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }

    private var footer: some View {
        HStack(spacing: 40) {
            Label("Select to play", systemImage: "hand.tap")
            Label("Browse", systemImage: "arrow.left.and.right")
            Label("Jump zone", systemImage: "arrow.up.and.down")
            Label(musicOn ? "Music on" : "Music off", systemImage: musicOn ? "music.note" : "speaker.slash")
                .contentTransition(.opacity)
            Text("Play/Pause: music on or off")
        }
        .font(.system(size: 22, weight: .semibold))
        .foregroundStyle(.white.opacity(0.85))
        .shadow(color: .black, radius: 4)
        .shadow(color: .black, radius: 8)
    }

    /// The CI screenshot job launches the app with GN_HOME_FOCUS=<game> to picture each tile highlighted.
    private static let openForScreenshots: FamilyGame? =
        ProcessInfo.processInfo.environment["GN_HOME_OPEN"].flatMap(FamilyGame.init(rawValue:))

    private static let focusForScreenshots: FamilyGame? =
        ProcessInfo.processInfo.environment["GN_HOME_FOCUS"].flatMap(FamilyGame.init(rawValue:))

    private func open(_ game: FamilyGame) {
        MenuMusic.shared.stop()
        lastOpened = game
        selected = game
    }

    private func close() {
        selected = nil
        appeared = false
    }
}

/// The zones across the top: the one the highlighted game is in lights up.
private struct ZoneStrip: View {
    let current: GameZone?

    var body: some View {
        HStack(spacing: 16) {
            ForEach(GameZone.allCases) { zone in
                let on = zone == current
                HStack(spacing: 10) {
                    Text(zone.title.uppercased())
                        .font(.system(size: 24, weight: .heavy, design: .monospaced))
                        .tracking(3)
                    Text("\(zone.games.count)")
                        .font(.system(size: 20, weight: .bold, design: .monospaced))
                        .opacity(0.7)
                }
                .foregroundStyle(on ? Color.white : zone.accent.opacity(0.55))
                .padding(.horizontal, 22)
                .padding(.vertical, 8)
                .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(zone.accent.opacity(on ? 0.28 : 0.06)))
                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(zone.accent.opacity(on ? 1 : 0.35), lineWidth: 2))
                .shadow(color: zone.accent.opacity(on ? 0.8 : 0), radius: 16)
                .animation(.easeOut(duration: 0.25), value: on)
            }
        }
    }
}

/// One game on the rail: its logo art in a neon frame, and a bar under it in its zone's colour.
private struct RailTile: View {
    let game: FamilyGame
    @Environment(\.isFocused) private var isFocused

    var body: some View {
        let width = FamilyGame.railTileWidth
        let zone = game.zone?.accent ?? Color(red: 1.0, green: 0.82, blue: 0.25)
        VStack(spacing: 22) {
            Image(game.tileImage)
                .resizable()
                .aspectRatio(contentMode: .fill)
                .frame(width: width, height: width * FamilyGame.tileAspect)
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .strokeBorder(isFocused ? Color.white.opacity(0.92) : Color.white.opacity(0.18), lineWidth: isFocused ? 6 : 2)
                )
            Capsule()
                .fill(zone)
                .frame(width: isFocused ? width : width * 0.8, height: 6)
                .opacity(isFocused ? 1 : 0.55)
                .shadow(color: zone, radius: isFocused ? 10 : 4)
        }
    }
}

/// Grows and lights the tile that has focus in its own colour; dims the others.
private struct RailButtonStyle: ButtonStyle {
    let accent: Color

    func makeBody(configuration: Configuration) -> some View {
        Body(label: configuration.label, accent: accent)
    }

    private struct Body<Label: View>: View {
        let label: Label
        let accent: Color
        @Environment(\.isFocused) private var isFocused

        var body: some View {
            label
                .scaleEffect(isFocused ? 1.14 : 0.9)
                .brightness(isFocused ? 0.03 : -0.32)
                .saturation(isFocused ? 1 : 0.75)
                .shadow(color: isFocused ? accent.opacity(0.85) : Color.black.opacity(0.4), radius: isFocused ? 34 : 10, y: isFocused ? 4 : 8)
                .shadow(color: isFocused ? accent.opacity(0.5) : Color.clear, radius: 80)
                .animation(.spring(response: 0.3, dampingFraction: 0.75), value: isFocused)
        }
    }
}

/// What the focused game is, in a fixed panel: its zone, name and description, and how many play, whether it needs a host
/// and who needs a phone.
private struct InfoPanel: View {
    let game: FamilyGame

    var body: some View {
        let facts = game.facts
        HStack(alignment: .top, spacing: 44) {
            VStack(alignment: .leading, spacing: 12) {
                if let zone = game.zone {
                    Text(zone.title.uppercased())
                        .font(.system(size: 20, weight: .heavy, design: .monospaced))
                        .tracking(4)
                        .foregroundStyle(zone.accent)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 4)
                        .overlay(RoundedRectangle(cornerRadius: 6, style: .continuous).strokeBorder(zone.accent, lineWidth: 2))
                }
                Text(game.title.uppercased())
                    .font(.system(size: 44, weight: .black, design: .monospaced))
                    .tracking(2)
                    .shadow(color: game.accent, radius: 14)
                Text(game.blurb)
                    .font(.system(size: 25, weight: .medium))
                    .foregroundStyle(.white.opacity(0.9))
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            VStack(alignment: .leading, spacing: 10) {
                fact("person.3.fill", facts.players)
                fact(facts.host.icon, facts.host.text)
                VStack(alignment: .leading, spacing: 2) {
                    fact(facts.devices.icon, facts.devices.text)
                    Text(facts.devicesNote)
                        .font(.system(size: 20, weight: .regular))
                        .foregroundStyle(.white.opacity(0.7))
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.leading, 46)
                }
            }
            .frame(width: 600, alignment: .leading)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 36)
        .padding(.vertical, 24)
        .frame(maxWidth: .infinity, minHeight: 236, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color(red: 0.03, green: 0.015, blue: 0.10).opacity(0.92)))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(game.accent, lineWidth: 3))
        .shadow(color: game.accent.opacity(0.55), radius: 28)
    }

    /// One line of the panel: an SF Symbol in the game's colour and a short sentence.
    private func fact(_ icon: String, _ text: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: icon)
                .font(.system(size: 24, weight: .bold))
                .foregroundStyle(game.accent)
                .brightness(0.55)
                .frame(width: 32)
            Text(text).font(.system(size: 26, weight: .semibold))
        }
    }
}

/// Opens the screen for a game. Each game gets a `close` closure to call when
/// the player backs out to the game picker.
struct GameHost: View {
    let game: FamilyGame
    let exit: () -> Void

    var body: some View {
        switch game {
        case .singo: SingoRootView(onExit: exit)
        case .jeopardy: JeopardyRootView(title: "Jeopardy", onExit: exit)
        // Same display: it shows whichever game the host has started, so Feud needs no screen of its own here.
        case .feud: JeopardyRootView(title: "Family Feud", onExit: exit)
        case .spynight: JeopardyRootView(title: "Spy Night", onExit: exit)
        case .piechase: JeopardyRootView(title: "Pie Chase", onExit: exit)
        case .guysvsgals: JeopardyRootView(title: "Guys vs Gals", onExit: exit)
        case .connectfour: JeopardyRootView(title: "Connect Four", onExit: exit)
        case .reversi: JeopardyRootView(title: "Reversi", onExit: exit)
        case .battleship: JeopardyRootView(title: "Battleship", onExit: exit)
        case .guesswho: JeopardyRootView(title: "Guess Who", onExit: exit)
        case .clue: JeopardyRootView(title: "Clue", onExit: exit)
        case .lastcard: JeopardyRootView(title: "Last Card", onExit: exit)
        case .cardgolf: JeopardyRootView(title: "Card Golf", onExit: exit)
        case .overunder: JeopardyRootView(title: "Over Under", onExit: exit)
        case .nobrainer: JeopardyRootView(title: "No-Brainer", onExit: exit)
        }
    }
}

