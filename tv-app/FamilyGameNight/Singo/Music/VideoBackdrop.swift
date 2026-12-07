import AVFoundation
import CoreMedia
import MusicKit
import os
import SwiftUI
import UIKit

private let log = Logger(subsystem: "family.singonight.app", category: "video")

/// The music video's 30-second highlight, shown with no sound behind the round screen for songs that have a music
/// video (the "Music video background" setting). The song's own sound comes from the usual player; this only
/// supplies the picture. Songs with no video show the normal background.
///
/// The picture is not played by an `AVPlayer`. A full Apple Music song (the Music app's own player) stopped a moment
/// after it began whenever a video player was running in the app, even a muted one with no sound track, most likely
/// because the TV treats any playing `AVPlayer` as the app's "now playing" item and takes the music away from it.
/// So the video file is downloaded and its frames are read and drawn directly (`VideoFeeder`): to the TV that is
/// just a picture, and the song keeps playing for as long as the host takes.
@MainActor
@Observable
final class VideoBackdrop {
    /// True while a video is on screen; false when the current song has none (or while it loads).
    private(set) var isShowing = false
    /// What the video is drawn on.
    @ObservationIgnored let layer = AVSampleBufferDisplayLayer()
    @ObservationIgnored private var feeder: VideoFeeder?
    @ObservationIgnored private var file: URL?
    /// Video addresses by song ID; nil when the song has no music video.
    private var urls: [String: URL?] = [:]
    private var generation = 0

    init() {
        layer.videoGravity = .resizeAspectFill
    }

    /// Looks up the song's music video and starts it. A skip or replay while this is loading drops the result.
    func show(_ song: SongInfo) async {
        generation += 1
        let mine = generation
        guard let url = await videoURL(for: song), mine == generation,
              let local = await download(url) else { return }
        guard mine == generation else {
            try? FileManager.default.removeItem(at: local)
            return
        }
        guard let next = VideoFeeder(layer: layer) else {
            try? FileManager.default.removeItem(at: local)
            return
        }
        guard await next.start(file: local), mine == generation else {
            next.stop()
            try? FileManager.default.removeItem(at: local)
            return
        }
        discard()
        feeder = next
        file = local
        isShowing = true
    }

    /// The video's file, copied to a temporary place so it can be read frame by frame.
    private func download(_ url: URL) async -> URL? {
        do {
            let (temp, _) = try await URLSession.shared.download(from: url)
            let ext = url.pathExtension.isEmpty ? "mp4" : url.pathExtension
            let local = FileManager.default.temporaryDirectory
                .appendingPathComponent("singo-video-\(UUID().uuidString).\(ext)")
            try FileManager.default.moveItem(at: temp, to: local)
            return local
        } catch {
            log.error("Couldn't download the music video: \(error.localizedDescription, privacy: .public)")
            return nil
        }
    }

    private func discard() {
        feeder?.stop()
        feeder = nil
        if let file { try? FileManager.default.removeItem(at: file) }
        file = nil
        layer.flushAndRemoveImage()
    }

    /// Take the video away (next song, end of round).
    func clear() {
        generation += 1
        discard()
        isShowing = false
    }

    func pause() { feeder?.setPaused(true) }

    func resume() { feeder?.setPaused(false) }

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

/// Fills its space with the video's picture.
struct VideoBackdropView: UIViewRepresentable {
    let layer: AVSampleBufferDisplayLayer

    final class HostView: UIView {
        var video: CALayer? {
            didSet {
                oldValue?.removeFromSuperlayer()
                if let video { self.layer.addSublayer(video) }
            }
        }

        override func layoutSubviews() {
            super.layoutSubviews()
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            video?.frame = bounds
            CATransaction.commit()
        }
    }

    func makeUIView(context: Context) -> HostView {
        let view = HostView()
        view.video = layer
        return view
    }

    func updateUIView(_ view: HostView, context: Context) {
        if view.video !== layer { view.video = layer }
    }
}

/// Reads a video file's frames and hands them to a display layer, over and over: the picture of a music video
/// without an `AVPlayer`. Everything runs on its own queue.
final class VideoFeeder: @unchecked Sendable {
    private let layer: AVSampleBufferDisplayLayer
    private let queue = DispatchQueue(label: "family.singonight.video")
    private let timebase: CMTimebase
    private var asset: AVURLAsset?
    private var track: AVAssetTrack?
    private var reader: AVAssetReader?
    private var output: AVAssetReaderTrackOutput?
    private var stopped = false
    private var paused = false
    /// True until the pass's first frame is in, which sets where the layer's clock starts.
    private var firstFrame = true
    /// When the last frame of this pass stops showing.
    private var endTime = CMTime.zero

    /// Call on the main thread: it sets up the layer's clock.
    @MainActor
    init?(layer: AVSampleBufferDisplayLayer) {
        var made: CMTimebase?
        CMTimebaseCreateWithSourceClock(allocator: nil, sourceClock: CMClockGetHostTimeClock(), timebaseOut: &made)
        guard let made else { return nil }
        CMTimebaseSetRate(made, rate: 0)
        self.layer = layer
        self.timebase = made
        layer.flushAndRemoveImage()
        layer.controlTimebase = made
    }

    /// Opens the file and starts drawing; false if it has no readable picture.
    func start(file: URL) async -> Bool {
        let asset = AVURLAsset(url: file)
        guard let track = try? await asset.loadTracks(withMediaType: .video).first else {
            log.notice("The music video has no picture track")
            return false
        }
        return await withCheckedContinuation { continuation in
            queue.async {
                self.asset = asset
                self.track = track
                guard self.beginPass() else {
                    continuation.resume(returning: false)
                    return
                }
                self.feed()
                continuation.resume(returning: true)
            }
        }
    }

    func setPaused(_ paused: Bool) {
        queue.async {
            self.paused = paused
            if !self.firstFrame { CMTimebaseSetRate(self.timebase, rate: paused ? 0 : 1) }
        }
    }

    func stop() {
        queue.async {
            self.stopped = true
            self.layer.stopRequestingMediaData()
            self.reader?.cancelReading()
            self.reader = nil
            self.output = nil
        }
    }

    /// Opens a reader on the whole video; false if it can't be read.
    private func beginPass() -> Bool {
        guard let asset, let track else { return false }
        do {
            let reader = try AVAssetReader(asset: asset)
            let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange,
            ])
            output.alwaysCopiesSampleData = false
            guard reader.canAdd(output) else { return false }
            reader.add(output)
            guard reader.startReading() else {
                log.error("Couldn't read the music video: \(String(describing: reader.error), privacy: .public)")
                return false
            }
            self.reader = reader
            self.output = output
            firstFrame = true
            endTime = .zero
            return true
        } catch {
            log.error("Couldn't open the music video: \(error.localizedDescription, privacy: .public)")
            return false
        }
    }

    /// Hands over frames whenever the layer wants more.
    private func feed() {
        layer.requestMediaDataWhenReady(on: queue) { [weak self] in
            guard let self, !self.stopped else { return }
            while self.layer.isReadyForMoreMediaData {
                guard let frame = self.output?.copyNextSampleBuffer() else {
                    self.passFinished()
                    return
                }
                let time = CMSampleBufferGetPresentationTimeStamp(frame)
                if self.firstFrame {
                    self.firstFrame = false
                    CMTimebaseSetTime(self.timebase, time: time)
                    CMTimebaseSetRate(self.timebase, rate: self.paused ? 0 : 1)
                }
                let duration = CMSampleBufferGetDuration(frame)
                let end = duration.isValid ? time + duration : time
                if end > self.endTime { self.endTime = end }
                self.layer.enqueue(frame)
            }
        }
    }

    /// Every frame is in: once the last one has been shown, start over.
    private func passFinished() {
        layer.stopRequestingMediaData()
        guard reader?.status == .completed else {
            log.error("The music video stopped being readable: \(String(describing: self.reader?.error), privacy: .public)")
            return
        }
        waitForEnd()
    }

    private func waitForEnd() {
        queue.asyncAfter(deadline: .now() + 0.1) { [weak self] in
            guard let self, !self.stopped else { return }
            if CMTimebaseGetTime(self.timebase) >= self.endTime - CMTime(value: 1, timescale: 30) {
                self.layer.flush()
                if self.beginPass() { self.feed() }
            } else {
                self.waitForEnd()
            }
        }
    }
}
