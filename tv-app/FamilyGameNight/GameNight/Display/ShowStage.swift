import SwiftUI

/// The show layer on the Apple TV: the big moments the rules call out (a new leader, the final round, a streak, the
/// winner). Each new moment plays once: its sounds at their own times (SoundDirector.playNamed), and its headline slammed
/// across the middle of the screen, one at a time. The website's TV does the same (public/show.js); what a moment is, is
/// decided by the rules (games/show.js), read from the view by ShowTracker (Core/ShowMoments.swift).
@MainActor
final class ShowStage: ObservableObject {
    @Published private(set) var current: ShowMoment?
    /// Bumps for each headline, so the same text twice in a row still animates in again.
    @Published private(set) var shownCount = 0

    private var tracker = ShowTracker()
    private var queue: [ShowMoment] = []
    private var tasks: [Task<Void, Never>] = []
    private var showing = false

    /// Called on every new state, with the sound director that plays the moments' sounds.
    func update(from previous: ServerState?, to next: ServerState, sound: SoundDirector) {
        let inLobby = !next.room.inProgress
        let fresh = tracker.newMoments(game: next.room.gameId, show: next.show, inLobby: inLobby, firstView: previous == nil)
        if inLobby || previous?.room.gameId != next.room.gameId { clear() }
        for moment in fresh {
            later(seconds(moment.at)) { [weak self] in self?.start(moment, sound: sound) }
        }
    }

    /// Drops everything still waiting or showing (the display went away, or the game went back to its lobby).
    func clear() {
        for task in tasks { task.cancel() }
        tasks.removeAll()
        queue.removeAll()
        showing = false
        current = nil
    }

    private func start(_ moment: ShowMoment, sound: SoundDirector) {
        for s in moment.sounds {
            later(seconds(s.at)) { sound.playNamed(s.name) }
        }
        guard moment.text != nil else { return }
        later(seconds(moment.textAt)) { [weak self] in
            self?.queue.append(moment)
            self?.next()
        }
    }

    private func next() {
        guard !showing, !queue.isEmpty else { return }
        let moment = queue.removeFirst()
        showing = true
        shownCount += 1
        current = moment
        later(moment.holdSeconds) { [weak self] in
            self?.current = nil
        }
        later(moment.holdSeconds + 0.32) { [weak self] in
            self?.showing = false
            self?.next()
        }
    }

    private func seconds(_ ms: Int?) -> Double { Double(max(0, ms ?? 0)) / 1000 }

    private func later(_ delay: Double, _ work: @escaping @MainActor () -> Void) {
        let task = Task { @MainActor in
            if delay > 0 { try? await Task.sleep(for: .seconds(delay)) }
            guard !Task.isCancelled else { return }
            work()
        }
        tasks.append(task)
        if tasks.count > 64 { tasks.removeAll { $0.isCancelled } ; if tasks.count > 64 { tasks.removeFirst(tasks.count - 64) } }
    }
}

/// The headline itself: a dark ribbon across the screen with the words in big gradient type and a line under them.
struct ShowCalloutOverlay: View {
    @ObservedObject var stage: ShowStage
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            if let moment = stage.current {
                ShowCallout(moment: moment)
                    .id(stage.shownCount)
                    .transition(reduceMotion ? .opacity : .asymmetric(
                        insertion: .scale(scale: 1.8).combined(with: .opacity),
                        removal: .scale(scale: 0.85).combined(with: .opacity)))
            }
        }
        .animation(reduceMotion ? .easeOut(duration: 0.2) : .spring(response: 0.38, dampingFraction: 0.62), value: stage.shownCount)
        .animation(.easeIn(duration: 0.28), value: stage.current == nil)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .allowsHitTesting(false)
    }
}

private struct ShowCallout: View {
    let moment: ShowMoment
    @State private var shine: CGFloat = -0.4

    private var tones: (Color, Color) {
        switch moment.tone ?? "gold" {
        case "hot": return (Color(hexText: "#FF5A1F"), Color(hexText: "#FF2D55"))
        case "good": return (Color(hexText: "#2EE66B"), Color(hexText: "#0FB5A3"))
        case "bad": return (Color(hexText: "#FF4D4D"), Color(hexText: "#B4232A"))
        case "cool": return (Color(hexText: "#38D6FF"), Color(hexText: "#4F6BFF"))
        case "fun": return (Color(hexText: "#C084FC"), Color(hexText: "#FF4FD8"))
        case "dark": return (Color(hexText: "#A3A3B8"), Color(hexText: "#3B3B55"))
        default: return (Color(hexText: "#FFD23F"), Color(hexText: "#FF9F1A"))
        }
    }

    var body: some View {
        let (a, b) = tones
        let big = moment.big == true
        VStack(spacing: 14) {
            Text((moment.text ?? "").uppercased())
                .font(BW.display(big ? 128 : 92))
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.5)
                .foregroundStyle(LinearGradient(colors: [.white, a, b], startPoint: .top, endPoint: .bottom))
                .shadow(color: .black.opacity(0.6), radius: 0, x: 0, y: 6)
                .shadow(color: a.opacity(0.55), radius: 22)
            if !moment.subParts.isEmpty {
                moment.subParts.reduce(Text("")) { line, part in
                    line + (part.bold
                        ? Text(part.text).foregroundColor(moment.color.map { Color(hexText: $0) } ?? a).font(BW.body(40, .heavy))
                        : Text(part.text).foregroundColor(.white).font(BW.body(40, .semibold)))
                }
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .shadow(color: .black.opacity(0.6), radius: 0, x: 0, y: 3)
            }
        }
        .padding(.horizontal, 120)
        .padding(.vertical, 34)
        .frame(maxWidth: .infinity)
        .background(
            LinearGradient(stops: [
                .init(color: .clear, location: 0),
                .init(color: Color(hexText: "#080614").opacity(0.88), location: 0.14),
                .init(color: Color(hexText: "#080614").opacity(0.92), location: 0.5),
                .init(color: Color(hexText: "#080614").opacity(0.88), location: 0.86),
                .init(color: .clear, location: 1),
            ], startPoint: .leading, endPoint: .trailing)
        )
        .overlay(alignment: .top) { edge(a, b) }
        .overlay(alignment: .bottom) { edge(a, b) }
        .overlay {
            GeometryReader { geo in
                LinearGradient(colors: [.clear, .white.opacity(0.22), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: geo.size.width * 0.22)
                    .offset(x: geo.size.width * shine)
            }
            .allowsHitTesting(false)
            .clipped()
        }
        .onAppear { withAnimation(.easeOut(duration: 1.1).delay(0.25)) { shine = 1.1 } }
    }

    private func edge(_ a: Color, _ b: Color) -> some View {
        LinearGradient(colors: [.clear, a, b, .clear], startPoint: .leading, endPoint: .trailing)
            .frame(height: 8)
            .padding(.horizontal, 150)
    }
}
