import XCTest
@testable import GameNightCore

/// Clue: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs).
final class ClueTests: XCTestCase {
    private func cl(_ name: String) throws -> ClueGameState {
        try XCTUnwrap(try Fixture.state("cl-\(name)").clueGame, "cl-\(name) is not a Clue state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("cl-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "Clue")
        let game = try cl("lobby")
        XCTAssertEqual(game.phase, "lobby")
        XCTAssertEqual(game.players.map(\.name), ["Dad", "Leo", "Maya"])
        XCTAssertEqual(game.minPlayers, 3)
        XCTAssertEqual(game.maxPlayers, 6)
        XCTAssertNil(game.solution)
    }

    func testThereAre21CardsOfThreeKinds() throws {
        let game = try cl("lobby")
        XCTAssertEqual(game.cards.count, 21)
        XCTAssertEqual(Set(game.cards.map(\.name)).count, 21)
        XCTAssertEqual(game.cards.filter { $0.kind == "suspect" }.count, 6)
        XCTAssertEqual(game.cards.filter { $0.kind == "weapon" }.count, 6)
        XCTAssertEqual(game.cards.filter { $0.kind == "room" }.count, 9)
        XCTAssertEqual(game.card(0)?.name, "Captain Teal")
        XCTAssertNil(game.card(99))
    }

    func testAGameUnderWayShowsTheRecordButNoCardsAndNoAnswer() throws {
        let state = try Fixture.state("cl-play")
        XCTAssertEqual(DisplayScreen.screen(for: state), .clueGame)
        let game = try cl("play")
        XCTAssertEqual(game.phase, "playing")
        XCTAssertEqual(game.turn, 1)
        XCTAssertEqual(game.stage, "done")
        XCTAssertEqual(game.players.map(\.cards), [6, 6, 6])
        XCTAssertNil(game.solution, "the TV never sees the answer during the game")
        XCTAssertEqual(game.log.count, 2)
        XCTAssertEqual(game.log[0].shownBy, 1, "Leo showed Dad a card")
        XCTAssertEqual(game.log[1].passed, [2, 0])
        XCTAssertNil(game.log[1].shownBy, "nobody could show Leo a card")
        let suggestion = try XCTUnwrap(game.suggestion)
        XCTAssertEqual(suggestion.seat, 1)
        XCTAssertNil(suggestion.waiting)
        XCTAssertEqual(game.outcome(passed: suggestion.passed, shownBy: suggestion.shownBy, waiting: nil), "Maya, Dad could not show. Nobody could show a card")
        XCTAssertEqual(game.outcome(passed: [], shownBy: 1, waiting: nil), "Leo showed a card")
        XCTAssertEqual(game.outcome(passed: [], shownBy: nil, waiting: 2), "waiting for Maya")
    }

    func testAWrongAccusationPutsAPlayerOut() throws {
        let game = try cl("out")
        XCTAssertEqual(game.players.map(\.out), [false, false, true])
        XCTAssertEqual(game.turn, 0, "the turn moves on")
        XCTAssertEqual(game.log.last?.kind, "accuse")
        XCTAssertEqual(game.log.last?.correct, false)
        XCTAssertNil(game.suggestion)
    }

    func testTheFinishedGameOpensTheCase() throws {
        let game = try cl("win")
        XCTAssertTrue(game.isOver)
        XCTAssertEqual(game.winner, 0)
        XCTAssertEqual(game.player(seat: game.winner)?.name, "Dad")
        XCTAssertEqual(game.player(seat: game.winner)?.wins, 1)
        XCTAssertNil(game.turn)
        let solution = try XCTUnwrap(game.solution)
        XCTAssertEqual(solution.count, 3)
        XCTAssertEqual(solution.compactMap { game.card($0)?.kind }, ["suspect", "weapon", "room"])
        XCTAssertEqual(game.last?.correct, true)
        XCTAssertEqual(game.last?.byDefault, false)
        XCTAssertEqual(game.last?.cards, solution)
        XCTAssertEqual(game.lineText.text, "Dad wins!")
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("cl-win")), .clueGame)
    }

    func testSoundsFollowTheGame() throws {
        let lobby = try Fixture.state("cl-lobby"), play = try Fixture.state("cl-play"), out = try Fixture.state("cl-out"), win = try Fixture.state("cl-win")
        let start = SoundPlanner.plan(from: lobby, to: play)
        XCTAssertTrue(start.cues.contains(.roundstart))
        XCTAssertEqual(start.playMusic, true)
        let wrong = SoundPlanner.plan(from: play, to: out)
        XCTAssertTrue(wrong.cues.contains(.strike), "a wrong accusation buzzes")
        let end = SoundPlanner.plan(from: out, to: win)
        XCTAssertEqual(end.playMusic, false)
        XCTAssertTrue(end.delayedCues.contains { $0.cue == .fanfare })
        XCTAssertEqual(SoundPlanner.playMusicNames(for: "clue"), ["tabletop"])
        XCTAssertEqual(SoundPlanner.wantsPlayMusic(play), true)
        XCTAssertEqual(SoundPlanner.wantsPlayMusic(win), false)
    }
}
