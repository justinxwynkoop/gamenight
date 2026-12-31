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
        Text(title).font(BW.body(30,.bold)).padding(.horizontal, 32).frame(height: 66)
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
            NightSky(celebrating: match.phase == .finish || match.phase == .intro, quiet: match.phase == .ask || match.phase == .reveal)
            if let problem = match.problem {
                Text(problem)
            } else {
                switch match.phase {
                case .lobby: lobby
                case .intro: intro
                case .ask, .locked, .reveal: question.id(match.round)
                case .finish: results
                }
            }
        }
        .foregroundColor(BW.text).font(BW.body(32)).multilineTextAlignment(.center)
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true; match.open() }
        .onDisappear { match.close(); UIApplication.shared.isIdleTimerDisabled = false }
        .onChange(of: scene) { _, value in if value == .active { match.resume() } }
        .onChange(of: leaving) { _, value in match.confirmingExit = value }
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
                BlitzLogo().modifier(Deal(delay:0.1, slam:true))
                VStack(spacing: 6) {
                    Text("4 rounds  •  12 questions  •  Start with 500 points")
                    if !match.local {
                        Text("Pick a wager, then lock in your answer.").font(BW.body(27,.semibold)).foregroundColor(gold)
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
            VStack(spacing: 18) {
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
                        .frame(width: 310, height: 310)
                    Text(RelayConfig.webBase.replacingOccurrences(of: "https://", with: "") + "/blitz")
                        .font(BW.body(27, .semibold))
                    Text(match.room).font(BW.display(64)).tracking(7).foregroundColor(gold)
                }
                HStack(spacing: 16) {
                    action(match.muted ? "Muted" : "Sound") { match.muted.toggle() }
                    if !match.local {
                        action(match.autoAdvance ? "Auto" : "Manual") { match.autoAdvance.toggle() }
                    }
                }
                action("Choose another game", exit)
            }.padding(36).frame(width: 590).background(plum.opacity(0.89), in: RoundedRectangle(cornerRadius: 36))
                .overlay(RoundedRectangle(cornerRadius: 36).stroke(gold.opacity(0.48), lineWidth: 2))
        }.padding(.bottom, 40)
    }

    private var roster: some View {
        let lobby = match.phase == .lobby
        let scoring = match.phase == .reveal && match.local
        let list = lobby || scoring || match.phase == .locked ? match.entries : match.ranked
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 16), count: lobby ? 4 : 6), spacing: 15) {
            ForEach(list) { p in
                let hit = match.phase == .reveal && p.pick == match.correct
                let label = HStack(spacing: 8) {
                    if hit { Image(systemName: "checkmark.circle.fill") }
                    if match.phase == .locked, let pick = p.pick {
                        Text(["A","B","C","D"][pick]).foregroundColor(gold)
                    }
                    Text(p.name).lineLimit(1).minimumScaleFactor(0.48)
                    if !lobby {
                        Text(match.phase == .locked ? "Bet \(p.bet)" : "\(p.score)").bold()
                            .contentTransition(.numericText()).lineLimit(1)
                        if match.phase == .reveal && p.delta != 0 {
                            Text(p.delta > 0 ? "+\(p.delta)" : "\(p.delta)").font(BW.body(22,.heavy))
                                .foregroundColor(hit ? BW.ink : hues[0])
                        }
                    }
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

    private var intro: some View {
        VStack(spacing: 30) {
            Text("ROUND  0\(match.act + 1)   /   04").font(BW.title(34)).tracking(7).foregroundColor(BW.mint)
            Text(match.title).font(BW.display(117)).lineLimit(1).minimumScaleFactor(0.62)
                .foregroundStyle(LinearGradient(colors: [.white, gold, Color.orange], startPoint: .top, endPoint: .bottom))
                .modifier(Deal(delay: 0, slam: true))
            Text(match.rule).font(BW.body(45,.bold)).frame(width: 1210).modifier(Deal(delay: 0.38))
            Text("▶  \(match.points) POINTS PER HIT").font(BW.title(30)).foregroundColor(gold).modifier(Deal(delay: 0.65))
        }.frame(width: 1540).shadow(color: .black, radius: 10, y: 6)
    }

    private var question: some View {
        let asking = match.phase == .ask
        let locked = match.phase == .locked
        let reveal = match.phase == .reveal
        return VStack(spacing: 22) {
            HStack {
                Text(match.title).font(BW.title(33)).foregroundColor(gold)
                Spacer()
                Text("\(match.round + 1) / 12").font(BW.title(31))
                Spacer()
                Text("+\(match.points)").font(BW.display(36)).foregroundColor(BW.mint)
                if match.act == 3 && !match.local {
                    Text("3× BET").font(BW.title(29)).foregroundColor(gold)
                }
            }.padding(.horizontal,40).frame(height:80).background(.black.opacity(0.63), in: Capsule())
            if let card = match.card {
                VStack(spacing: 10) {
                    if locked || reveal {
                        Text(locked ? (match.local ? "PENCILS DOWN" : "LOCKED IN") : match.headline)
                            .font(BW.display(47)).foregroundColor(reveal ? BW.mint : gold)
                            .id(match.phase.rawValue).modifier(Deal(delay:0, slam:true))
                    } else {
                        Text(card.category.uppercased()).tracking(5).font(BW.title(28)).foregroundColor(BW.mint)
                    }
                    Text(reveal ? card.fact : card.q).font(BW.body(reveal ? 48 : 61, .heavy))
                        .lineLimit(3).minimumScaleFactor(0.68).frame(width: 1500,height:174)
                        .id(reveal).modifier(Deal(delay:0.07))
                }.shadow(color:.black,radius:9,y:4)
                HStack(spacing: 19) {
                    ForEach(match.choices.indices, id: \.self) { i in
                        option(i, reveal: reveal)
                            .modifier(Deal(delay: 0.12 + Double(i)*0.105))
                    }
                }.frame(height: 256)
            }
            if asking {
                GeometryReader { geo in
                    ZStack(alignment:.leading) {
                        Capsule().fill(.white.opacity(0.2))
                        Capsule().fill(match.seconds <= 5 ? Color(hexText:"#FF674F") : BW.mint)
                            .frame(width:geo.size.width * CGFloat(match.seconds) / CGFloat(match.duration))
                            .shadow(color: BW.mint, radius: 12)
                            .animation(reduced ? nil : .linear(duration:0.95),value:match.seconds)
                    }
                }.frame(height: 13)
                HStack(spacing: 40) {
                    Text("\(match.seconds)").font(BW.display(64)).monospacedDigit()
                        .foregroundColor(match.seconds <= 5 ? gold : .white)
                        .contentTransition(.numericText(countsDown: true)).animation(reduced ? nil : .snappy, value: match.seconds)
                    Text(match.local ? "Write down your answer" : match.online ? "\(match.locked) / \(match.entries.count) locked in" : "Reconnecting…")
                    action("Reveal answer") { match.reveal() }
                }
                if !match.local {
                    HStack(spacing:12) {
                        ForEach(match.entries) { p in
                            HStack(spacing:6) {
                                Image(systemName:p.pick == nil ? "circle" : "lock.fill")
                                Text(p.name).lineLimit(1).minimumScaleFactor(0.5)
                            }.font(BW.body(26,.bold)).padding(12)
                                .foregroundColor(p.pick == nil ? .white : BW.ink)
                                .background(p.pick == nil ? plum : BW.mint, in: Capsule())
                                .animation(reduced ? nil : .spring, value:p.pick)
                        }
                    }
                }
            } else if locked {
                if match.local {
                    Text("Here comes the answer…").font(BW.title(35))
                } else {
                    Text("\(match.entries.reduce(0) { $0 + $1.bet }) POINTS AT RISK")
                        .font(BW.title(34)).foregroundColor(gold).modifier(Deal(delay:0.15))
                    roster
                }
            } else {
                roster
                HStack(spacing: 35) {
                    if match.local { Text("Select a name to score or undo.").font(BW.body(27)) }
                    else if match.autoAdvance { Text("Continuing in \(match.seconds)s").font(BW.body(29,.bold)) }
                    action(match.round == 11 ? "Show winners" : match.round % 3 == 2 ? "Next round" : "Next question", active: true) { match.advance() }
                }
            }
        }.frame(width: 1560, height: 904,alignment: .top).shadow(color:.black.opacity(0.66),radius:6,y:3)
    }

    private func option(_ i: Int, reveal: Bool) -> some View {
        let hit = reveal && i == match.correct
        let voters = match.entries.filter { $0.pick == i }
        let show = !match.local && match.phase != .ask
        let tint = hit ? BW.mint : hues[i]
        return VStack(spacing: 11) {
            Text(hit ? "✓  " + (match.act == 2 ? "THE LIE" : "CORRECT") : ["A","B","C","D"][i])
                .font(BW.display(hit ? 25 : 35)).lineLimit(1).minimumScaleFactor(0.66)
                .foregroundColor(hit ? BW.ink : tint)
            Text(match.choices[i]).font(BW.body(match.choices.count == 2 ? 56 : 41, .heavy))
                .lineLimit(3).minimumScaleFactor(0.66).frame(height:117)
            if show {
                Text(voters.isEmpty ? "—" : voters.count > 2 ? "\(voters.count) picks" : voters.map(\.name).joined(separator:" • "))
                    .font(BW.body(26,.bold)).lineLimit(1).minimumScaleFactor(0.55)
            }
        }.padding(.horizontal, 18).frame(maxWidth:.infinity).frame(height:238)
        .foregroundColor(hit ? BW.ink : .white)
        .background(LinearGradient(colors: hit ? [.white, BW.mint] : [Color(hexText:"#19385A"),Color(hexText:"#060D24")],startPoint:.top,endPoint:.bottom),
                    in: RoundedRectangle(cornerRadius:28))
        .overlay(RoundedRectangle(cornerRadius:28).stroke(tint.opacity(hit ? 1 : 0.77),lineWidth:hit ? 6 : 3))
        .shadow(color:tint.opacity(hit ? 0.85 : 0.2), radius:hit ? 24 : 9)
        .opacity(!reveal || hit ? 1 : 0.52)
        .scaleEffect(hit ? 1.045 : reveal ? 0.96 : 1)
        .animation(reduced ? nil : .spring(response:0.44,dampingFraction:0.62),value:reveal)
    }

    private var results: some View {
        VStack(spacing: 30) {
            Text("✦   HAPPY 2027   ✦").modifier(Deal(delay: 0.1)).font(BW.title(40)).foregroundColor(BW.mint)
            Text(match.winners).modifier(Deal(delay:0.5, slam:true)).font(BW.display(85)).lineLimit(1).minimumScaleFactor(0.4).foregroundColor(gold)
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
        }.frame(width:400).modifier(Deal(delay: Double(3-place)*0.28)).shadow(color:plum,radius:7,y:5)
    }
}

/// Deal from below the stage, or land a title from the camera.
private struct Deal: ViewModifier {
    let delay: Double
    var slam = false
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var shown = false

    func body(content: Content) -> some View {
        content
            .rotation3DEffect(.degrees(shown || reduced || slam ? 0 : -78), axis: (x: 0, y: 1, z: 0))
            .scaleEffect(shown || reduced ? 1 : slam ? 1.85 : 0.74)
            .offset(y: shown || reduced || slam ? 0 : 135)
            .opacity(shown || reduced ? 1 : 0)
            .onAppear {
                withAnimation(reduced ? nil : .spring(response: 0.54, dampingFraction: 0.71).delay(delay)) { shown = true }
            }
    }
}
