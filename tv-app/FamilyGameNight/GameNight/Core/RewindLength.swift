/// Zero means open-ended until the host schedules the last three questions.
struct RewindLength {
    static let options = [12, 24, 36, 60, 0]
    let selected: Int
    var endingAt: Int?
    var total: Int { endingAt ?? selected }
    var endless: Bool { total == 0 }
    private var span: Int { selected == 0 ? 6 : (selected - 3) / 3 }

    func stage(_ index: Int) -> Int {
        if !endless && index >= total - 3 { return 3 }
        return min(2, index / span)
    }

    func intro(_ index: Int) -> Bool {
        index == 0 || stage(index) != stage(index - 1)
    }

    func vote(after index: Int) -> Bool {
        if selected == 0 { return endless && (index + 1) % 4 == 0 }
        return stage(index) < 3 && (intro(index + 1) || (index % span + 1) % 4 == 0)
    }
}
