import XCTest
@testable import GameNightCore

final class RewindLengthTests: XCTestCase {
    func testFixedLengths() {
        for n in [12, 24, 36, 60] {
            let game = RewindLength(selected: n)
            XCTAssertEqual((0..<n).filter { game.intro($0) }.map { game.stage($0) }, [0,1,2,3])
            XCTAssertEqual((0..<n).filter { game.stage($0) == 3 }, Array((n-3)..<n))
            XCTAssertEqual((0..<n).filter { game.vote(after: $0) }.count, n / 4)
        }
    }
    func testEndlessFinale() {
        for i in [0, 3, 6, 17, 180, 371] {
            var game = RewindLength(selected: 0)
            let stage = game.stage(i)
            XCTAssertLessThan(stage, 3)
            game.endingAt = i + 4
            XCTAssertEqual(game.stage(i), stage)
            XCTAssertFalse(game.vote(after: i))
            XCTAssertTrue(game.intro(i + 1))
            XCTAssertEqual(game.stage(i + 1), 3)
            XCTAssertEqual(game.total, i + 4)
        }
    }
}
