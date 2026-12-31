import AVFoundation

/// Keep the music, announcer and short cues on independent channels.
/// Decode effects once so the drum hit and the reveal share a frame.
final class RewindAudio {
    private let engine = AVAudioEngine()
    private let music = AVAudioPlayerNode()
    private let voice = AVAudioPlayerNode()
    private let effects = (0..<6).map { _ in AVAudioPlayerNode() }
    private let hall = AVAudioUnitReverb()
    private let bus = AVAudioMixerNode()
    private let format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 2)!
    private var buffers: [String: AVAudioPCMBuffer] = [:]
    private var slot = 0
    private var bed: String?
    private var gain: Float = 0.45
    private var muted = false
    private var speechID = 0

    init() {
        hall.loadFactoryPreset(.mediumHall)
        hall.wetDryMix = 12
        engine.attach(bus)
        engine.attach(hall)
        engine.connect(bus, to: hall, format: format)
        engine.connect(hall, to: engine.mainMixerNode, format: format)
        for node in effects + [voice, music] {
            engine.attach(node)
            engine.connect(node, to: node === music || node === voice ? engine.mainMixerNode : bus, format: format)
        }
        voice.volume = 1.0
    }

    func resume() {
        if !engine.isRunning { try? engine.start() }
        if let bed, !music.isPlaying { loop(bed, gain) }
    }

    private func buffer(_ key: String) -> AVAudioPCMBuffer? {
        if let b = buffers[key] { return b }
        guard let url = Bundle.main.url(forResource: key, withExtension: "m4a"),
              let file = try? AVAudioFile(forReading: url),
              let source = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)),
              (try? file.read(into: source)) != nil,
              let src = source.floatChannelData, source.format.sampleRate == 44100,
              let b = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: source.frameLength),
              let dest = b.floatChannelData else { return nil }
        b.frameLength = source.frameLength
        for c in 0..<2 {
            dest[c].update(from: src[min(c,Int(source.format.channelCount)-1)], count: Int(b.frameLength))
        }
        // A question is played only once in ten shows. Keep only reusable cues resident.
        if !key.hasPrefix("ask__") && !key.hasPrefix("poll__") { buffers[key] = b }
        return b
    }

    func loop(_ track: String?, _ level: Float = 0.45) {
        gain = level
        music.volume = level * bus.outputVolume
        if bed == track && music.isPlaying { return }
        bed = track
        music.stop()
        guard let track, engine.isRunning, let b = buffer("rewind__" + track) else { return }
        music.scheduleBuffer(b, at: nil, options: .loops, completionHandler: nil)
        music.play()
    }

    func hush() {
        speechID += 1
        voice.stop()
        bus.outputVolume = 1
        music.volume = gain
    }

    func say(_ line: String) {
        guard engine.isRunning, let clip = buffer(line) else { return }
        voice.stop()
        speechID += 1
        let id = speechID
        bus.outputVolume = 0.2
        music.volume = gain * 0.2
        let length = Double(clip.frameLength) / clip.format.sampleRate
        for step in 1...10 {
            DispatchQueue.main.asyncAfter(deadline: .now() + length + Double(step) * 0.04) { [weak self] in
                guard let self, id == self.speechID else { return }
                let level = 0.2 + Float(step) * 0.08
                self.bus.outputVolume = level
                self.music.volume = self.gain * level
            }
        }
        voice.scheduleBuffer(clip, completionHandler: nil)
        voice.play()
    }

    func cue(_ name: String, _ level: Float = 0.75, pan: Float = 0) {
        guard engine.isRunning, let b = buffer("show__" + name) else { return }
        let node = effects[slot]
        slot = (slot + 1) % effects.count
        node.stop()
        node.pan = pan
        node.volume = level
        node.scheduleBuffer(b, completionHandler: nil)
        node.play()
    }

    func mute(_ value: Bool) {
        muted = value
        engine.mainMixerNode.outputVolume = muted ? 0 : 0.79
    }

    func stop() {
        for node in effects + [music, voice] { node.stop() }
        speechID += 1
        bus.outputVolume = 1
        engine.stop()
        bed = nil
    }
}
