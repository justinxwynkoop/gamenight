import AVFoundation
import Foundation

/// The theme that loops on the main menu: the one picked in the menu's Options (Happy Dance, `shared__lobby`, unless the
/// family chose another; a family's own file of that name replaces Happy Dance). Each game's lobby plays the shared theme
/// through its own sound player, so this one stops when a game opens and starts again when you come back.
@MainActor
final class MenuMusic {
    static let shared = MenuMusic()

    private var player: AVAudioPlayer?
    private var loaded: MenuTrack?

    private init() {}

    var isPlaying: Bool { player?.isPlaying == true }

    /// Starts the theme, or switches to this one if another is playing. A track whose file is missing falls back to Happy Dance.
    func start(_ track: MenuTrack = .happyDance) {
        if loaded != track {
            player?.stop()
            player = nil
            loaded = nil
        }
        if isPlaying { return }
        if player == nil {
            guard let url = Self.themeURL(track) ?? Self.themeURL(.happyDance), let made = try? AVAudioPlayer(contentsOf: url) else { return }
            made.numberOfLoops = -1
            made.prepareToPlay()
            player = made
            loaded = track
        }
        // Configure the audio session off the main thread (Xcode warns that it can hang the screen otherwise).
        Task.detached(priority: .utility) {
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.playback, mode: .default)
            try? session.setActive(true)
        }
        guard let player else { return }
        player.volume = 0
        player.play()
        player.setVolume(0.4, fadeDuration: 1.2)
    }

    func stop() {
        player?.stop()
        player?.currentTime = 0
    }

    private static func themeURL(_ track: MenuTrack) -> URL? {
        for ext in BundledSounds.extensions {
            if let url = Bundle.main.url(forResource: track.file, withExtension: ext) { return url }
        }
        return nil
    }
}
