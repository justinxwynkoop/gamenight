import SwiftUI

/// The first screen: pick a game. Every game is a tile on one neon rail, in groups (Music, Trivia, Party, Cards, 2 Player).
/// Moving the remote slides the rail under the focused tile, which grows and glows in its colour while the background
/// takes it too; clicking opens the game. What the focused game is, how many play and what it needs are in a fixed panel
/// under the rail. The groups are a row of tabs above the rail: swipe up to them, then left and right swings the rail from
/// group to group, and down (or a click) drops back in. The last tab, Options, changes the backdrop and the theme music.
struct HomeView: View {
    /// What the remote is on: a game's tile, a group's tab, or the Options tab.
    private enum MenuFocus: Hashable {
        case game(FamilyGame)
        case zone(GameZone)
        case options
    }

    @State private var selected: FamilyGame?
    /// The game last opened, so focus returns to its tile when you come back.
    @State private var lastOpened: FamilyGame?
    /// The highlighted game: the rail is centred on it and the info panel, the backdrop and the lit tab follow it. On a tab it is
    /// that group's first game (or the one you were on, if the tab is its own group's).
    @State private var current: FamilyGame = FamilyGame.menuOrder[0]
    @FocusState private var focus: MenuFocus?
    @State private var showOptions = false
    /// Play/Pause on the remote turns the menu's theme music off and on; remembered between launches.
    @AppStorage("menuMusicOn") private var musicOn = true
    @AppStorage("menuTrack") private var trackRaw = MenuTrack.happyDance.rawValue
    @AppStorage("menuBackground") private var backgroundRaw = MenuBackground.grid.rawValue
    @AppStorage("menuScanlines") private var scanlines = true
    @AppStorage("menuCalm") private var calm = false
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

    private var highlighted: FamilyGame { current }
    private var highlightedIndex: Int { games.firstIndex(of: current) ?? 0 }
    private var track: MenuTrack { MenuTrack(rawValue: trackRaw) ?? .happyDance }
    private var background: MenuBackground { Self.backgroundForScreenshots ?? MenuBackground(rawValue: backgroundRaw) ?? .grid }

    private var menu: some View {
        ZStack {
            HomeBackground(accent: highlighted.accent, style: background, scanlines: scanlines, calm: calm)

            VStack(spacing: 0) {
                title
                    .padding(.top, 22)
                    .opacity(appeared ? 1 : 0)
                    .offset(y: appeared ? 0 : -40)

                tabs
                    .padding(.top, 10)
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
            // While Options is open the menu behind it is only a backdrop: the remote belongs to the panel.
            .disabled(showOptions)
            .opacity(showOptions ? 0.35 : 1)
            .animation(.easeOut(duration: 0.25), value: showOptions)

            if showOptions {
                OptionsPanel(close: closeOptions)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.trailing, 70)
                    .transition(.move(edge: .trailing).combined(with: .opacity))
            }
        }
        .animation(.easeOut(duration: 0.3), value: showOptions)
        .onAppear {
            let start = Self.focusForScreenshots ?? lastOpened ?? current
            current = start
            focus = .game(start)
            // The CI screenshot job launches with GN_HOME_OPEN=<game> to picture that game's lobby.
            if let game = Self.openForScreenshots, lastOpened == nil { open(game) }
            if Self.optionsForScreenshots { showOptions = true }
            withAnimation(.easeOut(duration: 0.7)) { appeared = true }
            if musicOn { MenuMusic.shared.start(track) }
        }
        .onPlayPauseCommand { musicOn.toggle() }
        // The theme follows the Options: a new pick starts at once, and the music switch starts and stops it.
        .onChange(of: trackRaw) { _, _ in if musicOn && selected == nil { MenuMusic.shared.start(track) } }
        .onChange(of: musicOn) { _, on in
            guard selected == nil else { return }
            if on { MenuMusic.shared.start(track) } else { MenuMusic.shared.stop() }
        }
        .onChange(of: focus) { old, new in followFocus(from: old, to: new) }
    }

    /// Keeps the highlighted game in step with the remote. On a tab, the rail swings to that group's first game; coming up
    /// from the rail the remote lands on the tab of the group it was in, not on whichever tab was nearest.
    private func followFocus(from old: MenuFocus?, to new: MenuFocus?) {
        switch new {
        case .game(let game):
            current = game
        case .zone(let zone):
            if case .game(let from)? = old, let home = from.zone, home != zone {
                focus = .zone(home)
            } else if current.zone != zone, let first = zone.games.first {
                current = first
            }
        case .options, nil:
            break
        }
    }

    /// The groups across the top, and Options: the highlighted game's group is lit.
    private var tabs: some View {
        HStack(spacing: 10) {
            ForEach(GameZone.allCases) { zone in
                let on = current.zone == zone
                Button { focus = .game(current) } label: {
                    HStack(spacing: 10) {
                        Text(zone.title.uppercased())
                            .font(.system(size: 26, weight: .heavy, design: .monospaced))
                            .tracking(3)
                        Text("\(zone.games.count)")
                            .font(.system(size: 19, weight: .bold, design: .monospaced))
                            .opacity(0.65)
                    }
                }
                .buttonStyle(TabButtonStyle(accent: zone.accent, on: on))
                .focused($focus, equals: .zone(zone))
                .accessibilityLabel(zone.title)
            }
            Rectangle()
                .fill(Color(red: 0.10, green: 0.85, blue: 1.0).opacity(0.4))
                .frame(width: 2, height: 34)
                .padding(.horizontal, 10)
            Button { openOptions() } label: {
                Label("OPTIONS", systemImage: "slider.horizontal.3")
                    .font(.system(size: 26, weight: .heavy, design: .monospaced))
                    .tracking(3)
            }
            .buttonStyle(TabButtonStyle(accent: Color(red: 1.0, green: 0.82, blue: 0.25), on: false))
            .focused($focus, equals: .options)
        }
        .opacity(appeared ? 1 : 0)
    }

    /// The rail: all the games side by side, scrolled so the highlighted tile is in the middle. Tiles away from the middle turn
    /// to face it a little, like the sides of a cover-flow.
    private var rail: some View {
        GeometryReader { geo in
            ScrollViewReader { proxy in
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: FamilyGame.railSpacing) {
                        ForEach(Array(games.enumerated()), id: \.offset) { index, game in
                            Button { open(game) } label: { RailTile(game: game, lit: current == game) }
                                .buttonStyle(RailButtonStyle(accent: game.accent, lit: current == game))
                                .focused($focus, equals: .game(game))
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
                .onAppear { DispatchQueue.main.async { proxy.scrollTo(current, anchor: .center) } }
                .onChange(of: current) { _, game in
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

    private func openOptions() { showOptions = true }

    private func closeOptions() {
        showOptions = false
        focus = .options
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
            Label("Up: groups and options", systemImage: "arrow.up")
            Label(musicOn ? track.title : "Music off", systemImage: musicOn ? "music.note" : "speaker.slash")
                .contentTransition(.opacity)
            Text("Play/Pause: music on or off")
        }
        .font(.system(size: 22, weight: .semibold))
        .foregroundStyle(.white.opacity(0.85))
        .shadow(color: .black, radius: 4)
        .shadow(color: .black, radius: 8)
    }

    /// The CI screenshot job launches the app with GN_HOME_FOCUS=<game> to picture each tile highlighted, GN_HOME_BG=<backdrop>
    /// to picture a backdrop and GN_HOME_OPTIONS=1 to picture the Options.
    private static let openForScreenshots: FamilyGame? =
        ProcessInfo.processInfo.environment["GN_HOME_OPEN"].flatMap(FamilyGame.init(rawValue:))

    private static let focusForScreenshots: FamilyGame? =
        ProcessInfo.processInfo.environment["GN_HOME_FOCUS"].flatMap(FamilyGame.init(rawValue:))

    private static let backgroundForScreenshots: MenuBackground? =
        ProcessInfo.processInfo.environment["GN_HOME_BG"].flatMap(MenuBackground.init(rawValue:))

    private static let optionsForScreenshots: Bool = ProcessInfo.processInfo.environment["GN_HOME_OPTIONS"] == "1"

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

/// A tab across the top: the group's name in its colour, a lit bar under it for the highlighted game's group, and a frame and
/// glow while the remote is on it.
private struct TabButtonStyle: ButtonStyle {
    let accent: Color
    let on: Bool

    func makeBody(configuration: Configuration) -> some View {
        Body(label: configuration.label, accent: accent, on: on)
    }

    private struct Body<Label: View>: View {
        let label: Label
        let accent: Color
        let on: Bool
        @Environment(\.isFocused) private var isFocused

        var body: some View {
            label
                .foregroundStyle(isFocused || on ? Color.white : accent.opacity(0.6))
                .shadow(color: on ? accent.opacity(0.9) : .clear, radius: 10)
                .padding(.horizontal, 26)
                .padding(.top, 10)
                .padding(.bottom, 18)
                .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(accent.opacity(isFocused ? 0.30 : 0)))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(accent, lineWidth: isFocused ? 3 : 0))
                .overlay(alignment: .bottom) {
                    Capsule()
                        .fill(accent)
                        .frame(height: 5)
                        .padding(.horizontal, 26)
                        .padding(.bottom, 7)
                        .shadow(color: accent, radius: 8)
                        .opacity(on && !isFocused ? 1 : 0)
                }
                .shadow(color: isFocused ? accent.opacity(0.8) : .clear, radius: 18)
                .scaleEffect(isFocused ? 1.06 : 1)
                .animation(.easeOut(duration: 0.2), value: isFocused)
        }
    }
}

/// The Options: the backdrop, the theme music, and the looks. Left and right change the row the remote is on (a click does too);
/// Menu closes it. Each choice takes effect at once, so you see the backdrop and hear the theme while you choose.
private struct OptionsPanel: View {
    let close: () -> Void

    private enum Row: Hashable { case background, track, music, scanlines, calm, done }

    @AppStorage("menuMusicOn") private var musicOn = true
    @AppStorage("menuTrack") private var trackRaw = MenuTrack.happyDance.rawValue
    @AppStorage("menuBackground") private var backgroundRaw = MenuBackground.grid.rawValue
    @AppStorage("menuScanlines") private var scanlines = true
    @AppStorage("menuCalm") private var calm = false
    @FocusState private var focus: Row?

    private var track: MenuTrack { MenuTrack(rawValue: trackRaw) ?? .happyDance }
    private var background: MenuBackground { MenuBackground(rawValue: backgroundRaw) ?? .grid }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("OPTIONS")
                .font(.system(size: 44, weight: .black, design: .monospaced))
                .tracking(6)
                .foregroundStyle(.white)
                .shadow(color: Color(red: 0.10, green: 0.85, blue: 1.0), radius: 14)
                .padding(.bottom, 4)
            row(.background, "BACKGROUND", background.title, "\(background.blurb) · \(index(of: background)) of \(MenuBackground.allCases.count)", pick: true) {
                backgroundRaw = background.stepped($0).rawValue
            }
            row(.track, "THEME MUSIC", track.title, "\(track.blurb) · \(index(of: track)) of \(MenuTrack.allCases.count)", pick: true) {
                // Choosing a theme means you want to hear it: switch the music on if it was off.
                musicOn = true
                trackRaw = track.stepped($0).rawValue
            }
            row(.music, "MUSIC", musicOn ? "On" : "Off", "The theme on the menu and in the lobbies", pick: false) { _ in musicOn.toggle() }
            row(.scanlines, "SCAN LINES", scanlines ? "On" : "Off", "Fine lines, like an old tube", pick: false) { _ in scanlines.toggle() }
            row(.calm, "CALM MOTION", calm ? "On" : "Off", "Keeps the backdrop still", pick: false) { _ in calm.toggle() }
            Button { close() } label: {
                Text("DONE")
                    .font(.system(size: 28, weight: .heavy, design: .monospaced))
                    .tracking(6)
                    .foregroundStyle(Color(red: 1.0, green: 0.82, blue: 0.25))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
            }
            .buttonStyle(OptionRowStyle())
            .focused($focus, equals: .done)
            Text("Left and right change · Menu closes")
                .font(.system(size: 20, weight: .medium))
                .foregroundStyle(.white.opacity(0.6))
                .frame(maxWidth: .infinity)
        }
        .padding(34)
        .frame(width: 720)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color(red: 0.02, green: 0.01, blue: 0.08).opacity(0.94)))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Color(red: 0.10, green: 0.85, blue: 1.0), lineWidth: 3))
        .shadow(color: Color(red: 0.10, green: 0.85, blue: 1.0).opacity(0.5), radius: 30)
        .focusSection()
        .onAppear { focus = .background }
        .onExitCommand { close() }
    }

    private func index<T: CaseIterable & Equatable>(of value: T) -> Int {
        (Array(T.allCases).firstIndex(of: value) ?? 0) + 1
    }

    /// One row: its name, the choice (between arrows for a list, a pill for a switch) and a line about it.
    private func row(_ id: Row, _ label: String, _ value: String, _ note: String, pick: Bool, change: @escaping (Int) -> Void) -> some View {
        Button { change(1) } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(label)
                        .font(.system(size: 22, weight: .heavy, design: .monospaced))
                        .tracking(3)
                        .foregroundStyle(.white.opacity(0.7))
                    Spacer()
                    if pick {
                        Text("‹  \(value)  ›").font(.system(size: 30, weight: .bold))
                    } else {
                        Text(value)
                            .font(.system(size: 26, weight: .bold))
                            .padding(.horizontal, 18)
                            .padding(.vertical, 4)
                            .background(Capsule().fill(value == "On" ? Color(red: 0.10, green: 0.85, blue: 1.0).opacity(0.35) : Color.white.opacity(0.12)))
                    }
                }
                Text(note)
                    .font(.system(size: 21, weight: .regular))
                    .foregroundStyle(.white.opacity(0.65))
            }
            .foregroundStyle(.white)
            .padding(.horizontal, 22)
            .padding(.vertical, 12)
        }
        .buttonStyle(OptionRowStyle())
        .focused($focus, equals: id)
        .onMoveCommand { direction in
            switch direction {
            case .left: change(-1)
            case .right: change(1)
            default: break
            }
        }
    }
}

/// A row of the Options: a faint frame, lit in cyan while the remote is on it.
private struct OptionRowStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        Body(label: configuration.label)
    }

    private struct Body<Label: View>: View {
        let label: Label
        @Environment(\.isFocused) private var isFocused

        var body: some View {
            label
                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color(red: 0.10, green: 0.85, blue: 1.0).opacity(isFocused ? 0.18 : 0.04)))
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(Color(red: 0.10, green: 0.85, blue: 1.0).opacity(isFocused ? 1 : 0.22), lineWidth: isFocused ? 3 : 1.5))
                .shadow(color: isFocused ? Color(red: 0.10, green: 0.85, blue: 1.0).opacity(0.5) : .clear, radius: 14)
                .animation(.easeOut(duration: 0.15), value: isFocused)
        }
    }
}

/// One game on the rail: its logo art in a neon frame, and a bar under it in its zone's colour.
private struct RailTile: View {
    let game: FamilyGame
    /// The highlighted game stays lit while the remote is on a tab.
    var lit = false
    @Environment(\.isFocused) private var isFocused

    var body: some View {
        let on = isFocused || lit
        let width = FamilyGame.railTileWidth
        let zone = game.zone?.accent ?? Color(red: 1.0, green: 0.82, blue: 0.25)
        VStack(spacing: 22) {
            Image(game.tileImage)
                .resizable()
                .aspectRatio(contentMode: .fill)
                .frame(width: width, height: width * FamilyGame.tileAspect)
                .overlay(alignment: .bottom) {
                    if game == .blitz {
                        Image(uiImage: RewindArt.marquee).resizable().scaledToFit()
                            .frame(width:width, height:width * FamilyGame.tileAspect)
                            .background(.black.opacity(0.26))
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                .overlay(
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .strokeBorder(on ? Color.white.opacity(0.92) : Color.white.opacity(0.18), lineWidth: on ? 6 : 2)
                )
            Capsule()
                .fill(zone)
                .frame(width: on ? width : width * 0.8, height: 6)
                .opacity(on ? 1 : 0.55)
                .shadow(color: zone, radius: on ? 10 : 4)
        }
    }
}

/// Grows and lights the tile that has focus in its own colour; dims the others.
private struct RailButtonStyle: ButtonStyle {
    let accent: Color
    var lit = false

    func makeBody(configuration: Configuration) -> some View {
        Body(label: configuration.label, accent: accent, lit: lit)
    }

    private struct Body<Label: View>: View {
        let label: Label
        let accent: Color
        let lit: Bool
        @Environment(\.isFocused) private var isFocused

        var body: some View {
            let on = isFocused || lit
            label
                .scaleEffect(on ? 1.14 : 0.9)
                .brightness(on ? 0.03 : -0.32)
                .saturation(on ? 1 : 0.75)
                .shadow(color: on ? accent.opacity(0.85) : Color.black.opacity(0.4), radius: on ? 34 : 10, y: on ? 4 : 8)
                .shadow(color: on ? accent.opacity(0.5) : Color.clear, radius: 80)
                .animation(.spring(response: 0.3, dampingFraction: 0.75), value: on)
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
        case .blitz: BlitzView(exit: exit)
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
        case .wordlink, .oddonein: JeopardyRootView(title: game.title, onExit: exit)
        }
    }
}

