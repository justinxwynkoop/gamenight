import XCTest
@testable import GameNightCore

/// Battleship: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs).
final class BattleshipTests: XCTestCase {
    private func bs(_ name: String) throws -> BattleshipState {
        try XCTUnwrap(try Fixture.state("bs-\(name)").battleship, "bs-\(name) is not a Battleship state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("bs-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "Battleship")
        let game = try bs("lobby")
        XCTAssertEqual(game.phase, "lobby")
        XCTAssertEqual(game.players.map(\.name), ["Dad", "Maya"])
        XCTAssertEqual(game.minPlayers, 2)
        XCTAssertEqual(game.maxPlayers, 2)
        XCTAssertEqual(game.size, 10)
        XCTAssertEqual(game.ships.map(\.name), ["Carrier", "Battleship", "Cruiser", "Submarine", "Destroyer"])
        XCTAssertNil(game.waters)
    }

    func testHidingTheFleetsShowsWhoIsReadyAndNothingElse() throws {
        let state = try Fixture.state("bs-placing")
        XCTAssertEqual(DisplayScreen.screen(for: state), .battleship)
        let game = try bs("placing")
        XCTAssertEqual(game.phase, "placing")
        XCTAssertEqual(game.players.map(\.ready), [true, false])
        XCTAssertNil(game.waters, "the TV never sees a fleet")
    }

    func testAGameUnderWayShowsShotsAndOnlyTheShipsSunk() throws {
        let state = try Fixture.state("bs-play")
        XCTAssertEqual(DisplayScreen.screen(for: state), .battleship)
        let game = try bs("play")
        XCTAssertEqual(game.phase, "playing")
        XCTAssertEqual(game.turn, 1, "Maya fires after Dad")
        XCTAssertEqual(game.moves, 5)
        XCTAssertEqual(game.hover?.r, 3)
        XCTAssertEqual(game.hover?.c, 3)
        XCTAssertEqual(game.last?.seat, 0)
        XCTAssertEqual(game.last?.result, "sunk")
        XCTAssertEqual(game.last?.ship, "Destroyer")
        // Dad's shots land on Maya's sea (seat 1): a miss, then the Destroyer.
        XCTAssertEqual(game.shot(seat: 1, row: 9, col: 9), "miss")
        XCTAssertEqual(game.shot(seat: 1, row: 8, col: 0), "hit")
        XCTAssertNil(game.shot(seat: 1, row: 0, col: 0))
        XCTAssertNil(game.shot(seat: 1, row: 20, col: 0), "a square off the grid is empty")
        XCTAssertEqual(game.sea(seat: 1)?.sunk.map(\.name), ["Destroyer"])
        XCTAssertEqual(game.sea(seat: 1)?.reveal.count, 0, "surviving ships stay hidden")
        XCTAssertEqual(game.sea(seat: 1)?.afloat.count, 4)
        XCTAssertEqual(game.sea(seat: 0)?.sunk.count, 0)
        if let ship = game.sea(seat: 1)?.sunk.first {
            XCTAssertEqual(BattleshipState.cells(of: ship).map { "\($0.0),\($0.1)" }, ["8,0", "8,1"])
        }
    }

    func testTheFinishedGameHasAWinnerAndShowsTheSurvivors() throws {
        let game = try bs("win")
        XCTAssertTrue(game.isOver)
        XCTAssertEqual(game.winner, 0)
        XCTAssertEqual(game.player(seat: game.winner)?.name, "Dad")
        XCTAssertEqual(game.player(seat: game.winner)?.wins, 1)
        XCTAssertNil(game.turn)
        XCTAssertEqual(game.lineText.text, "Dad wins!")
        XCTAssertEqual(game.sea(seat: 1)?.sunk.count, 5)
        XCTAssertFalse(game.sea(seat: 0)?.reveal.isEmpty ?? true, "Maya's surviving ships show at the end")
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("bs-win")), .battleship)
    }

    func testSoundsFollowTheGame() throws {
        let placing = try Fixture.state("bs-placing"), play = try Fixture.state("bs-play"), win = try Fixture.state("bs-win")
        let start = SoundPlanner.plan(from: placing, to: play)
        XCTAssertTrue(start.cues.contains(.roundstart))
        XCTAssertTrue(start.cues.contains(.chip), "the crosshair is placed")
        XCTAssertTrue(start.delayedCues.contains { $0.cue == .bomb }, "the Destroyer was hit: a bomb")
        XCTAssertEqual(start.playMusic, true)
        let end = SoundPlanner.plan(from: play, to: win)
        XCTAssertEqual(end.playMusic, false)
        XCTAssertTrue(end.delayedCues.contains { $0.cue == .fanfare })
        XCTAssertEqual(SoundPlanner.playMusicNames(for: "battleship"), ["tabletop"])
        XCTAssertEqual(SoundPlanner.wantsPlayMusic(play), true)
    }
}
