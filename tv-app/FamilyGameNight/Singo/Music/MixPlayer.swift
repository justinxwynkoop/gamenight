import AVFoundation
import Foundation
import MediaPlayer
import os

private let log = Logger(subsystem: "family.singonight.app", category: "mix")

enum MixPlayerError: LocalizedError {
    case notReady(String)

    var errorDescription: String? {
        switch self {
        case .notReady(let reason): return "the highlight \(reason)"
        }
    }
}

/// DJ mix for Singo: plays each song's 30-second Apple Music highlight on one of two "decks" and blends the
/// outgoing deck into the incoming one, the way a DJ fades between records. tvOS gives apps no volume control
/// over full Apple Music songs (ApplicationMusicPlayer), but highlights are plain audio files that AVPlayer
/// plays at any volume, so they can overlap. A highlight that is shorter than the clip loops, blending its
/// end into its own start.
@MainActor
final class MixPlayer {
    /// How long one song blends into the next.
    static let blend: TimeInterval = 3

    private final class Deck {
        let url: URL
        let player: AVPlayer
        init(url: URL) {
            self.url = url
            player = AVPlayer(url: url)
            player.volume = 0
            player.automaticallyWaitsToMinimizeStalling = true
        }
        var duration: TimeInterval? {
            guard let item = player.currentItem, item.status == .readyToPlay else { return nil }
            let seconds = item.duration.seconds
            return seconds.isFinite && seconds > 0 ? seconds : nil
        }
        var time: TimeInterval { player.currentTime().seconds }
        func stop() {
            player.pause()
            player.replaceCurrentItem(with: nil)
        }
    }

    /// The deck the song is on. Decks fading out are kept in `outgoing` until their fade ends.
    private var active: Deck?
    private var outgoing: [Deck] = []
    private var fadeTask: Task<Void, Never>?
    private var loopTask: Task<Void, Never>?
    private var isPaused = false
    private var label = ""
    private var audioSessionReady = false
    /// Asked when a highlight is about to end, with the seconds it has left: true to loop it, false to let it play out.
    var shouldLoop: (TimeInterval) -> Bool = { _ in true }

    /// True while a highlight is playing (or paused) on a deck.
    var isActive: Bool { active != nil }

    /// Start `url` and blend into it from whatever is playing. `blendIn` is how long the new song takes to come
    /// up (shorter when the old song was a full Apple Music song that can't fade out and has already stopped).
    /// `stillWanted` is asked once the highlight is ready; when it says no, the highlight is dropped.
    func play(_ url: URL, label: String, blendIn: TimeInterval = MixPlayer.blend,
              stillWanted: () -> Bool = { true }) async throws {
        prepareAudioSession()
        self.label = label
        isPaused = false
        let deck = Deck(url: url)
        try await waitUntilReady(deck)
        guard stillWanted() else {
            deck.stop()
            return
        }
        deck.player.play()
        hideSongDetails()
        // Wait up to 3 seconds for audio to really start.
        for _ in 0..<30 where deck.player.timeControlStatus != .playing {
            try await Task.sleep(for: .milliseconds(100))
        }
        guard deck.player.timeControlStatus == .playing else {
            deck.stop()
            throw MixPlayerError.notReady("didn't start")
        }
        guard stillWanted() else {
            deck.stop()
            return
        }
        crossfade(to: deck, over: blendIn)
        log.info("Mixing into a highlight (\(deck.duration ?? 0, format: .fixed(precision: 1))s)")
        startLoopWatch()
        Task {
            for delay in [0.5, 1.5, 3.0] {
                try? await Task.sleep(for: .seconds(delay))
                hideSongDetails()
            }
        }
    }

    func pause() {
        isPaused = true
        finishFadeNow()
        active?.player.pause()
    }

    func resume() {
        guard isPaused else { return }
        isPaused = false
        active?.player.play()
        hideSongDetails()
    }

    /// Fade everything out (end of round, or a full Apple Music song took over).
    func fadeOut(over seconds: TimeInterval = 1.5) {
        loopTask?.cancel()
        loopTask = nil
        isPaused = false
        guard let deck = active else { return }
        active = nil
        finishFadeNow()
        outgoing.append(deck)
        let startVolume = deck.player.volume
        fadeTask = Task { [weak self] in
            await Self.ramp(over: seconds) { progress in deck.player.volume = startVolume * Float(1 - progress) }
            guard let self, !Task.isCancelled else { return }
            self.fadeTask = nil
            self.retire()
        }
    }

    /// Silence at once.
    func stop() {
        loopTask?.cancel()
        loopTask = nil
        fadeTask?.cancel()
        fadeTask = nil
        active?.stop()
        active = nil
        retire()
        isPaused = false
    }

    // MARK: - Blending

    private func crossfade(to deck: Deck, over seconds: TimeInterval) {
        finishFadeNow()
        let old = active
        if let old { outgoing.append(old) }
        active = deck
        let oldStart = old?.player.volume ?? 0
        guard seconds > 0 else {
            deck.player.volume = 1
            retire()
            return
        }
        fadeTask = Task { [weak self] in
            // Equal-power curves keep the loudness steady through the middle of the blend.
            await Self.ramp(over: seconds) { progress in
                deck.player.volume = Float(sin(progress * .pi / 2))
                old?.player.volume = oldStart * Float(cos(progress * .pi / 2))
            }
            guard let self, !Task.isCancelled else { return }
            deck.player.volume = 1
            self.fadeTask = nil
            self.retire()
        }
    }

    /// Jump any fade in progress to its end: the active deck at full volume, the outgoing ones stopped.
    private func finishFadeNow() {
        fadeTask?.cancel()
        fadeTask = nil
        active?.player.volume = 1
        retire()
    }

    private func retire() {
        for deck in outgoing { deck.stop() }
        outgoing.removeAll()
    }

    /// Highlights run about 30 seconds; a longer clip (or "add time") loops the highlight, blending its end
    /// into a fresh copy of itself while the guessing time needs it (see `shouldLoop`); after that it fades out.
    private func startLoopWatch() {
        loopTask?.cancel()
        loopTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(250))
                guard let self else { return }
                guard !self.isPaused, let deck = self.active, self.fadeTask == nil,
                      let duration = deck.duration else { continue }
                guard duration - deck.time <= MixPlayer.blend + 0.5 else { continue }
                let left = max(duration - deck.time, 0)
                guard self.shouldLoop(left) else {
                    // No more music is needed under the clip: let the highlight end with a fade, not start over.
                    self.fadeOut(over: max(left, 0.5))
                    return
                }
                let next = Deck(url: deck.url)
                guard (try? await self.waitUntilReady(next)) != nil,
                      !Task.isCancelled, self.active === deck, !self.isPaused else {
                    next.stop()
                    continue
                }
                next.player.play()
                self.crossfade(to: next, over: MixPlayer.blend)
                self.hideSongDetails()
            }
        }
    }

    private func waitUntilReady(_ deck: Deck) async throws {
        for _ in 0..<100 {  // up to 10 seconds
            switch deck.player.currentItem?.status {
            case .readyToPlay: return
            case .failed:
                deck.stop()
                throw MixPlayerError.notReady("couldn't load")
            default: try await Task.sleep(for: .milliseconds(100))
            }
        }
        deck.stop()
        throw MixPlayerError.notReady("took too long to load")
    }

    /// Calls `step` with progress from 0 to 1 over `seconds`, about 30 times a second.
    private static func ramp(over seconds: TimeInterval, _ step: @MainActor (Double) -> Void) async {
        let start = Date()
        while !Task.isCancelled {
            let progress = min(Date().timeIntervalSince(start) / seconds, 1)
            step(progress)
            if progress >= 1 { return }
            try? await Task.sleep(for: .milliseconds(33))
        }
    }

    // MARK: - System

    private func prepareAudioSession() {
        guard !audioSessionReady else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default)
            try session.setActive(true)
            audioSessionReady = true
        } catch {
            log.error("Audio session failed: \(error.localizedDescription, privacy: .public)")
        }
    }

    /// Keep the TV's "Now Playing" card from naming the song.
    private func hideSongDetails() {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: "Singo Night",
            MPMediaItemPropertyArtist: label,
            MPMediaItemPropertyAlbumTitle: "",
        ]
    }
}
