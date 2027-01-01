import SwiftUI

private let gold = Color(hexText: "#FFDA96")
private let plum = Color(hexText: "#0C1D33")
private let hues = [Color(hexText: "#FFAD90"), Color(hexText: "#86DFFF"), gold, BW.mint]

enum RewindArt {
    static let marquee = UIImage(named: "RewindMarquee") ?? UIImage()
    static let pictures = (0..<4).flatMap { slices("StageCards\($0)", rows: 3) }

    private static func slices(_ name: String, rows: Int) -> [UIImage] {
        guard let sheet = UIImage(named: name)?.cgImage else { return Array(repeating: UIImage(), count: rows * 3) }
        let w = sheet.width / 3, h = sheet.height / rows
        return (0..<(rows * 3)).map { i in
            let rect = CGRect(x: i % 3 * w + 4, y: i / 3 * h + 4, width: w - 8, height: h - 8)
            guard let image = sheet.cropping(to: rect) else { return UIImage() }
            return UIImage(cgImage: image)
        }
    }
}

private struct BlitzLogo: View {
    var body: some View {
        Image(uiImage: RewindArt.marquee).resizable().scaledToFit()
            .accessibilityLabel("2026 Rewind")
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
            NightSky(celebrating: match.phase == .finish || match.phase == .intro || (match.phase == .reveal && match.soloHit), quiet: match.phase == .ask || match.phase == .reveal)
            if let problem = match.problem {
                Text(problem)
            } else {
                switch match.phase {
                case .lobby: lobby
                case .intro: intro
                case .wager: wager
                case .ask, .locked, .reveal:
                    question.id(match.round + (match.polling ? 100 : 0))
                    if match.phase == .reveal && match.soloHit,
                       let hero = match.entries.first(where: { $0.delta > 0 }) {
                        Spotlight(name: hero.name, points: hero.delta)
                            .allowsHitTesting(false).accessibilityHidden(true)
                    }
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
            if match.length.endless {
                Button("Start finale after this question") { match.queueFinale() }
            }
            Button("Return to lobby", role: .destructive) { match.reset() }
        }
        .alert("Switch controls and clear the roster?", isPresented: $changing) {
            Button("Cancel", role: .cancel) {}
            Button("Switch") { match.setLocal(!match.local) }
        }
    }

    private var wager: some View {
        VStack(spacing: 28) {
            Text("HIGH STAKES   •   \(match.progress)").font(BW.title(35)).foregroundColor(BW.mint)
            Text("PLACE YOUR BETS").font(BW.display(100)).foregroundColor(gold).modifier(Deal(delay:0,slam:true))
            Text("\(match.card?.category.uppercased() ?? "")   •   \(match.card?.format ?? "")")
                .font(BW.title(38)).foregroundColor(BW.mint).modifier(Deal(delay:0.25))
            Text("Back yourself for up to 600. A hit pays triple plus 300. Play safe with 0.")
            Text("\(match.seconds)").font(BW.display(130)).monospacedDigit().contentTransition(.numericText())
            Text("\(match.committed) / \(match.entries.count) locked in").font(BW.title(33))
            roster
        }.frame(width:1540).shadow(color:.black,radius:12,y:4)
    }

    private var lobby: some View {
        HStack(spacing: 65) {
            VStack(spacing: 30) {
                Text("✦   NEW YEAR’S EVE  2026   ✦").font(BW.title(27)).foregroundColor(BW.mint)
                BlitzLogo().frame(height:205).modifier(Deal(delay:0.1, slam:true))
                VStack(spacing: 6) {
                    Text(match.length.endless ? "Endless  •  Back to start the finale" : "Party Show  •  \(match.total) questions")
                    HStack(spacing: 16) {
                        ForEach(RewindLength.options, id: \.self) { count in
                            let selected = match.length.selected == count
                            action((count == 0 ? "Endless" : String(count)) + (selected ? " ✓" : ""), active: selected) {
                                match.selectLength(count)
                            }
                        }
                    }.padding(.vertical, 10)
                    Text("\(match.played) / \(match.cards.count) played on this TV" + (match.local ? "" : "   •   2+ phones unlock crowd votes"))
                        .font(BW.body(25,.semibold)).foregroundColor(gold).lineLimit(1).minimumScaleFactor(0.75)
                }
                HStack(spacing: 24) {
                    action("Solo", active: !match.teams) { if match.teams { match.toggleTeams() } }
                    action("Teams", active: match.teams) { if !match.teams { match.toggleTeams() } }
                    action("\(match.duration) seconds") { match.duration = match.duration == 20 ? 40 : 20 }
                    action(match.local ? "Use phones" : "TV only") {
                        if match.entries.isEmpty { match.setLocal(!match.local) } else { changing = true }
                    }
                }
                if match.entries.isEmpty {
                    Text(match.pickTeams ? "Join on your own phone and pick a team" : "Waiting for players…").foregroundColor(BW.mint)
                } else {
                    roster
                    if match.ready {
                        action("Start game  ·  ▶︎Ⅱ", active: true) { match.start() }
                    } else {
                        Text("Pick teams on your phones • At least two teams").foregroundColor(gold)
                    }
                }
            }.frame(width: 1030).shadow(color: .black, radius: 7, y: 3)
            VStack(spacing: 18) {
                if match.local {
                    Image(systemName: "pencil.and.list.clipboard").font(.system(size: 86)).foregroundColor(gold)
                    Text("Pencil & paper").font(BW.title(43))
                    Text("Write down the letter or number. After the reveal, select each correct \(match.teams ? "team" : "player") to score.")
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
                action("Choose game", exit)
            }.padding(36).frame(width: 590).background(plum.opacity(0.89), in: RoundedRectangle(cornerRadius: 36))
                .overlay(RoundedRectangle(cornerRadius: 36).stroke(gold.opacity(0.48), lineWidth: 2))
        }.padding(.bottom, 40)
    }

    private var roster: some View {
        let lobby = match.phase == .lobby
        let scoring = match.phase == .reveal && match.local
        let list = lobby || scoring || match.phase == .locked ? match.entries : match.ranked
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 16), count: lobby ? 4 : 6), spacing: lobby ? 15 : 9) {
            ForEach(list) { p in
                let hit = match.phase == .reveal && p.delta > 0
                let label = VStack(spacing: 0) {
                    Text(match.pickTeams && lobby ? p.name + " · " + (p.team ?? "?") : p.name).font(BW.body(lobby ? 27 : 25,.bold))
                        .lineLimit(1).minimumScaleFactor(0.5)
                    if !lobby {
                        if match.phase == .locked {
                            if let pick = p.pick {
                                let choice = match.guess ? String(pick) : ["A","B","C","D"][pick] + (p.bet > 0 ? "  •  Bet " + String(p.bet) : "")
                                Text(choice).foregroundColor(gold)
                            } else { Text("Time’s up").foregroundColor(hues[0]) }
                        } else {
                            HStack(spacing: 9) {
                                if match.guess && match.phase == .reveal && !match.local, let pick = p.pick {
                                    Text("Guess " + String(pick)).font(BW.body(20,.semibold))
                                }
                                if match.polling, let prediction = p.prediction {
                                    Text("A: " + String(prediction)).font(BW.body(21,.semibold))
                                }
                                Text(String(p.score)).contentTransition(.numericText())
                                if match.phase == .reveal && p.delta != 0 {
                                    Text((p.delta > 0 ? "+" : "") + String(p.delta)).font(BW.body(22,.heavy))
                                        .foregroundColor(hit ? BW.ink : hues[0])
                                }
                            }
                        }
                    }
                }.font(BW.body(26,.heavy)).lineLimit(1).minimumScaleFactor(0.65)
                    .padding(.horizontal, 8).frame(maxWidth:.infinity).frame(height:lobby ? 57 : 68)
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
            Text(match.length.endless ? "ENDLESS" : "ROUND  0\(match.act + 1)   /   04").font(BW.title(34)).tracking(7).foregroundColor(BW.mint)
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
                Text(match.polling ? "BONUS VOTE" : match.progress).font(BW.title(31))
                Spacer()
                Text(match.polling ? "500 PTS" : "+\(match.points)").font(BW.display(36)).foregroundColor(BW.mint)
                if match.act == 3 && !match.local {
                    Text("3× BET").font(BW.title(29)).foregroundColor(gold)
                }
            }.padding(.horizontal,40).frame(height:80).background(.black.opacity(0.63), in: Capsule())
            if let card = match.card {
                VStack(spacing: 10) {
                    if locked || reveal {
                        Text(locked ? (match.local ? "PENCILS DOWN" : "LOCKED IN") : match.headline)
                            .font(BW.display(47)).lineLimit(1).minimumScaleFactor(0.6).foregroundColor(reveal && !match.soloHit ? BW.mint : gold)
                            .id(match.phase.rawValue).modifier(Deal(delay:0, slam:true))
                    } else {
                        Text(match.polling ? "VOTE, THEN GUESS HOW MANY PICK A" : "2026   •   " + card.category.uppercased()).tracking(5).font(BW.title(28)).foregroundColor(BW.mint)
                    }
                    Text(reveal && !match.polling ? card.fact : card.q).font(BW.body(reveal ? 48 : 61, .heavy))
                        .lineLimit(3).minimumScaleFactor(0.68).frame(width: 1500,height:174)
                        .id(reveal).modifier(Deal(delay:0.07))
                }.shadow(color:.black,radius:9,y:4)
                answerBoard
            }
            if asking {
                GeometryReader { geo in
                    ZStack(alignment:.leading) {
                        Capsule().fill(.white.opacity(0.2))
                        Capsule().fill(match.seconds <= 5 ? Color(hexText:"#FF674F") : BW.mint)
                            .frame(width:geo.size.width * CGFloat(match.seconds) / CGFloat(match.timeLimit))
                            .shadow(color: BW.mint, radius: 12)
                            .animation(reduced ? nil : .linear(duration:0.95),value:match.seconds)
                    }
                }.frame(height: 13)
                HStack(spacing: 40) {
                    Text("\(match.seconds)").font(BW.display(64)).monospacedDigit()
                        .foregroundColor(match.seconds <= 5 ? gold : .white)
                        .contentTransition(.numericText(countsDown: true)).animation(reduced ? nil : .snappy, value: match.seconds)
                    Text(match.local ? "Write down your answer" : match.online ? "\(match.locked) / \(match.entries.count) locked in" : "Reconnecting…")
                    action(match.polling ? "Close voting" : "Reveal answer") { match.reveal() }
                }
                if !match.local {
                    LazyVGrid(columns:Array(repeating:GridItem(.flexible()),count:6),spacing:9) {
                        ForEach(match.entries) { p in
                            HStack(spacing:6) {
                                Image(systemName:p.pick == nil ? "circle" : "lock.fill")
                                Text(match.pickTeams ? p.name + " · " + (p.team ?? "") : p.name).lineLimit(1).minimumScaleFactor(0.5)
                            }.font(BW.body(26,.bold)).padding(12)
                                .foregroundColor(p.pick == nil ? .white : BW.ink)
                                .background(p.pick == nil ? plum : BW.mint, in: Capsule())
                                .animation(reduced ? nil : .spring, value:p.pick)
                        }
                    }
                }
            } else if locked {
                if match.polling {
                    Text("FINAL PREDICTIONS ARE IN").font(BW.title(40)).foregroundColor(gold)
                } else if match.local {
                    Text("Here comes the answer…").font(BW.title(35))
                } else {
                    Text(match.guess ? (match.entries.count == 1 ? "YOUR GUESS" : "NEAREST GUESS WINS") : match.maxBet == 0 ? "THE VOTES ARE IN" : "\(match.entries.reduce(0) { $0 + $1.bet }) POINTS AT RISK")
                        .font(BW.title(34)).foregroundColor(gold).modifier(Deal(delay:0.15))
                    roster
                }
            } else {
                roster
                HStack(spacing: 35) {
                    if match.local { Text("Select a name to score or undo.").font(BW.body(27)) }
                    else if match.autoAdvance { Text("Continuing in \(match.seconds)s").font(BW.body(29,.bold)) }
                    action(match.nextLabel, active: true) { match.advance() }
                }
            }
        }.frame(width: 1560, height: 904,alignment: .top).shadow(color:.black.opacity(0.66),radius:6,y:3)
    }

    @ViewBuilder private var answerBoard: some View {
        let locked = match.phase == .locked
        let reveal = match.phase == .reveal
        if match.polling {
            roomSplit
        } else if match.guess {
            Text(reveal ? String(match.correct) : locked ? "GUESSES IN" : match.entries.count == 1 && !match.local ? "WITHIN ±\(match.soloMargin) TO SCORE" : "HOW CLOSE CAN YOU GET?")
                .font(BW.display(reveal ? 112 : 62)).foregroundColor(gold)
                .frame(height:210).id(reveal).modifier(Deal(delay:0.16,slam:true))
        } else if match.card?.art != nil {
            pictures
        } else {
        HStack(spacing: 19) {
            ForEach(match.choices.indices, id: \.self) { i in
                option(i, reveal: reveal)
                    .modifier(Deal(delay: 0.12 + Double(i)*0.105))
            }
        }.frame(height: 256)
        }
    }

    private var roomSplit: some View {
        let show = match.phase == .reveal
        return HStack(spacing:24) {
            ForEach(0..<2, id:\.self) { side in
                let people = match.entries.filter { $0.pick == side }
                let tint = side == 0 ? BW.mint : gold
                VStack(spacing:8) {
                    HStack {
                        Text(side == 0 ? "A" : "B").font(BW.display(44)).foregroundColor(tint)
                        Text(match.choices[side]).font(BW.body(38,.heavy)).lineLimit(2).minimumScaleFactor(0.7)
                    }.frame(height:85)
                    if show {
                        GeometryReader { geo in
                            Capsule().fill(tint)
                                .frame(width:geo.size.width * CGFloat(people.count) / CGFloat(max(match.locked,1)))
                                .transition(.scale(scale:0.01,anchor:.leading))
                        }.frame(height:12)
                        Text("\(people.count) votes").font(BW.title(33)).foregroundColor(tint)
                        Text(people.map(\.name).joined(separator:" • ")).font(BW.body(23,.bold))
                            .lineLimit(2).minimumScaleFactor(0.5).frame(height:56)
                            .modifier(Deal(delay:side == 0 ? 0.2 : 0.55))
                    } else {
                        Text(side == 0 ? "Exact prediction  +500" : "Off by one  +200  •  4+ votes").font(BW.body(28,.bold)).foregroundColor(tint)
                    }
                }.padding(.horizontal,22).frame(maxWidth:.infinity).frame(height:252)
                    .background(plum.opacity(0.94),in:RoundedRectangle(cornerRadius:26))
                    .overlay(RoundedRectangle(cornerRadius:26).stroke(tint,lineWidth:4))
                    .animation(reduced ? nil : .spring(response:0.6), value:show)
                    .modifier(Deal(delay:0.14*Double(side)))
            }
        }
    }

    private var pictures: some View {
        HStack(spacing: 42) {
            ForEach(match.choices.indices, id: \.self) { i in
                let col = match.card?.choices.firstIndex(of: match.choices[i]) ?? 0
                let reveal = match.phase == .reveal
                let hit = reveal && col == 0
                ZStack(alignment: .bottom) {
                    Image(uiImage: RewindArt.pictures[(match.card?.art ?? 0) * 3 + col])
                        .resizable().scaledToFill().frame(width:340,height:292).clipped()
                    LinearGradient(colors:[.clear,.black.opacity(0.95)],startPoint:.center,endPoint:.bottom)
                    Text(match.choices[i]).font(BW.body(38,.heavy)).lineLimit(1).minimumScaleFactor(0.7).padding(17)
                }.frame(width:340,height:292).clipShape(RoundedRectangle(cornerRadius:26))
                .overlay(alignment:.topLeading) {
                    Text(hit ? "✓" : ["A","B","C"][i]).font(BW.title(35)).frame(width:62,height:62)
                        .background(plum,in:Circle()).padding(11)
                }
                .overlay(RoundedRectangle(cornerRadius:26).stroke(hit ? BW.mint : gold,lineWidth:5))
                .shadow(color:hit ? BW.mint : .black,radius:15,y:6)
                .rotationEffect(.degrees(reveal ? 0 : Double(i-1)*3))
                .opacity(reveal && !hit ? 0.36 : 1).scaleEffect(hit ? 1.07 : 1)
                .animation(reduced ? nil : .spring, value:reveal)
                .modifier(Deal(delay:0.15*Double(i)))
            }
        }.frame(height:310)
    }

    private func option(_ i: Int, reveal: Bool) -> some View {
        let hit = reveal && i == match.correct
        let voters = match.entries.filter { $0.pick == i }
        let show = !match.local && match.phase != .ask
        let tint = hit ? BW.mint : hues[i]
        return VStack(spacing: 11) {
            Text(hit ? "✓  CORRECT" : ["A","B","C","D"][i])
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
                if match.ranked.count > 1 { podiumPlace(1) }
                podiumPlace(0)
                if match.ranked.count > 2 { podiumPlace(2) }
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

private struct Spotlight: View {
    let name: String
    let points: Int
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var landed = false
    @State private var cleared = false

    var body: some View {
        ZStack {
            RadialGradient(colors: [plum, .black.opacity(0.88), .clear],
                           center: .center, startRadius: 260, endRadius: 1100)
            if !reduced {
                ForEach(0..<32, id: \.self) { i in
                    Capsule().fill(hues[i % hues.count])
                        .frame(width: 9, height: i.isMultiple(of: 2) ? 92 : 45)
                        .offset(y: landed ? -715 : -120)
                        .rotationEffect(.degrees(Double(i) * 11.25))
                        .opacity(landed ? 0 : 1)
                }
            }
            VStack(spacing: 15) {
                Text("ONLY ONE GOT IT").font(BW.title(41)).tracking(9).foregroundColor(BW.mint)
                Text(name).font(BW.display(126)).lineLimit(1).minimumScaleFactor(0.4)
                Text("2×   +\(points)").font(BW.display(105)).foregroundColor(gold)
            }.frame(width: 1280)
                .scaleEffect(landed || reduced ? 1 : 0.35)
                .rotationEffect(.degrees(landed || reduced ? 0 : -9))
        }
        .opacity(cleared ? 0 : 1)
        .onAppear {
            withAnimation(.spring(response: 0.48, dampingFraction: 0.68)) { landed = true }
            withAnimation(.easeOut(duration: 0.25).delay(1.2)) { cleared = true }
        }
    }
}
