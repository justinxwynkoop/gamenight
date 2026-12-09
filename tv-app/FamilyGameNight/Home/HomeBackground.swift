import SwiftUI

/// The main menu's backdrop, one of the four the family picks in the menu's Options: Neon Grid (an 80s arcade at night: a
/// grid floor running toward a striped sun, stars twinkling above it), Light Cycles (a still Tron grid with light trails
/// riding its lines), Arcade Carpet (neon shapes on dark carpet, drifting) and Hyperspace (stars rushing out from the
/// middle). The sky blushes in the highlighted game's colour; scan lines and a dark edge finish it like a tube. Calm motion
/// holds every one still.
struct HomeBackground: View {
    let accent: Color
    var style: MenuBackground = .grid
    var scanlines = true
    var calm = false

    var body: some View {
        GeometryReader { geo in
            ZStack {
                TimelineView(.animation(minimumInterval: 1.0 / 30, paused: calm)) { timeline in
                    NeonScene(style: style, time: timeline.date.timeIntervalSinceReferenceDate)
                }
                // The light behind the rail, in the highlighted game's colour.
                Circle()
                    .fill(RadialGradient(colors: [accent.opacity(style == .cycles ? 0.35 : 0.55), .clear], center: .center, startRadius: 10, endRadius: geo.size.width * 0.38))
                    .frame(width: geo.size.width * 0.8, height: geo.size.width * 0.8)
                    .position(x: geo.size.width / 2, y: geo.size.height * 0.55)
                    .blendMode(.screen)
                if scanlines { Scanlines() }
                RadialGradient(colors: [.clear, .black.opacity(0.65)], center: .center,
                               startRadius: geo.size.height * 0.5, endRadius: geo.size.width * 0.72)
            }
            .animation(.easeInOut(duration: 0.6), value: accent)
        }
        .ignoresSafeArea()
    }
}

/// The backdrop, drawn once a frame; `time` makes it move.
private struct NeonScene: View {
    let style: MenuBackground
    let time: TimeInterval

    private static let cyan = Color(red: 0.10, green: 0.85, blue: 1.0)
    private static let pink = Color(red: 1.0, green: 0.25, blue: 0.82)
    private static let orange = Color(red: 1.0, green: 0.60, blue: 0.12)

    var body: some View {
        Canvas { context, size in
            switch style {
            case .grid: Self.drawGrid(context, size, time)
            case .cycles: Self.drawCycles(context, size, time)
            case .carpet: Self.drawCarpet(context, size, time)
            case .stars: Self.drawStars(context, size, time)
            }
        }
    }

    // MARK: Neon Grid

    /// The sky, the sun, the stars and the grid floor; the floor runs toward you.
    private static func drawGrid(_ context: GraphicsContext, _ size: CGSize, _ time: TimeInterval) {
        let w = size.width, h = size.height
        let horizon = h * 0.62
        let ground = h - horizon

        // Sky, and the dark ground under the grid.
        context.fill(Path(CGRect(x: 0, y: 0, width: w, height: horizon)),
                     with: .linearGradient(Gradient(colors: [Color(red: 0.02, green: 0.005, blue: 0.05),
                                                             Color(red: 0.08, green: 0.015, blue: 0.19),
                                                             Color(red: 0.23, green: 0.04, blue: 0.32)]),
                                           startPoint: .zero, endPoint: CGPoint(x: 0, y: horizon)))
        context.fill(Path(CGRect(x: 0, y: horizon, width: w, height: ground)), with: .color(Color(red: 0.03, green: 0.01, blue: 0.07)))

        // Stars.
        for i in 0..<60 {
            let seed = Double(i) * 12.9898
            let x = fract(sin(seed) * 43758.5453) * w
            let y = fract(sin(seed * 1.7) * 24634.6345) * horizon * 0.8
            let phase = fract(sin(seed * 3.1) * 9631.17) * .pi * 2
            let alpha = 0.10 + 0.40 * (0.5 + 0.5 * sin(time * 0.9 + phase))
            let r = 1.2 + 2.0 * fract(sin(seed * 5.3) * 1234.5)
            context.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(.white.opacity(alpha)))
        }

        // The sun: a disc sitting on the horizon, the lower part cut into stripes.
        let d = h * 0.34
        let sun = CGRect(x: (w - d) / 2, y: horizon - d, width: d, height: d)
        context.drawLayer { layer in
            layer.fill(Path(ellipseIn: sun),
                       with: .linearGradient(Gradient(colors: [Color(red: 1.0, green: 0.90, blue: 0.37), Color(red: 1.0, green: 0.62, blue: 0.24),
                                                               pink, Color(red: 0.48, green: 0.17, blue: 1.0)]),
                                             startPoint: CGPoint(x: 0, y: sun.minY), endPoint: CGPoint(x: 0, y: sun.maxY)))
            layer.blendMode = .clear
            var y = sun.minY + d * 0.56
            var bar = d * 0.018
            while y < sun.maxY {
                layer.fill(Path(CGRect(x: sun.minX, y: y, width: d, height: bar)), with: .color(.black))
                y += bar + d * 0.045
                bar += d * 0.012
            }
        }

        // The grid floor: lines across, spaced by perspective and running toward you, and lines fanning from the horizon.
        let vx = w / 2
        let rows = 14
        let phase = (time * 0.35).truncatingRemainder(dividingBy: 1)
        for k in 0..<rows {
            let z = (Double(k) + phase) / Double(rows)
            let y = horizon + ground * CGFloat(pow(z, 2.4))
            var line = Path()
            line.move(to: CGPoint(x: 0, y: y))
            line.addLine(to: CGPoint(x: w, y: y))
            neon(context, line, pink.opacity(0.15 + 0.85 * z), width: 1.5 + 3 * CGFloat(z))
        }
        fan(context, w: w, h: h, horizon: horizon, color: cyan, count: 22, spacing: 0.085)
        var edge = Path()
        edge.move(to: CGPoint(x: 0, y: horizon))
        edge.addLine(to: CGPoint(x: w, y: horizon))
        neon(context, edge, cyan, width: 3)
    }

    // MARK: Light Cycles

    /// The row of a still grid line: `k` of `rows`, by perspective.
    private static func rowY(_ k: Int, rows: Int, horizon: CGFloat, ground: CGFloat) -> CGFloat {
        horizon + ground * CGFloat(pow(Double(k) / Double(rows), 2.2))
    }

    /// A Tron grid that does not move, with light trails (cyan and orange) riding its lines from side to side.
    private static func drawCycles(_ context: GraphicsContext, _ size: CGSize, _ time: TimeInterval) {
        let w = size.width, h = size.height
        let horizon = h * 0.5
        let ground = h - horizon
        context.fill(Path(CGRect(x: 0, y: 0, width: w, height: horizon)),
                     with: .linearGradient(Gradient(colors: [Color(red: 0.0, green: 0.01, blue: 0.03), Color(red: 0.01, green: 0.08, blue: 0.12),
                                                             Color(red: 0.02, green: 0.22, blue: 0.30)]),
                                           startPoint: .zero, endPoint: CGPoint(x: 0, y: horizon)))
        context.fill(Path(CGRect(x: 0, y: horizon, width: w, height: ground)), with: .color(Color(red: 0.0, green: 0.02, blue: 0.04)))

        let rows = 16
        for k in 1...rows {
            let y = rowY(k, rows: rows, horizon: horizon, ground: ground)
            var line = Path()
            line.move(to: CGPoint(x: 0, y: y))
            line.addLine(to: CGPoint(x: w, y: y))
            neon(context, line, cyan.opacity(0.35 + 0.55 * Double(k) / Double(rows)), width: 1 + 2.5 * CGFloat(k) / CGFloat(rows))
        }
        fan(context, w: w, h: h, horizon: horizon, color: cyan, count: 26, spacing: 0.075)
        var edge = Path()
        edge.move(to: CGPoint(x: 0, y: horizon))
        edge.addLine(to: CGPoint(x: w, y: horizon))
        neon(context, edge, cyan, width: 3)

        // Light trails: a bright head and a tail, each on one line of the grid.
        let trails: [(row: Int, speed: Double, offset: Double, color: Color, dir: CGFloat)] = [
            (5, 0.16, 0.00, cyan, 1), (8, 0.11, 0.40, orange, -1), (11, 0.20, 0.70, cyan, 1), (3, 0.13, 0.20, orange, -1),
        ]
        for t in trails {
            let y = rowY(t.row, rows: rows, horizon: horizon, ground: ground)
            let p = (time * t.speed + t.offset).truncatingRemainder(dividingBy: 1)
            let head = (t.dir > 0 ? CGFloat(p) : CGFloat(1 - p)) * 1.4 - 0.2
            let x0 = head * w
            let x1 = (head - t.dir * 0.28) * w
            var path = Path()
            path.move(to: CGPoint(x: x0, y: y))
            path.addLine(to: CGPoint(x: x1, y: y))
            let width = 3 + 7 * CGFloat(t.row) / CGFloat(rows)
            let tail = Gradient(colors: [t.color, t.color.opacity(0)])
            let shading = GraphicsContext.Shading.linearGradient(tail, startPoint: CGPoint(x: x0, y: y), endPoint: CGPoint(x: x1, y: y))
            context.stroke(path, with: shading, style: StrokeStyle(lineWidth: width * 3.5, lineCap: .round))
            context.stroke(path, with: shading, style: StrokeStyle(lineWidth: width, lineCap: .round))
            context.fill(Path(ellipseIn: CGRect(x: x0 - width, y: y - width, width: width * 2, height: width * 2)), with: .color(.white))
        }
    }

    // MARK: Arcade Carpet

    /// Neon squiggles, triangles, rings and plusses on dark carpet, drifting slowly across the screen.
    private static func drawCarpet(_ context: GraphicsContext, _ size: CGSize, _ time: TimeInterval) {
        let w = size.width, h = size.height
        context.fill(Path(CGRect(origin: .zero, size: size)),
                     with: .linearGradient(Gradient(colors: [Color(red: 0.04, green: 0.02, blue: 0.13), Color(red: 0.08, green: 0.03, blue: 0.23), Color(red: 0.04, green: 0.01, blue: 0.12)]),
                                           startPoint: .zero, endPoint: CGPoint(x: 0, y: h)))
        let cell = h * 0.2
        let drift = CGFloat(time * 7).truncatingRemainder(dividingBy: cell)
        let palette: [Color] = [cyan, pink, Color(red: 1.0, green: 0.82, blue: 0.25), Color(red: 0.22, green: 1.0, blue: 0.53), orange, Color(red: 0.70, green: 0.53, blue: 1.0)]
        let columns = Int(w / cell) + 3
        let rowCount = Int(h / cell) + 3
        for r in -1..<rowCount {
            for c in -1..<columns {
                let kind = (((c + r * 2) % 6) + 6) % 6
                let center = CGPoint(x: CGFloat(c) * cell + drift + cell / 2, y: CGFloat(r) * cell + drift + cell / 2)
                let path = shape(kind, at: center, size: cell * 0.26)
                context.stroke(path, with: .color(palette[kind].opacity(0.42)), style: StrokeStyle(lineWidth: 5, lineCap: .round, lineJoin: .round))
                // A dot between the motifs.
                let dot = CGPoint(x: center.x + cell * 0.5, y: center.y + cell * 0.5)
                context.fill(Path(ellipseIn: CGRect(x: dot.x - 4, y: dot.y - 4, width: 8, height: 8)), with: .color(palette[(kind + 3) % 6].opacity(0.4)))
            }
        }
    }

    /// One carpet motif, centred on `at`: a triangle, a squiggle, a ring, a zigzag, a plus or a diamond.
    private static func shape(_ kind: Int, at c: CGPoint, size s: CGFloat) -> Path {
        var p = Path()
        switch kind {
        case 0:
            p.move(to: CGPoint(x: c.x - s, y: c.y + s * 0.8))
            p.addLine(to: CGPoint(x: c.x + s, y: c.y + s * 0.8))
            p.addLine(to: CGPoint(x: c.x, y: c.y - s))
            p.closeSubpath()
        case 1:
            p.move(to: CGPoint(x: c.x - s * 1.4, y: c.y))
            for i in 0..<4 {
                let left = c.x - s * 1.4 + CGFloat(i) * s * 0.7
                let lift: CGFloat = i % 2 == 0 ? -s * 0.7 : s * 0.7
                p.addQuadCurve(to: CGPoint(x: left + s * 0.7, y: c.y), control: CGPoint(x: left + s * 0.35, y: c.y + lift))
            }
        case 2:
            p.addEllipse(in: CGRect(x: c.x - s * 0.8, y: c.y - s * 0.8, width: s * 1.6, height: s * 1.6))
        case 3:
            p.move(to: CGPoint(x: c.x - s * 1.4, y: c.y + s * 0.5))
            for i in 1...4 { p.addLine(to: CGPoint(x: c.x - s * 1.4 + CGFloat(i) * s * 0.7, y: c.y + (i % 2 == 0 ? s * 0.5 : -s * 0.5))) }
        case 4:
            p.move(to: CGPoint(x: c.x - s, y: c.y)); p.addLine(to: CGPoint(x: c.x + s, y: c.y))
            p.move(to: CGPoint(x: c.x, y: c.y - s)); p.addLine(to: CGPoint(x: c.x, y: c.y + s))
        default:
            p.move(to: CGPoint(x: c.x, y: c.y - s))
            p.addLine(to: CGPoint(x: c.x + s, y: c.y)); p.addLine(to: CGPoint(x: c.x, y: c.y + s)); p.addLine(to: CGPoint(x: c.x - s, y: c.y))
            p.closeSubpath()
        }
        return p
    }

    // MARK: Hyperspace

    /// Stars rushing out from the middle of the screen, streaking longer and brighter as they near.
    private static func drawStars(_ context: GraphicsContext, _ size: CGSize, _ time: TimeInterval) {
        let w = size.width, h = size.height
        context.fill(Path(CGRect(origin: .zero, size: size)),
                     with: .radialGradient(Gradient(colors: [Color(red: 0.04, green: 0.04, blue: 0.16), Color(red: 0.01, green: 0.01, blue: 0.05)]),
                                           center: CGPoint(x: w / 2, y: h / 2), startRadius: 0, endRadius: w * 0.7))
        let center = CGPoint(x: w / 2, y: h / 2)
        let reach = hypot(w, h) / 2
        for i in 0..<170 {
            let seed = Double(i) * 12.9898
            let angle = fract(sin(seed) * 43758.5453) * .pi * 2
            let speed = 0.05 + 0.10 * fract(sin(seed * 2.3) * 911.7)
            let p = fract(fract(sin(seed * 1.7) * 24634.6345) + time * speed)
            let head = CGFloat(pow(p, 2.0)) * reach
            let tail = CGFloat(pow(max(0, p - 0.05), 2.0)) * reach
            var path = Path()
            path.move(to: CGPoint(x: center.x + CGFloat(cos(angle)) * tail, y: center.y + CGFloat(sin(angle)) * tail))
            path.addLine(to: CGPoint(x: center.x + CGFloat(cos(angle)) * head, y: center.y + CGFloat(sin(angle)) * head))
            let tint: Color = i % 5 == 0 ? cyan : (i % 7 == 0 ? pink : .white)
            context.stroke(path, with: .color(tint.opacity(min(1, p * 3))), style: StrokeStyle(lineWidth: 1 + 3.5 * CGFloat(p), lineCap: .round))
        }
    }

    // MARK: Shared pieces

    /// Lines fanning from the middle of the horizon toward you.
    private static func fan(_ context: GraphicsContext, w: CGFloat, h: CGFloat, horizon: CGFloat, color: Color, count: Int, spacing: CGFloat) {
        let vx = w / 2
        let gradient = Gradient(colors: [color.opacity(0), color.opacity(0.95)])
        for i in -count...count {
            var line = Path()
            line.move(to: CGPoint(x: vx, y: horizon))
            line.addLine(to: CGPoint(x: vx + CGFloat(i) * w * spacing, y: h))
            let shading = GraphicsContext.Shading.linearGradient(gradient, startPoint: CGPoint(x: vx, y: horizon), endPoint: CGPoint(x: vx, y: h))
            context.stroke(line, with: shading, lineWidth: 4)
            context.stroke(line, with: shading, lineWidth: 2.5)
        }
    }

    /// A glowing line: a wide faint stroke under a thin bright one.
    private static func neon(_ context: GraphicsContext, _ path: Path, _ color: Color, width: CGFloat) {
        context.stroke(path, with: .color(color.opacity(0.22)), lineWidth: width * 3)
        context.stroke(path, with: .color(color), lineWidth: width)
    }

    private static func fract(_ v: Double) -> Double { v - v.rounded(.down) }
}

/// Thin dark lines across the whole screen, like the raster of an old tube.
private struct Scanlines: View {
    var body: some View {
        Canvas { context, size in
            var y: CGFloat = 0
            while y < size.height {
                context.fill(Path(CGRect(x: 0, y: y, width: size.width, height: 1.5)), with: .color(.black.opacity(0.16)))
                y += 4
            }
        }
        .allowsHitTesting(false)
    }
}
