import SwiftUI
import UIKit

private enum StageArt {
    static let city = load("BlitzSkyline")
    static let crystal = load("BlitzCrystal")

    private static func load(_ name: String) -> UIImage {
        guard let url = Bundle.main.url(forResource: name, withExtension: "png"),
              let image = UIImage(contentsOfFile: url.path) else {
            NSLog("BLITZ_MISSING_ART %@", name)
            return UIImage(systemName: "sparkles") ?? UIImage()
        }
        NSLog("BLITZ_ART %@", name)
        return image
    }
}

/// Static Blender renders stay cached. The only per-frame work is the firework paths.
struct NightSky: View {
    var celebrating = false
    var quiet = false
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var start = Date()

    var body: some View {
        ZStack(alignment: .bottom) {
            LinearGradient(colors: [Color(hexText:"#070B29"), Color(hexText:"#211047"),
                                    Color(hexText:"#51217A"), Color(hexText:"#FD618D")],
                           startPoint: .top, endPoint: .bottom)
            Canvas { context, size in
                for i in 0..<235 {
                    let x = CGFloat((i * 137) % 251) / 251 * size.width
                    let y = CGFloat((i*i * 41) % 241) / 241 * size.height
                    let r = CGFloat(i%3+1)
                    context.fill(Path(ellipseIn: CGRect(x:x,y:y,width:r,height:r)), with: .color(.white.opacity(0.52)))
                }
            }
            TimelineView(.animation(minimumInterval: 1.0/30, paused: reduced || quiet)) { frame in
                let t = frame.date.timeIntervalSince(start)
                Canvas { context, size in
                    context.blendMode = .plusLighter
                    let colors = [Color(hexText:"#FF7698"), Color(hexText:"#6DEBFF"), Color(hexText:"#FFE087"), .white]
                    for index in 0..<(celebrating ? 8 : 3) {
                        let x = [0.07,0.94,0.51,0.18,0.86,0.33,0.72,0.48][index]
                        let y = [0.24,0.34,0.04,0.61,0.55,0.19,0.11,0.66][index]
                        let center = CGPoint(x:size.width*x, y:size.height*y)
                        let cycle = celebrating ? 2.7 : 4.4
                        let age = (t + Double(index)*1.37 + 0.86).truncatingRemainder(dividingBy: cycle)
                        let progress = reduced || quiet ? 0.46 : age / 2.5
                        if progress < 1 {
                            burst(&context, at:center, age:progress, tint:colors[index%4])
                        }
                    }
                }
            }.opacity(quiet ? 0.26 : 0.9)
            Image(uiImage: StageArt.city).resizable().scaledToFit()
                .frame(maxWidth: .infinity).opacity(quiet ? 0.62 : 1)
            if quiet {
                LinearGradient(colors: [.clear, Color.black.opacity(0.46)], startPoint:.top, endPoint:.bottom)
            }
        }.ignoresSafeArea().accessibilityHidden(true)
    }

    private func burst(_ ctx: inout GraphicsContext, at center: CGPoint, age: Double, tint: Color) {
        let brightness = min(1, (1-age)*1.6)
        var trails = Path(), stars = Path()
        for i in 0..<76 {
            let angle = Double(i) * .pi * 2 / 76
            let speed = 175 + Double((i*37)%194)
            func point(_ time: Double) -> CGPoint {
                let distance = speed * (1-exp(-3*time))
                return CGPoint(x:center.x+cos(angle)*distance,
                               y:center.y+sin(angle)*distance+137*time*time)
            }
            let tip = point(age)
            trails.move(to: point(max(0,age-0.19)))
            trails.addQuadCurve(to: tip, control: point(max(0,age-0.09)))
            let radius = 1.8 + sin(age*18+angle*7)
            stars.addEllipse(in: CGRect(x:tip.x-radius,y:tip.y-radius,width:radius*2,height:radius*2))
        }
        ctx.stroke(trails, with:.color(tint.opacity(brightness*0.16)), lineWidth:5)
        ctx.stroke(trails, with:.color(tint.opacity(brightness*0.83)), style:StrokeStyle(lineWidth:1.7,dash:[3,5,11,4]))
        ctx.fill(stars, with:.color(tint.opacity(brightness)))
    }
}

struct MirrorBall: View {
    var body: some View {
        Image(uiImage: StageArt.crystal).resizable().scaledToFit()
            .shadow(color: BW.mint.opacity(0.66), radius: 20)
            .overlay(alignment: .topLeading) {
                Image(systemName:"sparkle").font(.system(size:40)).foregroundColor(.white)
            }
            .accessibilityHidden(true)
    }
}
