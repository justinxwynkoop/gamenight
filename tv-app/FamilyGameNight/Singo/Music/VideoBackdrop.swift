import AVFoundation
import MusicKit
import SwiftUI
import UIKit

/// The music video's 30-second highlight, played with no sound behind the round screen for songs that have a music
/// video (the "Music video background" setting). The song's own sound comes from the usual player; this only
/// supplies the picture. Songs with no video show the normal background.
@MainActor
@Observable
final class VideoBackdrop {
    /// The video being shown; nil when the current song has none (or while it loads).
    private(set) var player: AVQueuePlayer?
    private var looper: AVPlayerLooper?
    /// Video addresses by song ID; nil when the song has no music video.
    private var urls: [String: URL?] = [:]
    private var generation = 0

    /// Looks up the song's music video and starts it. A skip or replay while this is loading drops the result.
    func show(_ song: SongInfo) async {
        generation += 1
        let mine = generation
        guard let url = await videoURL(for: song), mine == generation else { return }
        let queue = AVQueuePlayer()
        queue.isMuted = true
        // A highlight shorter than the clip loops.
        looper = AVPlayerLooper(player: queue, templateItem: AVPlayerItem(url: url))
        queue.play()
        player = queue
    }

    /// Take the video away (next song, end of round).
    func clear() {
        generation += 1
        player?.pause()
        player = nil
        looper = nil
    }

    func pause() { player?.pause() }

    func resume() { player?.play() }

    private func videoURL(for song: SongInfo) async -> URL? {
        if let known = urls[song.id] { return known }
        var search = MusicCatalogSearchRequest(term: "\(song.title) \(song.artistName)", types: [MusicVideo.self])
        search.limit = 10
        var found: URL?
        if let videos = try? await search.response().musicVideos {
            func same(_ a: String, _ b: String) -> Bool { a.caseInsensitiveCompare(b) == .orderedSame }
            // Video titles often add "(Official Video)" and the like: match on the part before the bracket too.
            func bare(_ title: String) -> String {
                title.split(separator: "(").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? title
            }
            let match = videos.first { same($0.title, song.title) && same($0.artistName, song.artistName) }
                ?? videos.first { same(bare($0.title), bare(song.title)) && same($0.artistName, song.artistName) }
            found = match?.previewAssets?.first?.url
        }
        urls[song.id] = .some(found)
        return found
    }
}

/// Fills its space with a player's picture.
struct VideoBackdropView: UIViewRepresentable {
    let player: AVPlayer

    final class PlayerView: UIView {
        override static var layerClass: AnyClass { AVPlayerLayer.self }
        var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }
    }

    func makeUIView(context: Context) -> PlayerView {
        let view = PlayerView()
        view.playerLayer.videoGravity = .resizeAspectFill
        view.playerLayer.player = player
        return view
    }

    func updateUIView(_ view: PlayerView, context: Context) {
        if view.playerLayer.player !== player { view.playerLayer.player = player }
    }
}
