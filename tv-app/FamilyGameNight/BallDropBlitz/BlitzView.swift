import SwiftUI

private let gold = Color(hexText: "#FFDA96")
private let plum = Color(hexText: "#0C1D33")
private let hues = [Color(hexText: "#FFAD90"), Color(hexText: "#86DFFF"), gold, BW.mint]

private struct BlitzLogo: View {
    var body: some View {
        VStack(spacing: -8) {
            HStack(spacing: 20) {
                Image(systemName: "backward.fill").font(.system(size: 66))
                Text("2026").font(BW.display(103)).tracking(5)
            }.foregroundStyle(LinearGradient(colors: [.white, gold, Color(hexText:"#DC9844")],
                                            startPoint: .top, endPoint: .bottom))
            Text("REWIND").font(BW.display(111)).tracking(-3)
        }.shadow(color: .black, radius: 13, y: 5)
        .accessibilityElement(children: .ignore).accessibilityLabel("2026 Rewind")
    }
}

private func action(_ title: String, active: Bool = false, _ perform: @escaping () -> Void) -> some View {
    Button(action: perform) {
        Text(title).font(BW.body(30,.bold)).padding(.horizontal, 32).frame(height: 76)
    }.buttonStyle(BWButtonStyle(fill: active ? BW.mint : plum, text: active ? BW.ink : .white, focusedFill: gold))
}

struct BlitzView: View {
    @StateObject private var match = BlitzHost()
    @Environment(\.scenePhase) private var scene
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var leaving = false
    @State private var changing = false
    let exit: () -> Void

    var body: some View {
        ZStack {
            NightSky(celebrating: match.phase == .finish, quiet: match.phase == .ask || match.phase == .reveal)
            if let problem = match.problem {
                Text(problem)
            } else {
                switch match.phase {
                case .lobby: lobby
                case .ask, .reveal: question
                case .finish: results
                }
            }
        }
        .foregroundColor(BW.text).font(BW.body(32)).multilineTextAlignment(.center)
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true; match.open() }
        .onDisappear { match.close(); UIApplication.shared.isIdleTimerDisabled = false }
        .onChange(of: scene) { _, value in if value == .active { match.resume() } }
        .onPlayPauseCommand { if !leaving && !changing { match.advance() } }
        .onExitCommand {
            if match.phase == .lobby || match.phase == .finish { exit() }
            else { leaving = true }
        }
        .alert("End this match?", isPresented: $leaving) {
            Button("Keep playing", role: .cancel) {}
            Button("Return to lobby", role: .destructive) { match.reset() }
        }
        .alert("Switch controls and clear the roster?", isPresented: $changing) {
            Button("Cancel", role: .cancel) {}
            Button("Switch") { match.setLocal(!match.local) }
        }
    }

    private var lobby: some View {
        HStack(spacing: 65) {
            VStack(spacing: 30) {
                Text("✦   NEW YEAR’S EVE  2026   ✦").font(BW.title(27)).foregroundColor(BW.mint)
                BlitzLogo().padding(.vertical, 18)
                VStack(spacing: 6) {
                    Text("12 questions  •  Double points on the last three")
                    if !match.local {
                        Text("★ Double one answer per game on your phone").font(BW.body(27,.semibold)).foregroundColor(gold)
                    }
                }
                HStack(spacing: 24) {
                    action(match.teams ? "Teams  ✓" : "Individuals  ✓", active: true) { match.toggleTeams() }
                    action("\(match.duration) seconds") { match.duration = match.duration == 20 ? 40 : 20 }
                    action(match.local ? "Use phones" : "TV only") {
                        if match.entries.isEmpty { match.setLocal(!match.local) } else { changing = true }
                    }
                }
                if match.entries.isEmpty {
                    Text("Waiting for \(match.teams ? "teams" : "players")…").foregroundColor(BW.mint)
                } else {
                    roster
                    action("Start game  ·  ▶︎Ⅱ", active: true) { match.start() }
                }
            }.frame(width: 1030).shadow(color: .black, radius: 7, y: 3)
            VStack(spacing: 24) {
                if match.local {
                    Image(systemName: "pencil.and.list.clipboard").font(.system(size: 86)).foregroundColor(gold)
                    Text("Pencil & paper").font(BW.title(43))
                    Text("Write down A, B, C or D. After the reveal, select each correct \(match.teams ? "team" : "player") to score.")
                    if match.entries.count < 12 {
                        action(match.teams ? "Add team" : "Add player") { match.addSeat() }
                    }
                } else {
                    Text(match.online ? "Scan to join" : "Connecting…").font(BW.title(42))
                    Text(match.teams ? "One phone per team" : "One phone per player")
                    QRCodeView(text: "\(RelayConfig.webBase)/blitz?join=\(match.room)")
                        .frame(width: 360, height: 360)
                    Text(RelayConfig.webBase.replacingOccurrences(of: "https://", with: "") + "/blitz")
                        .font(BW.body(27, .semibold))
                    Text(match.room).font(BW.display(64)).tracking(7).foregroundColor(gold)
                }
                Text("Select a name to remove it.").font(BW.body(25)).foregroundColor(BW.muted)
                action("Choose another game", exit)
            }.padding(36).frame(width: 590).background(plum.opacity(0.89), in: RoundedRectangle(cornerRadius: 36))
                .overlay(RoundedRectangle(cornerRadius: 36).stroke(gold.opacity(0.48), lineWidth: 2))
        }.padding(.bottom, 40)
    }

    private var roster: some View {
        let lobby = match.phase == .lobby
        let scoring = match.phase == .reveal && match.local
        let list = lobby || scoring ? match.entries : match.ranked
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 16), count: lobby ? 4 : 6), spacing: 15) {
            ForEach(list) { p in
                let hit = match.phase == .reveal && p.pick == match.correct
                let label = HStack(spacing: 8) {
                    if hit { Image(systemName: "checkmark.circle.fill") }
                    if match.phase == .reveal && p.starRound == match.round {
                        Image(systemName: "star.fill").foregroundColor(hit ? BW.ink : gold)
                    }
                    Text(p.name).lineLimit(1).minimumScaleFactor(0.62)
                    if !lobby { Text("\(p.score)").bold() }
                }.font(BW.body(27, .semibold)).padding(.horizontal, 10).frame(maxWidth: .infinity).frame(height: 57)
                if lobby || scoring {
                    Button {
                        if lobby { match.remove(p.id) } else { match.award(p.id) }
                    } label: { label }
                    .buttonStyle(BWButtonStyle(fill: hit ? BW.mint : plum, text: hit ? BW.ink : .white))
                } else {
                    label.foregroundColor(hit ? BW.ink : .white)
                        .background(hit ? BW.mint : plum, in: RoundedRectangle(cornerRadius: 14))
                }
            }
        }
    }

    private var question: some View {
        let asking = match.phase == .ask
        return VStack(spacing: 25) {
            HStack {
                Text("2026 Rewind").font(BW.title(35)).foregroundColor(gold)
                Spacer()
                Text("Question \(match.round + 1) of 12")
                Spacer()
                Text("\(match.points) points").font(BW.title(34)).foregroundColor(match.points == 200 ? gold : BW.mint)
            }
            if let card = match.card {
                Text(asking ? card.category : "THE STORY").font(BW.title(32)).foregroundColor(gold)
                Text(asking ? card.q : card.fact).font(BW.body(asking ? 59 : 50, .heavy)).lineLimit(3).minimumScaleFactor(0.73).frame(height: 195)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 18) {
                    ForEach(match.choices.indices, id: \.self) { i in
                        option(i, asking: asking)
                    }
                }
            }
            if asking {
                GeometryReader { geo in
                    ZStack(alignment:.leading) {
                        Capsule().fill(.white.opacity(0.18))
                        Capsule().fill(match.seconds <= 5 ? gold : BW.mint)
                            .frame(width:geo.size.width * CGFloat(match.seconds) / CGFloat(match.duration))
                            .animation(reduced ? nil : .linear(duration:0.9),value:match.seconds)
                    }
                }.frame(height: 12)
                HStack(spacing: 40) {
                    Text("\(match.seconds)s").font(BW.display(50)).foregroundColor(match.seconds <= 5 ? gold : .white)
                    Text(match.local ? "Write down your answer" : match.online ? "\(match.locked) of \(match.entries.count) locked in" : "Reconnecting…")
                    action("Reveal answer") { match.reveal() }
                }
            } else {
                roster
                HStack(spacing: 35) {
                    if match.local { Text("Select correct entries to score. Select again to undo.").font(BW.body(28)) }
                    action(match.round == 11 ? "Show winners" : match.round == 8 ? "Start double points" : "Next question", active: true) { match.advance() }
                }
            }
        }.frame(width: 1610).padding(.bottom, 36)
    }

    private func option(_ i: Int, asking: Bool) -> some View {
        let hit = !asking && i == match.correct
        return HStack(spacing: 25) {
            Text(["A","B","C","D"][i]).font(BW.display(40)).foregroundColor(BW.ink)
                .frame(width: 74,height: 74).background(hues[i], in: RoundedRectangle(cornerRadius: 16))
            Text(match.choices[i]).font(BW.body(42, .heavy)).lineLimit(2).minimumScaleFactor(0.75)
            Spacer()
            if !asking && !match.local {
                let votes = match.entries.filter { $0.pick == i }.count
                Label(String(votes), systemImage: "person.fill").font(BW.body(27,.bold))
                    .accessibilityLabel("\(votes) votes")
            }
            if hit { Image(systemName: "checkmark.circle.fill") }
        }.padding(.horizontal, 24).frame(height: 123)
        .foregroundColor(hit ? BW.ink : .white)
        .background(hit ? BW.mint : plum, in: RoundedRectangle(cornerRadius: 24))
        .overlay(RoundedRectangle(cornerRadius: 24).stroke(hues[i],lineWidth: 3))
        .opacity(asking || hit ? 1 : 0.58)
    }

    private var results: some View {
        VStack(spacing: 30) {
            Text("✦   HAPPY 2027   ✦").font(BW.title(40)).foregroundColor(BW.mint)
            Text(match.winners).font(BW.display(85)).lineLimit(1).minimumScaleFactor(0.4).foregroundColor(gold)
                .shadow(color: .black, radius: 8, y: 6)
            HStack(alignment:.bottom, spacing: 18) {
                if match.entries.count > 1 { podiumPlace(1) }
                podiumPlace(0)
                if match.entries.count > 2 { podiumPlace(2) }
            }.frame(height: 380, alignment: .bottom)
            roster
            HStack(spacing: 30) {
                action("Play again") { match.start() }
                action("Change players") { match.reset() }
                action("Choose game", exit)
            }
        }.frame(width: 1550).padding(.bottom, 70)
    }

    private func podiumPlace(_ index: Int) -> some View {
        let entry = match.ranked[index]
        let place = match.ranked.filter { $0.score > entry.score }.count + 1
        let color = [gold, Color(hexText:"#A5E5FF"), Color(hexText:"#FFAE93")][place-1]
        return VStack(spacing: 12) {
            if place == 1 { Image(systemName:"crown.fill").font(.system(size:48)).foregroundColor(gold) }
            Text(entry.name).font(BW.title(38)).lineLimit(1).minimumScaleFactor(0.57)
            Text("\(entry.score) pts").font(BW.body(36,.heavy)).foregroundColor(color)
            Text("#\(place)").font(BW.display(64)).foregroundColor(color)
                .frame(maxWidth:.infinity).frame(height:CGFloat(240-place*48))
                .background(LinearGradient(colors:[color.opacity(0.42),plum],startPoint:.top,endPoint:.bottom))
                .overlay(Rectangle().stroke(color,lineWidth:3))
        }.frame(width:400).shadow(color:plum,radius:7,y:5)
    }
}
