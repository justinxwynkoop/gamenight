import XCTest
@testable import GameNightCore

/// No-Brainer: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs). The right answer is
/// not in the view until the reveal.
final class NoBrainerTests: XCTestCase {
    private func nb(_ name: String) throws -> NoBrainerState {
        try XCTUnwrap(try Fixture.state("nb-\(name)").noBrainer, "nb-\(name) is not a No-Brainer state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("nb-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "No-Brainer")
        let game = try nb("lobby")
        XCTAssertEqual(game.phase, "lobby")
        XCTAssertEqual(game.players.map(\.name), ["Ann", "Ben", "Cy"])
        XCTAssertEqual(game.startBrains, 20)
        XCTAssertEqual(game.players.map(\.brains), [20, 20, 20])
        XCTAssertEqual(game.settings.count, 8)
        XCTAssertEqual(game.levels.map(\.cost), [3, 2, 1], "the easier the question, the more a miss costs")
        XCTAssertEqual(game.setTitle, "Everyday Basics")
    }

    func testTheIntroSaysWhatKindOfQuestionIsComingButNotTheQuestion() throws {
        let state = try Fixture.state("nb-intro")
        XCTAssertEqual(DisplayScreen.screen(for: state), .noBrainer)
        let game = try nb("intro")
        XCTAssertEqual(game.phase, "intro")
        XCTAssertEqual(game.number, 1)
        XCTAssertEqual(game.total, 8)
        let q = try XCTUnwrap(game.question)
        XCTAssertEqual(q.levelName, "Brain-Bender")
        XCTAssertEqual(q.cost, 1)
        XCTAssertNil(q.text)
        XCTAssertNil(q.choices)
        XCTAssertNil(game.timer)
    }

    func testAQuestionWithOnePlayerLockedIn() throws {
        let game = try nb("question")
        XCTAssertEqual(game.phase, "question")
        let q = try XCTUnwrap(game.question)
        XCTAssertEqual(q.choices?.count, 4)
        XCTAssertNotNil(q.text)
        XCTAssertNil(q.correct, "the right answer stays secret until the reveal")
        XCTAssertEqual(game.players.map(\.answered), [true, false, false])
        let timer = try XCTUnwrap(game.timer)
        XCTAssertEqual(timer.totalMs, 20000)
        XCTAssertGreaterThan(timer.leftMs, 0)
        XCTAssertNil(game.reveal)
    }

    func testTheRevealShowsWhoMissedAndWhatItCost() throws {
        let game = try nb("reveal")
        XCTAssertEqual(game.phase, "reveal")
        let q = try XCTUnwrap(game.question)
        let correct = try XCTUnwrap(q.correct)
        XCTAssertEqual(game.reveal?.missed, 1)
        let ben = try XCTUnwrap(game.players.first { $0.name == "Ben" })
        XCTAssertEqual(game.pick(for: ben.id)?.missed, true)
        XCTAssertEqual(game.pick(for: ben.id)?.lost, q.cost)
        XCTAssertEqual(ben.brains, 20 - q.cost)
        XCTAssertEqual(game.pickers(of: correct).map(\.name), ["Ann", "Cy"])
        XCTAssertEqual(game.standings.map(\.name), ["Ann", "Cy", "Ben"], "Ann was quicker than Cy")
        XCTAssertEqual(game.lineText.next, "Ben should have known that!")
        XCTAssertEqual(game.fill(ben), Double(20 - q.cost) / 20, accuracy: 0.0001)
    }

    func testTheFinalStandings() throws {
        let state = try Fixture.state("nb-over")
        XCTAssertEqual(DisplayScreen.screen(for: state), .noBrainer)
        let game = try nb("over")
        XCTAssertTrue(game.isOver)
        XCTAssertNil(game.question)
        XCTAssertEqual(game.winnerNames, ["Ann"])
        XCTAssertEqual(game.standings.map(\.name), ["Ann", "Cy", "Ben"])
        XCTAssertEqual(game.player(id: game.winners[0])?.wins, 1)
        XCTAssertEqual(game.lineText.text, "Ann wins!")
        XCTAssertTrue(state.gameHasStarted)
    }

    func testSounds() throws {
        func cues(_ from: String, _ to: String) throws -> [SoundCue] {
            SoundPlanner.plan(from: try Fixture.state(from), to: try Fixture.state(to)).cues
        }
        XCTAssertEqual(try cues("nb-lobby", "nb-intro"), [.roundstart])
        XCTAssertEqual(try cues("nb-intro", "nb-question"), [.open])
        XCTAssertEqual(try cues("nb-question", "nb-reveal"), [.wrong], "someone missed")
        XCTAssertEqual(try cues("nb-reveal", "nb-over"), [.fanfare, .applause])
        XCTAssertEqual(SoundPlanner.borrowedSounds["nobrainer"], "jeopardy")
    }
}
