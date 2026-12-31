import Foundation

/// Keep the two pools independent. A preview, wager or cancelled intro consumes nothing.
struct RewindRotation {
    let key: String
    var defaults: UserDefaults = .standard
    var seen: Set<String> { Set(defaults.stringArray(forKey: key) ?? []) }
    private var recent: [String] { defaults.stringArray(forKey: key + ".recent") ?? [] }

    func available<T>(_ pool: [T], id: KeyPath<T, String>) -> [T] {
        let played = seen
        let unseen = pool.filter { !played.contains($0[keyPath: id]) }
        let cycle = unseen.isEmpty ? pool : unseen
        // A cycle can end partway through a show.
        let tail = Set(recent)
        let fresh = cycle.filter { !tail.contains($0[keyPath: id]) }
        return fresh.isEmpty ? cycle : fresh
    }

    func record(_ id: String, pool: Set<String>) {
        var played = seen.intersection(pool)
        if played == pool { played.removeAll() }
        played.insert(id)
        defaults.set(Array(played), forKey: key)
        defaults.set(Array((recent + [id]).suffix(12)), forKey: key + ".recent")
    }
}
