import XCTest
@testable import GameNightCore

/// The show layer: the moments the rules put in the view as `game.show` (games/show.js), and which of them the TV plays.
final class ShowMomentsTests: XCTestCase {
    private func view(_ json: String) throws -> ShowView {
        try JSONDecoder().decode(ShowView.self, from: Data(json.utf8))
    }

    func testAMomentDecodesWithItsSounds() throws {
        let v = try view(##"{"seq":3,"moments":[{"id":3,"text":"New leader!","sub":"**Mia** takes the lead","tone":"gold","color":"#ff4fa3","at":400,"hold":2000,"big":true,"sounds":["leader",{"n":"cheer","at":500}]}]}"##)
        XCTAssertEqual(v.seq, 3)
        let m = try XCTUnwrap(v.moments.first)
        XCTAssertEqual(m.text, "New leader!")
        XCTAssertEqual(m.sounds, [ShowSound(name: "leader"), ShowSound(name: "cheer", at: 500)])
        XCTAssertEqual(m.holdSeconds, 2, accuracy: 0.001)
        XCTAssertEqual(m.big, true)
        XCTAssertEqual(m.subParts.map { $0.text }, ["Mia", " takes the lead"])
        XCTAssertEqual(m.subParts.map { $0.bold }, [true, false])
    }

    func testHoldIsKeptWithinReasonAndBadPartsAreIgnored() throws {
        XCTAssertEqual(ShowMoment(id: 1, hold: 50).holdSeconds, 0.9, accuracy: 0.001)
        XCTAssertEqual(ShowMoment(id: 1, hold: 99_000).holdSeconds, 4, accuracy: 0.001)
        XCTAssertEqual(ShowMoment(id: 1).holdSeconds, 1.7, accuracy: 0.001)
        XCTAssertEqual(ShowMoment(id: 1, sub: "a **b").subParts.map { $0.text }, ["a ", "**b"])
        let v = try view(#"{"seq":1,"moments":"nonsense"}"#)
        XCTAssertTrue(v.moments.isEmpty)
    }

    func testTheTrackerPlaysOnlyWhatIsNewAndNeverWhatItMissed() {
        var t = ShowTracker()
        let m = (1...4).map { ShowMoment(id: $0, text: "m\($0)") }
        // The first view (a TV that opens mid-game) notes where things are.
        XCTAssertTrue(t.newMoments(game: "overunder", show: ShowView(seq: 2, moments: Array(m[0...1])), inLobby: false, firstView: true).isEmpty)
        XCTAssertEqual(t.newMoments(game: "overunder", show: ShowView(seq: 4, moments: m), inLobby: false, firstView: false).map(\.id), [3, 4])
        XCTAssertTrue(t.newMoments(game: "overunder", show: ShowView(seq: 4, moments: m), inLobby: false, firstView: false).isEmpty, "once each")
        // A restarted room counts from 0 again.
        XCTAssertEqual(t.newMoments(game: "overunder", show: ShowView(seq: 1, moments: [m[0]]), inLobby: false, firstView: false).map(\.id), [1])
        // Another game starts afresh, and the lobby only notes.
        XCTAssertTrue(t.newMoments(game: "reversi", show: ShowView(seq: 2, moments: Array(m[0...1])), inLobby: true, firstView: false).isEmpty)
        XCTAssertEqual(t.newMoments(game: "reversi", show: ShowView(seq: 3, moments: Array(m[0...2])), inLobby: false, firstView: false).map(\.id), [3])
    }

    func testShowSoundsAreKnownToTheBundle() {
        XCTAssertEqual(BundledSounds.parse(stem: "show__drumroll")?.game, "show")
        XCTAssertTrue(BundledSounds.known(game: "show", name: "vo-winner"))
        XCTAssertFalse(BundledSounds.known(game: "show", name: "think"))
        XCTAssertEqual(BundledSounds.parse(stem: "cardgolf__lobby")?.game, "cardgolf")
    }
}
