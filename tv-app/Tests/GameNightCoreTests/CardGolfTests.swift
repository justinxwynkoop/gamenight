import XCTest
@testable import GameNightCore

/// Card Golf: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs). Nothing in this
/// game is secret, but a face-down card has no value in the view: nobody knows it.
final class CardGolfTests: XCTestCase {
    private func cg(_ name: String) throws -> CardGolfState {
        try XCTUnwrap(try Fixture.state("cg-\(name)").cardGolf, "cg-\(name) is not a Card Golf state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("cg-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "Card Golf")
        let game = try cg("lobby")
        XCTAssertEqual(game.phase, "lobby")
        XCTAssertEqual(game.players.map(\.name), ["Dad", "Leo", "Maya"])
        XCTAssertEqual(game.minPlayers, 2)
        XCTAssertEqual(game.maxPlayers, 6)
        XCTAssertEqual(game.holes, 9)
    }

    func testAHoleInProgressWithACardInHand() throws {
        let state = try Fixture.state("cg-play")
        XCTAssertEqual(DisplayScreen.screen(for: state), .cardGolf)
        let game = try cg("play")
        XCTAssertEqual(game.phase, "playing")
        XCTAssertEqual(game.hole, 1)
        XCTAssertTrue(game.opened)
        XCTAssertEqual(game.turn, 1, "Leo is to move")
        XCTAssertEqual(game.held, CGHeld(value: 4, from: "deck"))
        XCTAssertEqual(game.discardTop, -5, "a Hole-in-One card on the discard pile")
        XCTAssertEqual(game.drawCount, 84)
        XCTAssertEqual(game.players.map(\.visible), [31, 28, 20])
        XCTAssertEqual(game.players.map(\.flipped), [4, 3, 3])
        let dad = try XCTUnwrap(game.players.first)
        XCTAssertEqual(dad.grid.count, 6)
        XCTAssertEqual(dad.grid.filter(\.up).count, 4)
        XCTAssertTrue(dad.grid.filter { !$0.up }.allSatisfy { $0.value == nil }, "face-down cards have no value")
        XCTAssertTrue(dad.grid.filter(\.up).allSatisfy { $0.value != nil })
        XCTAssertFalse(game.showsScoreCard)
    }

    func testTheScoreCardAfterTheFirstHole() throws {
        let state = try Fixture.state("cg-holeover")
        XCTAssertEqual(DisplayScreen.screen(for: state), .cardGolf)
        let game = try cg("holeover")
        XCTAssertEqual(game.phase, "holeover")
        XCTAssertTrue(game.showsScoreCard)
        XCTAssertFalse(game.isOver)
        XCTAssertEqual(game.players.map(\.scores), [[45], [45], [43]])
        XCTAssertEqual(game.players.map(\.total), [45, 45, 43])
        XCTAssertTrue(game.players.allSatisfy { $0.grid.allSatisfy { $0.up && $0.value != nil } }, "everything is turned over at the end of a hole")
        XCTAssertNil(game.turn)
        XCTAssertNil(game.held)
    }

    func testTheFinalScoreCardAndTheWinner() throws {
        let game = try cg("win")
        XCTAssertTrue(game.isOver)
        XCTAssertTrue(game.showsScoreCard)
        XCTAssertEqual(game.hole, 9)
        XCTAssertEqual(game.players.map { $0.scores.count }, [9, 9, 9])
        XCTAssertEqual(game.players.map(\.total), [360, 423, 390])
        XCTAssertEqual(game.winners, ["p1"])
        XCTAssertEqual(game.player(id: "p1")?.name, "Dad")
        XCTAssertEqual(game.player(id: "p1")?.wins, 1)
        XCTAssertEqual(game.lineText.text, "Dad wins!")
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("cg-win")), .cardGolf)
    }
}
