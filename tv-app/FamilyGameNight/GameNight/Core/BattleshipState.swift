import Foundation

// What the server pushes to a TV while Battleship is the active game (`publicView()` in the repository's
// games/battleship/game.js). Same rules as ServerState.swift: only what the TV draws is decoded and extra fields are
// ignored. The fleets are secret: the TV only ever gets the shots and the ships already sunk (all of them once the game is over).

struct BSPlayer: Decodable, Equatable, Identifiable {
    var id: String
    var name: String
    var color: String
    /// 0 is the first player to join.
    var seat: Int
    var connected: Bool
    /// Games won since the lobby.
    var wins: Int
    /// Whether this player has hidden their fleet (while placing).
    var ready: Bool
}

/// A ship in the fleet: where it starts and which way it points ("h" across, "v" down).
struct BSShip: Decodable, Equatable {
    var name: String
    var size: Int
    var r: Int
    var c: Int
    var dir: String
}

struct BSShipKind: Decodable, Equatable {
    var name: String
    var size: Int
}

/// One player's sea as the TV may see it: the shots fired at it and the ships sunk there.
struct BSWaters: Decodable, Equatable {
    /// Row 0 is the top. A square is nil (no shot), "miss" or "hit".
    var grid: [[String?]]
    var sunk: [BSShip]
    /// What is still afloat (names and sizes only).
    var afloat: [BSShipKind]
    /// Once the game is over: the ships that survived.
    var reveal: [BSShip]
}

/// The square the player to move has picked but not fired at yet.
struct BSHover: Decodable, Equatable {
    var r: Int
    var c: Int
}

/// The shot fired last (`n` counts the shots in the game, so the TV can tell a new one from a redraw).
struct BSLast: Decodable, Equatable {
    var seat: Int
    var r: Int
    var c: Int
    /// "miss", "hit" or "sunk".
    var result: String
    var ship: String?
    var n: Int
}

struct BSLine: Decodable, Equatable {
    var text: String
    var next: String
}

struct BattleshipState: Decodable, Equatable {
    var game: String
    var lobbyTitle: String
    /// "lobby", "placing", "playing" or "over".
    var phase: String
    var minPlayers: Int
    var maxPlayers: Int
    var hosted: Bool?
    var size: Int
    var ships: [BSShipKind]
    var players: [BSPlayer]
    /// [the sea of seat 0, the sea of seat 1]; nil until the shooting starts.
    var waters: [BSWaters]?
    /// The seat whose shot it is, while playing.
    var turn: Int?
    var firstMover: Int?
    var hover: BSHover?
    var last: BSLast?
    var moves: Int
    var games: Int
    /// The winning seat, once the game is over.
    var winner: Int?
    var lineText: BSLine

    var isOver: Bool { phase == "over" }
    func player(seat: Int?) -> BSPlayer? {
        guard let seat else { return nil }
        return players.first { $0.seat == seat }
    }
    func sea(seat: Int) -> BSWaters? {
        guard let waters, waters.indices.contains(seat) else { return nil }
        return waters[seat]
    }
    /// The shot at a square of a sea: nil, "miss" or "hit".
    func shot(seat: Int, row: Int, col: Int) -> String? {
        guard let sea = sea(seat: seat), sea.grid.indices.contains(row), sea.grid[row].indices.contains(col) else { return nil }
        return sea.grid[row][col]
    }
    /// The squares a ship covers, as (row, column).
    static func cells(of ship: BSShip) -> [(Int, Int)] {
        (0 ..< ship.size).map { ship.dir == "v" ? (ship.r + $0, ship.c) : (ship.r, ship.c + $0) }
    }
}

extension DisplayScreen {
    /// Which Battleship screen the TV shows for a game state (the lobby is the shared lobby screen).
    static func battleshipScreen(for game: BattleshipState, inProgress: Bool) -> DisplayScreen {
        (!inProgress || game.phase == "lobby") ? .lobby : .battleship
    }
}

extension SoundPlanner {
    /// Battleship: a tap when a square is picked, then a splash (a miss) or a bomb (a hit or a sunk ship) when the shot lands, the game's own music
    /// while the shooting goes on, and the winner's fanfare (public/games/battleship/tv.js, onChange, does the same).
    static func battleshipPlan(from before: BattleshipState, to after: BattleshipState, into plan: inout SoundPlan) {
        if after.phase == "lobby", before.phase == "lobby", after.players.count > before.players.count { plan.cues.append(.join) }
        plan.playMusic = after.phase == "playing"
        if before.phase != "playing", after.phase == "playing" { plan.cues.append(.roundstart) }
        if after.phase == "playing", let hover = after.hover, hover.r != before.hover?.r || hover.c != before.hover?.c { plan.cues.append(.chip) }
        if let last = after.last, last.n != before.last?.n {
            plan.delayedCues.append(DelayedCue(cue: last.result == "miss" ? .drop : .bomb, after: 0.33))
        }
        if before.phase == "playing", after.phase == "over" {
            plan.delayedCues.append(DelayedCue(cue: .fanfare, after: 1.05))
        }
    }
}
