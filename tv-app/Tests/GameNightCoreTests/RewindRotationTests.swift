import XCTest
@testable import GameNightCore

final class RewindRotationTests: XCTestCase {
    func testRelaunchBeforeAndAfterEveryPrompt() throws {
        let suite = UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        for count in [45, 180] {
            let pool = (0..<count).map { String($0) }
            var history = [String]()
            for _ in 0..<2 {
                var cycle = Set<String>()
                for _ in pool {
                    let store = RewindRotation(key: String(count), defaults: defaults)
                    let next = try XCTUnwrap(store.available(pool, id: \.self).first)
                    XCTAssertTrue(store.available(pool, id: \.self).contains(next))
                    XCTAssertFalse(history.suffix(12).contains(next))
                    XCTAssertTrue(cycle.insert(next).inserted)
                    store.record(next, pool: Set(pool))
                    history.append(next)
                }
                XCTAssertEqual(cycle, Set(pool))
            }
        }
    }
}
