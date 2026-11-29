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
        XCTAssertEqual(game.held, CGHeld(value: 9, from: "deck"))
        XCTAssertEqual(game.discardTop, -5, "a Hole-in-One card on the discard pile")
        XCTAssertEqual(game.drawCount, 78)
        XCTAssertEqual(game.players.map(\.visible), [24, 21, 25])
        XCTAssertEqual(game.players.map(\.flipped), [4, 3, 3])
        let dad = try XCTUnwrap(game.players.first)
        XCTAssertEqual(dad.grid.count, 8, "two rows of four")
        XCTAssertEqual(game.cols, 4)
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
        XCTAssertEqual(game.players.map(\.scores), [[53], [53], [56]])
        XCTAssertEqual(game.players.map(\.total), [53, 53, 56])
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
        XCTAssertEqual(game.players.map(\.total), [450, 513, 495])
        XCTAssertEqual(game.winners, ["p1"])
        XCTAssertEqual(game.player(id: "p1")?.name, "Dad")
        XCTAssertEqual(game.player(id: "p1")?.wins, 1)
        XCTAssertEqual(game.lineText.text, "Dad wins!")
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("cg-win")), .cardGolf)
    }

    /// Which columns shine: two of the same number cancel; the same number in two or more columns earns a bonus; Hole-in-One cards
    /// (-5) never cancel, but two columns of them earn a bonus.
    func testWhichColumnsShine() {
        func player(_ values: [Int]) -> CGPlayer {
            CGPlayer(id: "p", name: "P", color: "#fff", seat: 0, connected: true, wins: 0,
                     grid: values.map { CGSlot(up: true, value: $0) }, flipped: 8, visible: 0, scores: [], total: 0)
        }
        let two = player([7, 2, 7, 9, 7, 3, 7, 5]).columnStates()
        XCTAssertEqual(two.map(\.match), [true, false, true, false])
        XCTAssertEqual(two.map(\.bonus), [true, false, true, false])
        let single = player([4, 8, 6, 2, 4, 5, 7, 9]).columnStates()
        XCTAssertEqual(single.map(\.match), [true, false, false, false])
        XCTAssertEqual(single.map(\.bonus), [false, false, false, false], "one matched column earns no bonus")
        let holes = player([-5, 3, -5, 6, -5, 8, -5, 2]).columnStates()
        XCTAssertEqual(holes.map(\.match), [false, false, false, false], "Hole-in-One cards do not cancel")
        XCTAssertEqual(holes.map(\.bonus), [true, false, true, false])
        XCTAssertEqual(player([-5, 3, 4, 6, -5, 8, 9, 2]).columnStates().map(\.bonus), [false, false, false, false])
        var hidden = player([7, 2, 7, 9, 7, 3, 7, 5])
        hidden.grid[4] = CGSlot(up: false, value: nil)
        XCTAssertEqual(hidden.columnStates().map(\.match), [false, false, true, false], "a face-down card cannot match")
    }
}
