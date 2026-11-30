import XCTest
@testable import GameNightCore

/// Over Under: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs). The answer only
/// arrives with the reveal, and what each player picked only with the result.
final class OverUnderTests: XCTestCase {
    private func ou(_ name: String) throws -> OverUnderState {
        try XCTUnwrap(try Fixture.state("ou-\(name)").overUnder, "ou-\(name) is not an Over Under state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("ou-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "Over Under")
        let game = try ou("lobby")
        XCTAssertEqual(game.players.map(\.name), ["Dad", "Leo", "Maya"])
        XCTAssertEqual(game.settings.length, 6)
        XCTAssertTrue(game.settings.bullseye)
        XCTAssertNil(game.question)
    }

    func testAQuestionShowsWhoLockedInButNotTheAnswer() throws {
        let state = try Fixture.state("ou-vote")
        XCTAssertEqual(DisplayScreen.screen(for: state), .overUnder)
        let game = try ou("vote")
        XCTAssertEqual(game.phase, "vote")
        let q = try XCTUnwrap(game.question)
        XCTAssertEqual(q.n, 1)
        XCTAssertEqual(q.regular, 6)
        XCTAssertFalse(q.bull)
        XCTAssertNotNil(q.line)
        XCTAssertNil(q.a, "no answer before the reveal")
        XCTAssertEqual(game.locked, ["p2"])
        XCTAssertNil(game.result)
        XCTAssertEqual(game.activeTimer?.leftMs, 15000)
        XCTAssertEqual(game.player(id: "p2")?.sure, 1, "Leo used a Sure Thing")
    }

    func testTheRevealScoresEachSide() throws {
        let game = try ou("reveal")
        let q = try XCTUnwrap(game.question)
        let a = try XCTUnwrap(q.a)
        let line = try XCTUnwrap(q.line)
        let result = try XCTUnwrap(game.result)
        XCTAssertEqual(result.right, a > line ? "more" : "less")
        XCTAssertEqual(game.pickers("more").map(\.player.name), ["Leo", "Maya"])
        XCTAssertEqual(game.pickers("less").map(\.player.name), ["Dad"])
        XCTAssertEqual(game.player(id: "p2")?.score, 20, "a right Sure Thing")
        XCTAssertNil(game.activeTimer)
        XCTAssertEqual(game.ranked.first?.name, "Leo")
    }

    func testTheBullseyeAndTheWinner() throws {
        let bull = try ou("bull")
        XCTAssertEqual(bull.question?.bull, true)
        XCTAssertNil(bull.question?.line)
        XCTAssertEqual(bull.result?.rows.filter(\.right).map(\.id), ["p1"])
        XCTAssertEqual(bull.result?.rows.first?.points, 30)
        let over = try ou("over")
        XCTAssertTrue(over.isOver)
        XCTAssertEqual(over.winners, ["p1"])
        XCTAssertEqual(over.place(of: try XCTUnwrap(over.player(id: "p1"))), 1)
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("ou-over")), .overUnder)
    }

    func testNumbersAreSaidTheWayPeopleSayThem() {
        XCTAssertEqual(OverUnderState.say(1083), "1,083")
        XCTAssertEqual(OverUnderState.say(1.5), "1.5")
        XCTAssertEqual(OverUnderState.say(3_000_000_000), "3 billion")
        XCTAssertEqual(OverUnderState.say(1_300_000), "1.3 million")
        XCTAssertEqual(OverUnderState.say(24_000_000), "24 million")
    }

    func testSounds() throws {
        let vote = try Fixture.state("ou-vote")
        let reveal = try Fixture.state("ou-reveal")
        let over = try Fixture.state("ou-over")
        let toReveal = SoundPlanner.plan(from: vote, to: reveal)
        XCTAssertEqual(toReveal.playMusic, false, "the thinking music stops with the answer")
        XCTAssertTrue(toReveal.delayedCues.contains { $0.cue == .ding })
        XCTAssertTrue(toReveal.delayedCues.contains { $0.cue == .correct })
        XCTAssertEqual(SoundPlanner.plan(from: reveal, to: over).cues, [.fanfare])
        XCTAssertEqual(SoundPlanner.wantsPlayMusic(vote), true)
        XCTAssertEqual(SoundPlanner.borrowedSounds["overunder"], "guysvsgals")
    }
}
