import SwiftUI
import UIKit

// The same real portraits as the browser and phone, bundled locally for offline games.
// Older states without a portrait still use the drawing traits.

struct GWFace: View {
    let character: GWCharacter

    var body: some View {
        Group {
            if let photo = character.portraitAsset, let portrait = UIImage(named: photo) {
                Image(uiImage: portrait)
                    .resizable()
                    .scaledToFit()
            } else {
                drawing
            }
        }
        .aspectRatio(100.0 / 120.0, contentMode: .fit)
        .accessibilityLabel(character.name)
    }

    private var drawing: some View {
        Canvas { context, size in
            let s = min(size.width / 100, size.height / 120)
            let ox = (size.width - 100 * s) / 2
            let oy = (size.height - 120 * s) / 2
            func ellipse(_ cx: Double, _ cy: Double, _ rx: Double, _ ry: Double, _ color: Color, stroke: Color? = nil) {
                let rect = CGRect(x: ox + (cx - rx) * s, y: oy + (cy - ry) * s, width: 2 * rx * s, height: 2 * ry * s)
                context.fill(Path(ellipseIn: rect), with: .color(color))
                if let stroke { context.stroke(Path(ellipseIn: rect), with: .color(stroke), lineWidth: 0.8 * s) }
            }
            func line(_ x1: Double, _ y1: Double, _ x2: Double, _ y2: Double, _ color: Color, _ width: Double) {
                var path = Path()
                path.move(to: CGPoint(x: ox + x1 * s, y: oy + y1 * s)); path.addLine(to: CGPoint(x: ox + x2 * s, y: oy + y2 * s))
                context.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: width * s, lineCap: .round))
            }
            func rect(_ x: Double, _ y: Double, _ w: Double, _ h: Double, _ color: Color, radius: Double = 0) {
                let r = CGRect(x: ox + x * s, y: oy + y * s, width: w * s, height: h * s)
                context.fill(Path(roundedRect: r, cornerRadius: radius * s), with: .color(color))
            }
            let c = character
            let skin = Color(hexText: c.skin), hair = Color(hexText: c.hair), eyes = Color(hexText: c.eyes)
            let ink = Color(hexText: "#25232B")
            let shade = Color.black.opacity(0.2)

            // Hair behind the head.
            switch c.style {
            case "long": ellipse(50, 64, 30, 40, hair)
            case "bob": ellipse(50, 54, 29, 30, hair)
            case "pony": ellipse(79, 58, 7, 15, hair)
            default: break
            }
            // Shirt, neck, ears, head.
            ellipse(50, 116, 34, 24, Color(hexText: c.shirt))
            rect(43, 78, 14, 14, skin); rect(43, 78, 14, 14, shade)
            ellipse(26, 58, 3.5, 5, skin); ellipse(74, 58, 3.5, 5, skin)
            ellipse(50, 56, 24, 28, skin)
            if c.beard { ellipse(50, 76, 21, 14, hair) }
            // Hair in front.
            switch c.style {
            case "short", "long", "pony": ellipse(50, 33, 25, 15, hair)
            case "bob": ellipse(50, 33, 26, 16, hair)
            case "curly":
                for (x, y, rx, ry) in [(28.0, 38.0, 9.0, 9.0), (38.0, 27.0, 10.0, 10.0), (50.0, 23.0, 11.0, 10.0), (62.0, 27.0, 10.0, 10.0), (72.0, 38.0, 9.0, 9.0)] {
                    ellipse(x, y, rx, ry, hair)
                }
            case "bun": ellipse(50, 33, 25, 15, hair); ellipse(50, 14, 10, 10, hair)
            case "mohawk": ellipse(50, 24, 6, 18, hair)
            default: break
            }
            // Cheeks, brows, eyes.
            ellipse(33, 66, 4.5, 4.5, Color(hexText: "#FF7A8A").opacity(0.25)); ellipse(67, 66, 4.5, 4.5, Color(hexText: "#FF7A8A").opacity(0.25))
            let brow = c.style == "bald" ? Color(hexText: "#6B5A50") : hair
            line(35, 49, 45, 49, brow, 2.2); line(55, 49, 65, 49, brow, 2.2)
            for x in [40.0, 60.0] {
                ellipse(x, 56, 4.2, 3.4, .white); ellipse(x, 56, 2.4, 2.4, eyes); ellipse(x, 56, 1.1, 1.1, Color(hexText: "#1D1B1F"))
            }
            if c.glasses {
                for x in [40.0, 60.0] {
                    let r = CGRect(x: ox + (x - 8.5) * s, y: oy + (56 - 8.5) * s, width: 17 * s, height: 17 * s)
                    context.stroke(Path(ellipseIn: r), with: .color(ink), lineWidth: 2 * s)
                }
                line(48.5, 56, 51.5, 56, ink, 2)
            }
            ellipse(50, 64, 2.5, 3, Color.black.opacity(0.2))
            ellipse(50, 75, 6, 2.2, Color(hexText: "#A8483F"))
            if c.mustache { ellipse(50, 69, 10, 3.2, hair) }
            // Hat.
            let hatColor = Color(hexText: c.hatColor ?? "#888888")
            switch c.hat {
            case "cap":
                ellipse(50, 30, 24, 12, hatColor); ellipse(50, 38, 28, 4.5, hatColor, stroke: Color.black.opacity(0.2))
            case "beanie":
                ellipse(50, 30, 25, 15, hatColor); ellipse(50, 38, 26, 5, Color.black.opacity(0.2)); ellipse(50, 13, 5.5, 5.5, hatColor)
            case "top":
                rect(32, 4, 36, 22, hatColor, radius: 2); ellipse(50, 26, 32, 5, hatColor, stroke: Color.black.opacity(0.2)); rect(32, 19, 36, 4, Color.black.opacity(0.27))
            default: break
            }
        }
    }
}
