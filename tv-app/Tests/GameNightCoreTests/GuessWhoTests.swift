import XCTest
@testable import GameNightCore

/// Guess Who: what the Apple TV reads from the engine (fixtures from scripts/record-tv-fixtures.mjs).
final class GuessWhoTests: XCTestCase {
    private func gw(_ name: String) throws -> GuessWhoState {
        try XCTUnwrap(try Fixture.state("gw-\(name)").guessWho, "gw-\(name) is not a Guess Who state")
    }

    func testLobbyUsesTheSharedLobbyScreen() throws {
        let state = try Fixture.state("gw-lobby")
        XCTAssertEqual(DisplayScreen.screen(for: state), .lobby)
        XCTAssertEqual(state.lobbyTitle, "Guess Who")
        let game = try gw("lobby")
        XCTAssertEqual(game.phase, "lobby")
        XCTAssertEqual(game.players.map(\.name), ["Dad", "Maya"])
        XCTAssertEqual(game.minPlayers, 2)
        XCTAssertEqual(game.maxPlayers, 2)
        XCTAssertEqual(game.board.count, 24)
        XCTAssertNil(game.secrets)
    }

    func testTheBoardHasBundledPortraitIdentifiersAndLegacyTraits() throws {
        let game = try gw("lobby")
        XCTAssertEqual(Set(game.board.map(\.name)).count, 24)
        XCTAssertEqual(game.board.compactMap(\.photo), game.board.map { "gw-photo-\($0.id)" })
        let abe = try XCTUnwrap(game.board.first { $0.name == "Abe" })
        XCTAssertTrue(abe.glasses)
        XCTAssertTrue(abe.beard)
        XCTAssertEqual(abe.style, "short")
        XCTAssertEqual(abe.hat, "none")
        let cal = try XCTUnwrap(game.board.first { $0.name == "Cal" })
        XCTAssertEqual(cal.hat, "cap")
        XCTAssertNotNil(cal.hatColor)
    }

    func testPhotoAssetCanDifferFromItsSlotAndRejectsInvalidIDs() throws {
        var card = try XCTUnwrap(try gw("lobby").board.first)
        card.photo = "gw-photo-26"
        XCTAssertEqual(card.portraitAsset, "gw-photo-26")
        for bad in ["../extra", "gw-photo--1", "gw-photo-01", "gw-photo-2.jpg", "gw-photo-10000"] {
            card.photo = bad
            XCTAssertNil(card.portraitAsset)
        }
        card.photo = nil
        XCTAssertNil(card.portraitAsset)
    }

    func testAGameUnderWayShowsTurnsAndFacesLeftButNoSecrets() throws {
        let state = try Fixture.state("gw-play")
        XCTAssertEqual(DisplayScreen.screen(for: state), .guessWho)
        let game = try gw("play")
        XCTAssertEqual(game.phase, "playing")
        XCTAssertEqual(game.turn, 1, "Maya asks after Dad ends his turn")
        XCTAssertEqual(game.players.map(\.left), [21, 23])
        XCTAssertNil(game.secrets, "the TV never sees a secret face during the game")
        XCTAssertNil(game.owner(of: 0))
        XCTAssertNil(game.winner)
    }

    func testTheFinishedGameShowsBothSecretFacesAndTheWrongGuess() throws {
        let game = try gw("win")
        XCTAssertTrue(game.isOver)
        XCTAssertEqual(game.winner, 0)
        XCTAssertEqual(game.player(seat: game.winner)?.name, "Dad")
        XCTAssertEqual(game.player(seat: game.winner)?.wins, 1)
        XCTAssertNil(game.turn)
        XCTAssertEqual(game.last?.correct, false)
        XCTAssertEqual(game.last?.seat, 1)
        let secrets = try XCTUnwrap(game.secrets)
        XCTAssertEqual(secrets.count, 2)
        XCTAssertNotEqual(secrets[0], secrets[1])
        XCTAssertEqual(game.owner(of: secrets[0]), 0)
        XCTAssertEqual(game.owner(of: secrets[1]), 1)
        XCTAssertEqual(game.lineText.text, "Dad wins!")
        XCTAssertTrue(game.lineText.next.hasSuffix("wrong"))
        XCTAssertEqual(DisplayScreen.screen(for: try Fixture.state("gw-win")), .guessWho)
    }

    func testSoundsFollowTheGame() throws {
        let lobby = try Fixture.state("gw-lobby"), play = try Fixture.state("gw-play"), win = try Fixture.state("gw-win")
        let start = SoundPlanner.plan(from: lobby, to: play)
        XCTAssertTrue(start.cues.contains(.roundstart))
        XCTAssertEqual(start.playMusic, true)
        let end = SoundPlanner.plan(from: play, to: win)
        XCTAssertEqual(end.playMusic, false)
        XCTAssertTrue(end.cues.contains(.strike), "a wrong guess buzzes")
        XCTAssertTrue(end.delayedCues.contains { $0.cue == .fanfare })
        XCTAssertEqual(SoundPlanner.playMusicNames(for: "guesswho"), ["tabletop"])
        XCTAssertEqual(SoundPlanner.wantsPlayMusic(play), true)
    }
}
