import Foundation

/// Which screen the TV shows for a server state.
enum DisplayScreen: Equatable {
    case lobby
    case board
    case clue
    case dailyDouble
    case roundEnd
    case finalRound
    case winner
    case feudRound
    case feudFastMoney
    case feudWinner
    case spyNight
    case pieChase
    case guysVsGals
    case connectFour
    case reversi
    case battleship
    case guessWho
    case clueGame
    case lastCard
    case cardGolf
    case overUnder
    case noBrainer
    case wordParty
    case unsupported(id: String)

    static func screen(for state: ServerState) -> DisplayScreen {
        switch state.game {
        case .noGame:
            return .lobby
        case .unsupported(let id):
            return .unsupported(id: id)
        case .feud(let game):
            return feudScreen(for: game, inProgress: state.room.inProgress)   // Feud/Core/FeudDisplay.swift
        case .spyNight(let game):
            return spyNightScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/SpyNightState.swift
        case .pieChase(let game):
            return pieChaseScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/PieChaseState.swift
        case .guysVsGals(let game):
            return guysVsGalsScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/GuysVsGalsState.swift
        case .connectFour(let game):
            return connectFourScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/ConnectFourState.swift
        case .reversi(let game):
            return reversiScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/ReversiState.swift
        case .battleship(let game):
            return battleshipScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/BattleshipState.swift
        case .guessWho(let game):
            return guessWhoScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/GuessWhoState.swift
        case .clueGame(let game):
            return clueGameScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/ClueState.swift
        case .lastCard(let game):
            return lastCardScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/LastCardState.swift
        case .cardGolf(let game):
            return cardGolfScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/CardGolfState.swift
        case .overUnder(let game):
            return overUnderScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/OverUnderState.swift
        case .noBrainer(let game):
            return noBrainerScreen(for: game, inProgress: state.room.inProgress)   // GameNight/Core/NoBrainerState.swift
        case .wordParty(let game):
            return state.room.inProgress && game.phase != "lobby" ? .wordParty : .lobby
        case .jeopardy(let game):
            switch game.phase {
            case .lobby: return .lobby
            case .gameover: return .winner
            case .roundEnd: return .roundEnd
            case .finalWager, .finalAnswer, .finalReveal: return game.finalRound != nil ? .finalRound : .board
            case .ddWager: return game.clue != nil ? .dailyDouble : .board
            case .reading, .open, .answering, .ruling, .reveal, .ddAnswer: return game.clue != nil ? .clue : .board
            case .board, .roundIntro, .unknown: return .board
            }
        }
    }
}

/// Ordering and placing of players or teams by score.
enum Standings {
    /// Highest score first; ties by name, as the web TV does.
    static func ranked(_ units: [ScoreUnit]) -> [ScoreUnit] {
        units.sorted { a, b in
            if a.score != b.score { return a.score > b.score }
            return a.name.localizedCompare(b.name) == .orderedAscending
        }
    }

    /// Everyone sharing the top score (more than one means a tie).
    static func winners(_ units: [ScoreUnit]) -> [ScoreUnit] {
        let order = ranked(units)
        guard let top = order.first?.score else { return [] }
        return order.filter { $0.score == top }
    }

    struct Placed: Equatable {
        var place: Int
        var unit: ScoreUnit
    }

    /// Ranked with competition placing: equal scores share a place and the next
    /// place is skipped (1, 2, 2, 4).
    static func placed(_ units: [ScoreUnit]) -> [Placed] {
        var result: [Placed] = []
        for (index, unit) in ranked(units).enumerated() {
            if let last = result.last, last.unit.score == unit.score {
                result.append(Placed(place: last.place, unit: unit))
            } else {
                result.append(Placed(place: index + 1, unit: unit))
            }
        }
        return result
    }

    /// 1 → "1st", 2 → "2nd", 11 → "11th", 22 → "22nd".
    static func ordinal(_ n: Int) -> String {
        let lastTwo = n % 100
        if lastTwo >= 11 && lastTwo <= 13 { return "\(n)th" }
        switch n % 10 {
        case 1: return "\(n)st"
        case 2: return "\(n)nd"
        case 3: return "\(n)rd"
        default: return "\(n)th"
        }
    }
}
