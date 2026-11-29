import XCTest
@testable import GameNightCore

/// Reversi: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs).
final class ReversiTests: XCTestCase {
    private func rv(_ name: String) throws -> ReversiState {
        try XCTUnwrap(try Fixture.state("rv-\(name)").reversi, "rv-\(name) is not a Reversi state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("rv-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "Reversi")
        let game = try rv("lobby")
        XCTAssertEqual(game.phase, "lobby")
        XCTAssertEqual(game.players.map(\.name), ["Dad", "Maya"])
        XCTAssertEqual(game.players.map(\.disc), ["black", "white"])
        XCTAssertEqual(game.minPlayers, 2)
        XCTAssertEqual(game.maxPlayers, 2)
        XCTAssertEqual(game.size, 8)
    }

    func testAPickedSquareWithTheDiscsItWouldFlip() throws {
        let state = try Fixture.state("rv-play")
        XCTAssertEqual(DisplayScreen.screen(for: state), .reversi)
        let game = try rv("play")
        XCTAssertEqual(game.phase, "playing")
        XCTAssertEqual(game.turn, 1, "White is to move after three moves")
        XCTAssertEqual(game.moves, 3)
        XCTAssertEqual(game.counts, [5, 2])
        XCTAssertEqual(game.hover?.row, 1)
        XCTAssertEqual(game.hover?.col, 1)
        XCTAssertTrue(game.willFlip(row: 2, col: 2))
        XCTAssertFalse(game.willFlip(row: 3, col: 3))
        XCTAssertEqual(game.last?.seat, 0)
        XCTAssertEqual(game.last?.n, 3)
        XCTAssertTrue(game.wasFlipped(row: 2, col: 2))
        XCTAssertEqual(game.legal.count, 6)
        XCTAssertTrue(game.isLegal(row: 1, col: 1))
        XCTAssertFalse(game.isLegal(row: 0, col: 0))
        XCTAssertNotNil(game.disc(row: 2, col: 1))
        XCTAssertNil(game.disc(row: 7, col: 7))
        XCTAssertNil(game.disc(row: 9, col: 9), "a square off the board is empty")
    }

    func testTheFinishedGameHasAWinnerAndNothingLeftToPlay() throws {
        let game = try rv("win")
        XCTAssertTrue(game.isOver)
        XCTAssertEqual(game.counts, [19, 45])
        XCTAssertEqual(game.winner, 1)
        XCTAssertFalse(game.draw)
        XCTAssertEqual(game.player(seat: game.winner)?.name, "Maya")
        XCTAssertEqual(game.player(seat: game.winner)?.discs, 45)
        XCTAssertEqual(game.player(seat: game.winner)?.wins, 1)
        XCTAssertTrue(game.legal.isEmpty)
        XCTAssertNil(game.turn)
        XCTAssertEqual(game.lineText.text, "Maya wins!")
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("rv-win")), .reversi)
    }

    func testSoundsFollowTheGame() throws {
        let lobby = try Fixture.state("rv-lobby"), play = try Fixture.state("rv-play"), win = try Fixture.state("rv-win")
        let start = SoundPlanner.plan(from: lobby, to: play)
        XCTAssertTrue(start.cues.contains(.roundstart))
        XCTAssertEqual(start.cues.filter { $0 == .chip }.count, 2, "a tap for the square picked and one for the disc that went down")
        XCTAssertTrue(start.delayedCues.contains { $0.cue == .flip }, "the trapped disc turns over")
        XCTAssertEqual(start.playMusic, true)
        let end = SoundPlanner.plan(from: play, to: win)
        XCTAssertEqual(end.playMusic, false)
        XCTAssertTrue(end.delayedCues.contains { $0.cue == .fanfare })
        XCTAssertEqual(SoundPlanner.playMusicNames(for: "reversi"), ["tabletop"])
        XCTAssertEqual(SoundPlanner.wantsPlayMusic(play), true)
    }
}
