import SwiftUI

/// The main menu's backdrop: an 80s arcade at night, in the neon of Tron. A grid floor runs toward a striped sun on the
/// horizon, a few stars twinkle above it, the sky blushes in the highlighted game's colour, and scan lines and a dark edge
/// finish it like a tube. The music is the same Happy Dance as ever; only the look is new.
struct HomeBackground: View {
    let accent: Color

    var body: some View {
        GeometryReader { geo in
            ZStack {
                TimelineView(.animation(minimumInterval: 1.0 / 30)) { timeline in
                    NeonScene(time: timeline.date.timeIntervalSinceReferenceDate)
                }
                // The light behind the rail, in the highlighted game's colour.
                Circle()
                    .fill(RadialGradient(colors: [accent.opacity(0.55), .clear], center: .center, startRadius: 10, endRadius: geo.size.width * 0.38))
                    .frame(width: geo.size.width * 0.8, height: geo.size.width * 0.8)
                    .position(x: geo.size.width / 2, y: geo.size.height * 0.55)
                    .blendMode(.screen)
                Scanlines()
                RadialGradient(colors: [.clear, .black.opacity(0.65)], center: .center,
                               startRadius: geo.size.height * 0.5, endRadius: geo.size.width * 0.72)
            }
            .animation(.easeInOut(duration: 0.6), value: accent)
        }
        .ignoresSafeArea()
    }
}

/// The sky, the sun, the stars and the grid floor, drawn together once a frame; `time` makes the floor run toward you.
private struct NeonScene: View {
    let time: TimeInterval

    private static let cyan = Color(red: 0.10, green: 0.85, blue: 1.0)
    private static let pink = Color(red: 1.0, green: 0.25, blue: 0.82)

    var body: some View {
        Canvas { context, size in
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
                let x = Self.fract(sin(seed) * 43758.5453) * w
                let y = Self.fract(sin(seed * 1.7) * 24634.6345) * horizon * 0.8
                let phase = Self.fract(sin(seed * 3.1) * 9631.17) * .pi * 2
                let alpha = 0.10 + 0.40 * (0.5 + 0.5 * sin(time * 0.9 + phase))
                let r = 1.2 + 2.0 * Self.fract(sin(seed * 5.3) * 1234.5)
                context.fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(.white.opacity(alpha)))
            }

            // The sun: a disc sitting on the horizon, the lower part cut into stripes.
            let d = h * 0.40
            let sun = CGRect(x: (w - d) / 2, y: horizon - d, width: d, height: d)
            context.drawLayer { layer in
                layer.fill(Path(ellipseIn: sun),
                           with: .linearGradient(Gradient(colors: [Color(red: 1.0, green: 0.90, blue: 0.37), Color(red: 1.0, green: 0.62, blue: 0.24),
                                                                   Self.pink, Color(red: 0.48, green: 0.17, blue: 1.0)]),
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
                Self.neon(context, line, Self.pink.opacity(0.15 + 0.85 * z), width: 1.5 + 3 * CGFloat(z))
            }
            let fan = Gradient(colors: [Self.cyan.opacity(0), Self.cyan.opacity(0.95)])
            for i in -22...22 {
                var line = Path()
                line.move(to: CGPoint(x: vx, y: horizon))
                line.addLine(to: CGPoint(x: vx + CGFloat(i) * w * 0.085, y: h))
                let shading = GraphicsContext.Shading.linearGradient(fan, startPoint: CGPoint(x: vx, y: horizon), endPoint: CGPoint(x: vx, y: h))
                context.stroke(line, with: shading, lineWidth: 4)
                context.stroke(line, with: shading, lineWidth: 2.5)
            }
            var edge = Path()
            edge.move(to: CGPoint(x: 0, y: horizon))
            edge.addLine(to: CGPoint(x: w, y: horizon))
            Self.neon(context, edge, Self.cyan, width: 3)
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
