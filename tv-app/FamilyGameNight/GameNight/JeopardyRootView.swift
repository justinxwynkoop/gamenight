import SwiftUI

/// The Jeopardy tile: asks for the server's address the first time, then shows
/// the game on the TV. Everything else (buzzing, judging, picking clues) happens
/// on phones, against the Game Night server (github.com/justinxwynkoop/gamenight).
/// Switches for the CI screenshot job ("Jeopardy screenshots" in .github/workflows/tv-app.yml), which launches the
/// app with these set to picture the Jeopardy screens without a game running. Unset, they do nothing.
enum DemoHooks {
    private static let env = ProcessInfo.processInfo.environment
    /// GN_DEMO_STATE=<path to a recorded state, e.g. Tests/GameNightCoreTests/Fixtures/jp-board.json>
    static let state: Data? = env["GN_DEMO_STATE"].flatMap { try? Data(contentsOf: URL(fileURLWithPath: $0)) }
    /// GN_DEMO_MENU=1 opens the game menu; GN_DEMO_MENU=captain opens it on the captain's page.
    static let menu: String? = env["GN_DEMO_MENU"]
    /// GN_DEMO_SEAT=<n> picks the n-th player's seat in the lobby (0 is the first).
    static let seat: Int? = env["GN_DEMO_SEAT"].flatMap(Int.init)
    /// GN_DEMO_SHELF=archive|house|own opens the question chooser in the lobby on that shelf.
    static let shelf: String? = env["GN_DEMO_SHELF"]
}

struct JeopardyRootView: View {
    /// The tile that opened this ("Jeopardy" or "Family Feud"). The display itself follows whatever the host starts.
    var title: String = "Game Night"
    let onExit: () -> Void

    @State private var client = GameNightClient()
    @State private var address: ServerAddress? = ServerSettings.load()
    @State private var editing = (ServerSettings.load() == nil && !ServerSettings.runsHere)
    @State private var runningHere = ServerSettings.runsHere
    /// The engine's id for the tile that was opened.
    private var gameId: String? {
        switch title { case "Jeopardy": return "jeopardy"; case "Family Feud": return "feud"; case "Spy Night": return "spynight"; case "Pie Chase": return "piechase"; case "Guys vs Gals": return "guysvsgals"; case "Connect Four": return "connectfour"; case "Reversi": return "reversi"; case "Battleship": return "battleship"; case "Guess Who": return "guesswho"; case "Clue": return "clue"; case "Last Card": return "lastcard"; case "Card Golf": return "cardgolf"; case "Over Under": return "overunder"; case "No-Brainer": return "nobrainer"; case "Word Link": return "wordlink"; case "Odd One In": return "oddonein"; default: return nil }
    }

    var body: some View {
        // A ZStack, not a Group: onAppear/onDisappear below must fire once for the
        // whole Jeopardy screen, not each time the form and display swap places.
        ZStack {
            if editing || (address == nil && !runningHere) {
                ServerAddressView(
                    initialText: address?.text ?? "",
                    onConnect: connect,
                    onRunHere: runHere,
                    onBack: back
                )
            } else {
                JeopardyDisplayView(
                    client: client,
                    title: title,
                    onChangeServer: { editing = true },
                    onExit: onExit
                )
            }
        }
        .onAppear {
            // The CI screenshot job shows recorded states (see DemoHooks).
            if let data = DemoHooks.state {
                editing = false
                runningHere = true
                client.showDemo(data)
                return
            }
            if runningHere, !editing { client.startLocal(game: gameId) }
            else if let address, !editing { client.connect(to: address) }
        }
        .onDisappear { client.disconnect() }
        // Remember an address only once it has really connected, so a typo is not kept.
        .onChange(of: client.connection) { _, connection in
            if connection == .connected, let connected = client.address {
                ServerSettings.save(connected)
            }
        }
    }

    private func runHere() {
        runningHere = true
        ServerSettings.runsHere = true
        client.startLocal(game: gameId)
        editing = false
    }

    /// Returns an error message to show, or nil once connected.
    private func connect(_ text: String) -> String? {
        guard let parsed = ServerAddress.parse(text) else {
            return "That doesn't look like an address. Try something like 192.168.1.50:3000 or gamenight.local."
        }
        address = parsed
        runningHere = false
        ServerSettings.runsHere = false
        client.connect(to: parsed)
        editing = false
        return nil
    }

    /// Back from the address page: return to the live display if we are connected
    /// (the page was opened from its menu), otherwise leave to the game picker.
    private func back() {
        if client.connection == .connected {
            editing = false
        } else {
            onExit()
        }
    }
}
