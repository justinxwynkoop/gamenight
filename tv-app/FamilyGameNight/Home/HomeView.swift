import SwiftUI

/// The first screen: pick a game. Moving the remote highlights a tile (it
/// grows and the background changes colour); clicking opens the game, or a folder of games (Menu goes back out).
struct HomeView: View {
    @State private var selected: FamilyGame?
    /// The folder being looked into; nil at the top of the menu.
    @State private var openFolder: GameFolder?
    /// The game last opened, so focus returns to its tile when you come back.
    @State private var lastOpened: FamilyGame?
    @FocusState private var focused: HomeItem?
    /// Play/Pause on the remote turns the menu's theme music off and on; remembered between launches.
    @AppStorage("menuMusicOn") private var musicOn = true
    @State private var appeared = false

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

    /// The tiles on show: the top of the menu, or the games in the open folder.
    private var items: [HomeItem] { openFolder.map { $0.games.map(HomeItem.game) } ?? HomeItem.top }

    /// Menu goes back out of an open folder; with none open there is no action, so Menu leaves the app as usual.
    private var exitAction: (() -> Void)? {
        guard openFolder != nil else { return nil }
        return { closeFolder() }
    }

    private var highlighted: HomeItem { focused ?? lastOpened.map(HomeItem.game) ?? items[0] }

    private var menu: some View {
        ZStack {
            HomeBackground(accent: highlighted.accent)

            VStack(spacing: 0) {
                title
                    .padding(.top, 24)
                    .opacity(appeared ? 1 : 0)
                    .offset(y: appeared ? 0 : -40)

                Spacer(minLength: 12)

                VStack(spacing: FamilyGame.rowSpacing) {
                    ForEach(Array(FamilyGame.rows(of: items).enumerated()), id: \.offset) { rowIndex, row in
                        HStack(spacing: FamilyGame.cardSpacing) {
                            ForEach(row) { item in
                                let index = items.firstIndex(of: item) ?? 0
                                Button { open(item) } label: { TileCard(item: item, width: FamilyGame.cardWidth(count: items.count)) }
                                    .buttonStyle(TileButtonStyle())
                                    .focused($focused, equals: item)
                                    .accessibilityLabel(item.title)
                                    .anchorPreference(key: TileFrames.self, value: .bounds) { [item: $0] }
                                    .opacity(appeared ? 1 : 0)
                                    .offset(y: appeared ? 0 : 80)
                                    .animation(.spring(response: 0.6, dampingFraction: 0.8).delay(0.15 + Double(index) * 0.1), value: appeared)
                            }
                        }
                        .offset(x: FamilyGame.rowShift(rowIndex, count: items.count))
                    }
                }
                // A new set of tiles when a folder opens or closes, so they come in fresh.
                .id(openFolder)

                Spacer(minLength: 12)

                footer
                    .padding(.top, 14)
                    .padding(.bottom, 14)
            }
            .padding(.horizontal, 80)
            .overlayPreferenceValue(TileFrames.self) { frames in
                GeometryReader { proxy in
                    if appeared, let item = focused, let anchor = frames[item] {
                        tooltip(for: item, tile: proxy[anchor], in: proxy.size)
                    }
                }
                .animation(.easeInOut(duration: 0.2), value: focused)
            }
        }
        .onAppear {
            // A game inside a folder: show the folder it is in.
            if openFolder == nil, case .game(let game)? = Self.focusForScreenshots ?? lastOpened.map(HomeItem.game) {
                openFolder = GameFolder.containing(game)
            }
            focused = Self.focusForScreenshots ?? lastOpened.map(HomeItem.game) ?? items.first
            // The CI screenshot job launches with GN_HOME_OPEN=<game> to picture that game's lobby.
            if let game = Self.openForScreenshots, lastOpened == nil { open(.game(game)) }
            withAnimation(.easeOut(duration: 0.7)) { appeared = true }
            if musicOn { MenuMusic.shared.start() }
        }
        // Menu goes back out of a folder; at the top it still leaves the app as usual.
        .onExitCommand(perform: exitAction)
        .onPlayPauseCommand {
            musicOn.toggle()
            if musicOn { MenuMusic.shared.start() } else { MenuMusic.shared.stop() }
        }
    }

    /// The pop-up for the focused tile: below it for the top half of the rows, above it for the bottom half, kept on screen.
    @ViewBuilder
    private func tooltip(for item: HomeItem, tile: CGRect, in size: CGSize) -> some View {
        let width = GameTooltip.width
        let left = min(max(tile.midX - width / 2, 0), size.width - width)
        let row = FamilyGame.rows(of: items).firstIndex(where: { $0.contains(item) }) ?? 0
        let below = FamilyGame.tooltipBelow(row: row, count: items.count)
        let gap = tile.height * 0.06 + 14   // the focused tile is drawn a little larger than its frame
        Group {
            switch item {
            case .game(let game): GameTooltip(game: game)
            case .folder(let folder): FolderTooltip(folder: folder)
            }
        }
        .padding(.leading, left)
        .padding(below ? .top : .bottom, below ? tile.maxY + gap : size.height - tile.minY + gap)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: below ? .topLeading : .bottomLeading)
        .transition(.opacity)
        .id(item)
        .allowsHitTesting(false)
    }

    private var title: some View {
        VStack(spacing: 2) {
            Text(openFolder?.title.uppercased() ?? "FAMILY")
                .font(.system(size: 28, weight: .heavy))
                .tracking(20)
                .foregroundStyle(Color(red: 1.0, green: 0.84, blue: 0.35))
            Text("Game Night")
                .font(.system(size: 88, weight: .black, design: .rounded))
                .foregroundStyle(LinearGradient(colors: [.white, Color(red: 1.0, green: 0.86, blue: 0.45)],
                                                startPoint: .top, endPoint: .bottom))
                .shadow(color: highlighted.accent.opacity(0.9), radius: 30)
                .shadow(color: .black.opacity(0.5), radius: 4, y: 6)
        }
    }

    private var footer: some View {
        HStack(spacing: 40) {
            Label(openFolder == nil ? "Select a game to play" : "Select a game", systemImage: "hand.tap")
            if openFolder != nil {
                Label("Menu: back to all games", systemImage: "chevron.backward")
            }
            Label(musicOn ? "Music on" : "Music off", systemImage: musicOn ? "music.note" : "speaker.slash")
                .contentTransition(.opacity)
            Text("Play/Pause: music on or off")
        }
        .font(.system(size: 22, weight: .medium))
        .foregroundStyle(.white.opacity(0.45))
    }

    /// The CI screenshot job launches the app with GN_HOME_FOCUS=<game> to picture each card highlighted.
    private static let openForScreenshots: FamilyGame? =
        ProcessInfo.processInfo.environment["GN_HOME_OPEN"].flatMap(FamilyGame.init(rawValue:))

    private static let focusForScreenshots: HomeItem? =
        ProcessInfo.processInfo.environment["GN_HOME_FOCUS"].flatMap(HomeItem.init(name:))

    private func open(_ item: HomeItem) {
        switch item {
        case .folder(let folder):
            openFolder = folder
            // The new tiles aren't there yet; focus the first one once they are.
            DispatchQueue.main.async { focused = folder.games.first.map(HomeItem.game) }
        case .game(let game):
            MenuMusic.shared.stop()
            lastOpened = game
            selected = game
        }
    }

    private func closeFolder() {
        guard let folder = openFolder else { return }
        openFolder = nil
        DispatchQueue.main.async { focused = .folder(folder) }
    }

    private func close() {
        selected = nil
        appeared = false
    }
}

/// One tile on the menu: a game's logo art, or a folder (a collage of the games in it). The name, description and facts
/// of a game are in the pop-up over the focused tile.
private struct TileCard: View {
    let item: HomeItem
    let width: CGFloat
    @Environment(\.isFocused) private var isFocused

    var body: some View {
        Group {
            switch item {
            case .game(let game): GameCard(game: game, width: width)
            case .folder(let folder): FolderCard(folder: folder, width: width)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 28, style: .continuous)
                .strokeBorder(.white.opacity(isFocused ? 0.9 : 0.12), lineWidth: isFocused ? 5 : 2)
        )
    }
}

private struct GameCard: View {
    let game: FamilyGame
    let width: CGFloat

    var body: some View {
        Image(game.tileImage)
            .resizable()
            .aspectRatio(contentMode: .fill)
            .frame(width: width, height: width * FamilyGame.tileAspect)
            .clipped()
    }
}

/// A folder's tile: the art of the games in it in a grid, with the folder's name underneath.
private struct FolderCard: View {
    let folder: GameFolder
    let width: CGFloat

    private var height: CGFloat { width * FamilyGame.tileAspect }
    private var columns: Int { folder.games.count <= 3 ? max(folder.games.count, 1) : (folder.games.count == 4 ? 2 : 3) }
    private var rows: Int { (folder.games.count + columns - 1) / columns }
    /// The games split into the rows of the grid.
    private var gridRows: [[FamilyGame]] {
        stride(from: 0, to: folder.games.count, by: columns).map { Array(folder.games[$0 ..< min($0 + columns, folder.games.count)]) }
    }

    var body: some View {
        let gap: CGFloat = 8
        let inset: CGFloat = width * 0.045
        let nameHeight: CGFloat = height * 0.2
        let areaWidth = width - inset * 2
        let areaHeight = height - inset - nameHeight - gap
        // The biggest tile that fits the grid, keeping the tiles' shape.
        let byWidth = (areaWidth - CGFloat(columns - 1) * gap) / CGFloat(columns)
        let byHeight = ((areaHeight - CGFloat(rows - 1) * gap) / CGFloat(rows)) / FamilyGame.tileAspect
        let tile = min(byWidth, byHeight)
        ZStack {
            LinearGradient(colors: [folder.accent.opacity(0.75), folder.accent.opacity(0.25), .black.opacity(0.85)],
                           startPoint: .topLeading, endPoint: .bottomTrailing)
            VStack(spacing: gap) {
                ForEach(Array(gridRows.enumerated()), id: \.offset) { _, rowGames in
                    HStack(spacing: gap) {
                        ForEach(rowGames) { game in
                            Image(game.tileImage)
                                .resizable()
                                .aspectRatio(contentMode: .fill)
                                .frame(width: tile, height: tile * FamilyGame.tileAspect)
                                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }
                    }
                }
                HStack(alignment: .firstTextBaseline) {
                    Text(folder.title)
                        .font(.system(size: height * 0.12, weight: .heavy, design: .rounded))
                    Spacer()
                    Text("\(folder.games.count) games")
                        .font(.system(size: height * 0.075, weight: .semibold))
                        .opacity(0.85)
                }
                .foregroundStyle(.white)
                .frame(width: areaWidth, height: nameHeight)
            }
            .padding(.top, inset)
            .frame(width: width, height: height, alignment: .top)
        }
        .frame(width: width, height: height)
    }
}

/// Where each tile is on screen, so the pop-up can sit next to the one that has focus.
private struct TileFrames: PreferenceKey {
    static var defaultValue: [HomeItem: Anchor<CGRect>] = [:]
    static func reduce(value: inout [HomeItem: Anchor<CGRect>], nextValue: () -> [HomeItem: Anchor<CGRect>]) {
        value.merge(nextValue()) { _, new in new }
    }
}

/// The pop-up: the game's name, what it is, how many play, whether it needs a host and who needs a phone.
private struct GameTooltip: View {
    static let width: CGFloat = 640
    let game: FamilyGame

    var body: some View {
        let facts = game.facts
        VStack(alignment: .leading, spacing: 12) {
            Text(game.title)
                .font(.system(size: 38, weight: .bold))
            Text(game.blurb)
                .font(.system(size: 25, weight: .medium))
                .foregroundStyle(.white.opacity(0.9))
                .fixedSize(horizontal: false, vertical: true)
            Divider().overlay(.white.opacity(0.25)).padding(.vertical, 2)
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
        .foregroundStyle(.white)
        .padding(26)
        .frame(width: Self.width, alignment: .leading)
        .background(
            ZStack {
                RoundedRectangle(cornerRadius: 26, style: .continuous).fill(.black.opacity(0.84))
                RoundedRectangle(cornerRadius: 26, style: .continuous).fill(game.accent.opacity(0.4))
            }
        )
        .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(.white.opacity(0.35), lineWidth: 2))
        .shadow(color: .black.opacity(0.6), radius: 30, y: 12)
    }

    /// One line of the pop-up: an SF Symbol in the game's colour and a short sentence.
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

/// The pop-up for a folder: its name, what is in it, and how many play each game.
private struct FolderTooltip: View {
    let folder: GameFolder

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(folder.title)
                .font(.system(size: 38, weight: .bold))
            Text(folder.blurb)
                .font(.system(size: 25, weight: .medium))
                .foregroundStyle(.white.opacity(0.9))
                .fixedSize(horizontal: false, vertical: true)
            Divider().overlay(.white.opacity(0.25)).padding(.vertical, 2)
            ForEach(folder.games) { game in
                HStack(spacing: 14) {
                    Image(systemName: "gamecontroller.fill")
                        .font(.system(size: 22, weight: .bold))
                        .foregroundStyle(folder.accent)
                        .brightness(0.55)
                        .frame(width: 32)
                    Text(game.title).font(.system(size: 26, weight: .semibold))
                    Spacer(minLength: 8)
                    Text(game.facts.players)
                        .font(.system(size: 20, weight: .regular))
                        .foregroundStyle(.white.opacity(0.7))
                        .lineLimit(1)
                }
            }
        }
        .foregroundStyle(.white)
        .padding(26)
        .frame(width: GameTooltip.width, alignment: .leading)
        .background(
            ZStack {
                RoundedRectangle(cornerRadius: 26, style: .continuous).fill(.black.opacity(0.84))
                RoundedRectangle(cornerRadius: 26, style: .continuous).fill(folder.accent.opacity(0.4))
            }
        )
        .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(.white.opacity(0.35), lineWidth: 2))
        .shadow(color: .black.opacity(0.6), radius: 30, y: 12)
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

/// Grows, lifts and brightens the tile that has focus; dims the others.
private struct TileButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        TileBody(label: configuration.label)
    }

    private struct TileBody<Label: View>: View {
        let label: Label
        @Environment(\.isFocused) private var isFocused

        var body: some View {
            label
                .scaleEffect(isFocused ? 1.12 : 0.94)
                .brightness(isFocused ? 0.04 : -0.2)
                .rotation3DEffect(.degrees(isFocused ? 0 : 4), axis: (x: 1, y: 0, z: 0))
                .shadow(color: .black.opacity(isFocused ? 0.6 : 0.25),
                        radius: isFocused ? 40 : 12, y: isFocused ? 26 : 8)
                .animation(.spring(response: 0.3, dampingFraction: 0.75), value: isFocused)
        }
    }
}
