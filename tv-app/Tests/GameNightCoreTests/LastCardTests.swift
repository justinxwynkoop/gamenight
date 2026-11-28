import XCTest
@testable import GameNightCore

/// Last Card: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs). The TV only ever
/// sees card counts and the top card: hands stay on the phones.
final class LastCardTests: XCTestCase {
    private func lc(_ name: String) throws -> LastCardState {
        try XCTUnwrap(try Fixture.state("lc-\(name)").lastCard, "lc-\(name) is not a Last Card state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("lc-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "Last Card")
        let game = try lc("lobby")
        XCTAssertEqual(game.phase, "lobby")
        XCTAssertEqual(game.players.map(\.name), ["Dad", "Leo", "Maya"])
        XCTAssertEqual(game.minPlayers, 2)
        XCTAssertEqual(game.maxPlayers, 10)
        XCTAssertNil(game.top)
    }

    func testAGameUnderWayShowsCountsAndTheTopCardOnly() throws {
        let state = try Fixture.state("lc-play")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lastCard)
        let game = try lc("play")
        XCTAssertEqual(game.phase, "playing")
        XCTAssertEqual(game.turn, 1, "Leo is to move after four turns")
        XCTAssertEqual(game.players.map(\.cards), [5, 6, 6])
        XCTAssertEqual(game.top?.color, "yellow")
        XCTAssertEqual(game.top?.kind, "6")
        XCTAssertEqual(game.color, "yellow")
        XCTAssertEqual(game.dir, 1)
        XCTAssertEqual(game.drawCount, 86)
        XCTAssertNil(game.catchable)
        XCTAssertEqual(game.last?.text, "Dad played Yellow 6")
        XCTAssertEqual(game.lineText.text, "Leo\u{2019}s turn")
    }

    func testTheFinishedGameHasAWinnerWithNoCardsLeft() throws {
        let game = try lc("win")
        XCTAssertTrue(game.isOver)
        XCTAssertEqual(game.winner, "p3")
        XCTAssertEqual(game.player(id: game.winner)?.name, "Maya")
        XCTAssertEqual(game.player(id: game.winner)?.cards, 0)
        XCTAssertEqual(game.player(id: game.winner)?.wins, 1)
        XCTAssertNil(game.turn)
        XCTAssertEqual(game.lineText.text, "Maya wins!")
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("lc-win")), .lastCard)
    }
}
