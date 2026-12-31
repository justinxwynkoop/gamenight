import SwiftUI
import AVFoundation

/// Local playback avoids network buffering. The host clock always owns the countdown.
private final class FilmLayerView: UIView {
    override class var layerClass: AnyClass { AVPlayerLayer.self }
    var video: AVPlayerLayer { layer as! AVPlayerLayer }

    init(url: URL) {
        super.init(frame: .zero)
        let player = AVPlayer(url: url)
        player.automaticallyWaitsToMinimizeStalling = false
        player.volume = 0.65
        video.videoGravity = .resizeAspectFill
        video.player = player
        player.playImmediately(atRate: 1)
    }

    required init?(coder: NSCoder) { fatalError("Use init(url:)") }
}

private struct Film: UIViewRepresentable {
    let url: URL
    func makeUIView(context: Context) -> FilmLayerView { FilmLayerView(url: url) }
    func updateUIView(_ view: FilmLayerView, context: Context) {}
    static func dismantleUIView(_ view: FilmLayerView, coordinator: ()) {
        view.video.player?.pause()
        view.video.player = nil
    }
}

struct BlitzDrop: View {
    let seconds: Int
    @Environment(\.accessibilityReduceMotion) private var reduced
    private static let clip = Bundle.main.url(forResource: "BlitzDrop", withExtension: "mp4")

    var body: some View {
        ZStack {
            if let url = Self.clip, !reduced {
                Film(url: url).ignoresSafeArea()
            } else {
                MirrorBall().frame(width: 590,height: 590)
            }
            Circle().fill(Color(hexText:"#090D31").opacity(0.88))
                .frame(width: 320,height: 320)
                .overlay(Circle().stroke(Color(hexText:"#FFE193"),lineWidth:5))
                .shadow(color:.black.opacity(0.55),radius:20)
            Text(String(seconds)).font(BW.display(seconds == 10 ? 167 : 204))
                .foregroundColor(Color(hexText:"#FFE18C"))
                .contentTransition(.numericText(countsDown:true))
                .animation(reduced ? nil : .easeOut(duration:0.16),value:seconds)
                .accessibilityLabel("\(seconds) seconds")
        }.ignoresSafeArea()
    }
}
