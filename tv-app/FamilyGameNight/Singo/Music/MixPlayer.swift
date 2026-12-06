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
/// plays at any volume, so they can overlap. A highlight is shorter than a song's clip plus its answer, so it
/// starts over, blending its end into its own start, whenever the music is still needed.
@MainActor
final class MixPlayer {
    /// How long one song blends into the next.
    static let blend: TimeInterval = 3
    /// The short blend of a highlight that starts over under the answer, once the guessing is done.
    static let restartBlend: TimeInterval = 1
    /// How loud that restarted highlight is: background music under the answer, not the song again.
    static let underAnswerLevel: Float = 0.6
    /// The last seconds of every highlight fade out, so a song never ends with a hard stop.
    static let tailFade: TimeInterval = 2
    /// The song fades out over this long before the next one starts (see `GameController`), and when a song is
    /// skipped it fades out over `skipFade`. The next song then comes up from silence over `fadeIn`: songs are
    /// handed over one after the other, never loud at the same time.
    static let fadeLead: TimeInterval = 2
    static let skipFade: TimeInterval = 1
    static let fadeIn: TimeInterval = 1.5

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
        private var hasTailFade = false

        /// Fades the last `MixPlayer.tailFade` seconds out, on the item itself (a volume ramp in an audio mix), so it
        /// holds whatever else is going on and a highlight never ends with a hard stop. Needs the item to be ready.
        @MainActor func addTailFade() async {
            guard !hasTailFade, let item = player.currentItem, let length = duration,
                  length > MixPlayer.tailFade * 2,
                  let track = try? await item.asset.loadTracks(withMediaType: .audio).first else { return }
            hasTailFade = true
            let timescale: CMTimeScale = 600
            let ramp = AVMutableAudioMixInputParameters(track: track)
            ramp.setVolumeRamp(fromStartVolume: 1, toEndVolume: 0,
                               timeRange: CMTimeRange(start: CMTime(seconds: length - MixPlayer.tailFade, preferredTimescale: timescale),
                                                      duration: CMTime(seconds: MixPlayer.tailFade, preferredTimescale: timescale)))
            let mix = AVMutableAudioMix()
            mix.inputParameters = [ramp]
            item.audioMix = mix
        }

        func stop() {
            player.pause()
            player.replaceCurrentItem(with: nil)
        }
    }

    /// The deck the song is on. Decks fading out are kept in `outgoing` until their fade ends.
    private var active: Deck?
    private var outgoing: [Deck] = []
    /// The next song's highlight, loading ahead of time so it starts the moment it is wanted.
    private var prepared: Deck?
    /// How loud the active deck plays when no fade is under way.
    private var level: Float = 1
    private var fadeTask: Task<Void, Never>?
    private var loopTask: Task<Void, Never>?
    private var isPaused = false
    /// True while `play` is bringing in a new song. A highlight that is ending then must not start over: the new
    /// song is about to blend into it.
    private var isStarting = false
    private var label = ""
    private var audioSessionReady = false
    /// Asked when a highlight is about to end, with the seconds it has left: start over now (the guessing still needs
    /// music), let it play out (the next song takes over about then), or start over quietly at its end (the answer
    /// is staying up longer).
    var highlightEnd: (TimeInterval) -> RoundEngine.HighlightEnd = { _ in .restartNow }

    /// The length of the highlight that is playing.
    var highlightLength: TimeInterval? { active?.duration }

    /// True while a highlight is playing (or paused) on a deck.
    var isActive: Bool { active != nil }

    /// Starts loading `url` (the next song's highlight) so that `play` can begin on it at once.
    func preload(_ url: URL) {
        if prepared?.url == url, prepared?.player.currentItem?.status != .failed { return }
        prepared?.stop()
        prepared = Deck(url: url)
    }

    /// Start `url` as the new song. Whatever is still playing fades out first and the new song comes up after it
    /// (when the old song has already faded out, as it does before the next song, it comes up straight away).
    /// `fadeIn` is how long the new song takes to come up: `MixPlayer.fadeIn` unless the old song was a full Apple
    /// Music song, which can't fade and has already stopped. `stillWanted` is asked once the highlight is ready;
    /// when it says no, the highlight is dropped.
    func play(_ url: URL, label: String, fadeIn: TimeInterval = MixPlayer.fadeIn,
              stillWanted: () -> Bool = { true }) async throws {
        prepareAudioSession()
        self.label = label
        isPaused = false
        isStarting = true
        defer { isStarting = false }
        let deck: Deck
        if let ahead = prepared, ahead.url == url, ahead.player.currentItem?.status != .failed {
            deck = ahead
            prepared = nil
        } else {
            deck = Deck(url: url)
        }
        try await waitUntilReady(deck)
        await deck.addTailFade()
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
        handOver(to: deck, fadeIn: fadeIn)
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
        prepared?.stop()
        prepared = nil
        active?.stop()
        active = nil
        retire()
        isPaused = false
    }

    // MARK: - Blending

    /// The new song's deck takes over. The old song, if it is still playing, fades out first (over `skipFade`) and the
    /// new one comes up after it, so two songs are never loud together.
    private func handOver(to deck: Deck, fadeIn: TimeInterval) {
        finishFadeNow()
        let old = active
        if let old { outgoing.append(old) }
        active = deck
        level = 1
        let oldStart = old?.player.volume ?? 0
        let fadeOut = old == nil ? 0 : MixPlayer.skipFade
        let total = fadeOut + fadeIn
        guard total > 0 else {
            deck.player.volume = 1
            retire()
            return
        }
        fadeTask = Task { [weak self] in
            await Self.ramp(over: total) { progress in
                let seconds = progress * total
                if fadeOut > 0 { old?.player.volume = oldStart * Float(max(0, 1 - seconds / fadeOut)) }
                let rise = fadeIn > 0 ? min(max((seconds - fadeOut) / fadeIn, 0), 1) : 1
                deck.player.volume = Float(sin(rise * .pi / 2))
            }
            guard let self, !Task.isCancelled else { return }
            deck.player.volume = 1
            self.fadeTask = nil
            self.retire()
        }
    }

    private func crossfade(to deck: Deck, over seconds: TimeInterval, level target: Float) {
        finishFadeNow()
        let old = active
        if let old { outgoing.append(old) }
        active = deck
        level = target
        let oldStart = old?.player.volume ?? 0
        guard seconds > 0 else {
            deck.player.volume = target
            retire()
            return
        }
        fadeTask = Task { [weak self] in
            // Equal-power curves keep the loudness steady through the middle of the blend.
            await Self.ramp(over: seconds) { progress in
                deck.player.volume = target * Float(sin(progress * .pi / 2))
                old?.player.volume = oldStart * Float(cos(progress * .pi / 2))
            }
            guard let self, !Task.isCancelled else { return }
            deck.player.volume = target
            self.fadeTask = nil
            self.retire()
        }
    }

    /// Jump any fade in progress to its end: the active deck at full volume, the outgoing ones stopped.
    private func finishFadeNow() {
        fadeTask?.cancel()
        fadeTask = nil
        active?.player.volume = level
        retire()
    }

    private func retire() {
        for deck in outgoing { deck.stop() }
        outgoing.removeAll()
    }

    /// A highlight runs about 30 seconds. Normally it plays out and the next song blends in as it ends (the round
    /// shortens the guessing time to fit, see `RoundEngine.fitClip`). When the guessing time itself is longer (a long
    /// clip, or added time) it starts over: a blend of its end into a fresh copy of itself, with the full blend. When
    /// the answer stays up longer than the highlight lasts, the copy comes in quietly at the very end.
    private func startLoopWatch() {
        loopTask?.cancel()
        loopTask = Task { [weak self] in
            // The fresh copy, loading ahead of time so the restart is instant.
            var copy: Deck?
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(250))
                guard let self else { return }
                if Task.isCancelled { break }
                guard !self.isPaused, !self.isStarting, let deck = self.active, self.fadeTask == nil,
                      let duration = deck.duration else { continue }
                let left = max(duration - deck.time, 0)
                guard left <= MixPlayer.blend + 0.5 else { continue }
                let plan = self.highlightEnd(left)
                if plan == .playOut { continue }
                if copy?.player.currentItem?.status == .failed {
                    copy?.stop()
                    copy = nil
                }
                if copy == nil { copy = Deck(url: deck.url) }
                guard let next = copy, next.player.currentItem?.status == .readyToPlay else { continue }
                await next.addTailFade()
                // Things may have moved on while the fade was being set up.
                guard !Task.isCancelled, !self.isPaused, !self.isStarting, self.active === deck,
                      self.fadeTask == nil else { continue }
                let now = plan == .restartNow
                if !now && left > MixPlayer.restartBlend { continue }
                copy = nil
                next.player.play()
                self.crossfade(to: next,
                               over: now ? MixPlayer.blend : MixPlayer.restartBlend,
                               level: now ? 1 : MixPlayer.underAnswerLevel)
                self.hideSongDetails()
            }
            copy?.stop()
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
