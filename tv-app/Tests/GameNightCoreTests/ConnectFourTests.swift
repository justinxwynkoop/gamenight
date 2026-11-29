import XCTest
@testable import GameNightCore

/// Connect Four: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs).
final class ConnectFourTests: XCTestCase {
    private func c4(_ name: String) throws -> ConnectFourState {
        try XCTUnwrap(try Fixture.state("c4-\(name)").connectFour, "c4-\(name) is not a Connect Four state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("c4-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "Connect Four")
        let game = try c4("lobby")
        XCTAssertEqual(game.phase, "lobby")
        XCTAssertEqual(game.players.map(\.name), ["Dad", "Maya"])
        XCTAssertEqual(game.players.map(\.disc), ["red", "yellow"])
        XCTAssertEqual(game.minPlayers, 2)
        XCTAssertEqual(game.maxPlayers, 2)
    }

    func testAHoveringDiscAndTheBoardSoFar() throws {
        let state = try Fixture.state("c4-hover")
        XCTAssertEqual(DisplayScreen.screen(for: state), .connectFour)
        let game = try c4("hover")
        XCTAssertEqual(game.phase, "playing")
        XCTAssertEqual(game.cols, 7)
        XCTAssertEqual(game.rows, 6)
        XCTAssertEqual(game.turn, 1, "Yellow is to move after three discs")
        XCTAssertEqual(game.hover, 4)
        XCTAssertEqual(game.last, C4Last(seat: 0, col: 2, row: 5, n: 3))
        XCTAssertEqual(game.disc(row: 5, col: 3), 0)
        XCTAssertEqual(game.disc(row: 4, col: 3), 1)
        XCTAssertNil(game.disc(row: 5, col: 4))
        XCTAssertNil(game.disc(row: 9, col: 9), "a square off the board is empty")
        XCTAssertEqual(game.moves, 3)
    }

    func testTheWinningFourAreMarked() throws {
        let game = try c4("win")
        XCTAssertTrue(game.isOver)
        XCTAssertEqual(game.winner, 0)
        XCTAssertFalse(game.draw)
        XCTAssertEqual(game.player(seat: game.winner)?.name, "Dad")
        XCTAssertEqual(game.player(seat: game.winner)?.wins, 1)
        XCTAssertTrue(game.isWinning(row: 5, col: 0))
        XCTAssertTrue(game.isWinning(row: 2, col: 0))
        XCTAssertFalse(game.isWinning(row: 5, col: 1))
        XCTAssertEqual(game.lineText.text, "Dad wins!")
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("c4-win")), .connectFour)
    }

    func testSoundsFollowTheGame() throws {
        let lobby = try Fixture.state("c4-lobby"), play = try Fixture.state("c4-hover"), win = try Fixture.state("c4-win")
        // The game starts with a disc already dropped and another picked: a tap for the pick, a landing for the drop, and the music.
        let start = SoundPlanner.plan(from: lobby, to: play)
        XCTAssertTrue(start.cues.contains(.roundstart))
        XCTAssertTrue(start.cues.contains(.chip))
        XCTAssertEqual(start.playMusic, true)
        let drop = try XCTUnwrap(start.delayedCues.first { $0.cue == .drop })
        XCTAssertEqual(drop.after, ConnectFourMotion.fallSeconds(row: 5) * ConnectFourMotion.impact, accuracy: 0.001)
        // The win: the fanfare after the last disc has landed, and the music stops.
        let end = SoundPlanner.plan(from: play, to: win)
        XCTAssertEqual(end.playMusic, false)
        XCTAssertTrue(end.delayedCues.contains { $0.cue == .fanfare })
        XCTAssertTrue(ConnectFourMotion.fallSeconds(row: 5) > ConnectFourMotion.fallSeconds(row: 0), "further down takes longer")
        XCTAssertEqual(SoundPlanner.playMusicNames(for: "connectfour"), ["tabletop"])
        XCTAssertEqual(SoundPlanner.playMusicNames(for: "spynight"), ["think"])
        XCTAssertEqual(SoundPlanner.wantsPlayMusic(play), true)
        XCTAssertEqual(SoundPlanner.wantsPlayMusic(lobby), false)
    }
}
