import SwiftUI
import SpriteKit

private let skyline: UIImage = {
    guard let url = Bundle.main.url(forResource: "BlitzSkyline", withExtension: "png"),
          let image = UIImage(contentsOfFile: url.path) else { return UIImage() }
    return image
}()

// Emit sparks from the two firework clusters in the skyline. Gravity bends their paths.
private struct Sparks: View {
    @State private var scene = makeScene()

    private static func makeScene() -> SKScene {
        let scene = SKScene(size: CGSize(width: 1920, height: 1080))
        scene.backgroundColor = .clear
        scene.scaleMode = .aspectFill
        let image = UIGraphicsImageRenderer(size: CGSize(width: 12, height: 12)).image { ctx in
            for i in [12,8,4,2] {
                UIColor.white.withAlphaComponent(i == 2 ? 1 : 0.27).setFill()
                let d = CGFloat(i)
                ctx.cgContext.fillEllipse(in: CGRect(x: 6-d/2, y: 6-d/2, width: d, height: d))
            }
        }
        let texture = SKTexture(image: image)
        for (i, origin) in [CGPoint(x: 260,y: 922), CGPoint(x: 1620,y: 905),
                            CGPoint(x: 470,y: 805), CGPoint(x: 1480,y: 840)].enumerated() {
            let emitter = SKEmitterNode()
            emitter.position = origin
            emitter.particleTexture = texture
            emitter.particleBlendMode = .add
            emitter.particleColor = UIColor(red: 1, green: 0.78, blue: 0.44, alpha: 1)
            emitter.particleColorBlendFactor = 1
            emitter.particleLifetime = 1.8
            emitter.particleLifetimeRange = 0.7
            emitter.particleAlphaSpeed = -0.5
            emitter.particleScale = 0.54
            emitter.particleScaleRange = 0.48
            emitter.particleSpeed = 146
            emitter.particleSpeedRange = 168
            emitter.emissionAngleRange = 2 * .pi
            emitter.yAcceleration = -185
            scene.addChild(emitter)
            emitter.run(.sequence([.wait(forDuration: Double(i)*0.74), .repeatForever(.sequence([
                .run { [weak emitter] in emitter?.particleBirthRate = 1500 },
                .wait(forDuration: 0.12), .run { [weak emitter] in emitter?.particleBirthRate = 0 },
                .wait(forDuration: 3.1)
            ]))]))
        }
        return scene
    }

    var body: some View {
        SpriteView(scene: scene, preferredFramesPerSecond: 30, options: [.allowsTransparency])
            .allowsHitTesting(false)
    }
}

struct NightSky: View {
    var celebrating = false
    var quiet = false
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var start = Date()

    var body: some View {
        GeometryReader { geo in
            ZStack {
                Color(hexText: "#050E1C")
                TimelineView(.animation(minimumInterval: 1.0/30, paused: reduced || quiet)) { tick in
                    Image(uiImage: skyline).resizable().scaledToFill()
                        .frame(width: geo.size.width, height: geo.size.height).clipped()
                        .colorEffect(ShaderLibrary.cityLights(.float2(geo.size),
                            .float(Float(tick.date.timeIntervalSince(start))), .float(celebrating ? 1.6 : 0.8)),
                            isEnabled: !reduced && !quiet)
                }
                if celebrating && !reduced { Sparks() }
                RadialGradient(colors: [.black.opacity(quiet ? 0.88 : 0.57), .black.opacity(quiet ? 0.55 : 0.08)],
                               center: .center, startRadius: 310, endRadius: 940)
                LinearGradient(colors: [.clear, .black.opacity(0.68)], startPoint: .center, endPoint: .bottom)
            }
        }.ignoresSafeArea().accessibilityHidden(true).allowsHitTesting(false)
    }
}
