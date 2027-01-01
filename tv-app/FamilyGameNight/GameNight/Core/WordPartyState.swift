import Foundation

/// Shared public state for Word Link and Odd One In. Phone-only answers and roles are absent.
struct WordPartyState: Decodable, Equatable {
    let game: String
    let phase: String
    let lobbyTitle: String
    let minPlayers: Int
    let ready: Bool
    let round: Int
    let total: Int
    let line: String
    let detail: String
    let prompts: [String]
    let rosterLabel: String
    let roster: [String]
    let seconds: Int?
    let players: [Player]

    struct Player: Decodable, Equatable {
        let id: String
    }
}
