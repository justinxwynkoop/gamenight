import Foundation

/// What the family can change from the main menu's Options: the backdrop and the theme music. (Music on or off, scan lines
/// and calm motion are plain switches kept in `@AppStorage`: menuMusicOn, menuScanlines, menuCalm.) The lists are the
/// website TV menu's too (public/menu-prefs.js); test/menu-prefs.test.js checks the two agree, so keep them in step.
enum MenuBackground: String, CaseIterable, Identifiable {
    case grid
    case cycles
    case carpet
    case stars

    var id: String { rawValue }

    var title: String {
        switch self {
        case .grid: return "Neon Grid"
        case .cycles: return "Light Cycles"
        case .carpet: return "Arcade Carpet"
        case .stars: return "Hyperspace"
        }
    }

    var blurb: String {
        switch self {
        case .grid: return "A striped sun over a grid floor"
        case .cycles: return "A Tron grid with light trails"
        case .carpet: return "Neon shapes on dark carpet"
        case .stars: return "Stars streaking past"
        }
    }
}

/// The main menu's themes. Happy Dance is `shared__lobby` (the theme every lobby plays, or the family's own file of that
/// name); the others are `menu__<id>` files in the app bundle (CC0, see Sounds/CREDITS.txt).
enum MenuTrack: String, CaseIterable, Identifiable {
    case happyDance = "happy-dance"
    case retroSynths = "retro-synths"
    case superComputer = "super-computer"
    case mutantClub = "mutant-club"
    case spaceCastle = "space-castle"
    case pixelParty = "pixel-party"

    var id: String { rawValue }

    var title: String {
        switch self {
        case .happyDance: return "Happy Dance"
        case .retroSynths: return "Retro Synths"
        case .superComputer: return "Dear Mr. Super Computer"
        case .mutantClub: return "Mutant Club"
        case .spaceCastle: return "Space Castle"
        case .pixelParty: return "Pixel Party"
        }
    }

    var blurb: String {
        switch self {
        case .happyDance: return "The classic theme"
        case .retroSynths: return "Synthwave, 120 bpm"
        case .superComputer: return "Synthwave, driving"
        case .mutantClub: return "Synthwave, slow and heavy"
        case .spaceCastle: return "Chiptune arcade"
        case .pixelParty: return "Chiptune, bouncy"
        }
    }

    /// The bundle file's name, without its extension.
    var file: String { self == .happyDance ? "shared__lobby" : "menu__\(rawValue)" }
}

extension CaseIterable where Self: Equatable {
    /// The choice `by` places along the list from this one, wrapping round.
    func stepped(_ by: Int) -> Self {
        let all = Array(Self.allCases)
        guard let i = all.firstIndex(of: self), !all.isEmpty else { return self }
        return all[((i + by) % all.count + all.count) % all.count]
    }
}
