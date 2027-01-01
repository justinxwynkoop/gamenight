import SwiftUI

struct WordPartyScreen: View {
    let game: WordPartyState
    let units: [ScoreUnit]
    let receivedAt: Date

    private var accent: Color {
        game.game == "wordlink" ? Color(hexText: "#70F2CD") : Color(hexText: "#FFAC82")
    }

    var body: some View {
        VStack(spacing: 26) {
            HStack {
                Text(game.lobbyTitle)
                    .font(.system(size: 39, weight: .black, design: .rounded))
                    .foregroundStyle(accent)
                Spacer()
                if let seconds = game.seconds {
                    TimelineView(.periodic(from: receivedAt, by: 1)) { context in
                        let elapsed = Int(max(0, context.date.timeIntervalSince(receivedAt)))
                        Text("\(max(0, seconds - elapsed))s left")
                            .monospacedDigit()
                            .foregroundStyle(accent)
                    }
                }
                Text("Round \(game.round) of \(game.total)")
                    .foregroundStyle(.white.opacity(0.8))
                    .padding(.leading, 28)
            }
            .font(.system(size: 33, weight: .semibold))

            Spacer(minLength: 0)

            VStack(spacing: 22) {
                Text(game.line)
                    .font(.system(size: 77, weight: .black, design: .rounded))
                    .lineLimit(2)
                    .minimumScaleFactor(0.55)
                if !game.prompts.isEmpty {
                    HStack(spacing: 25) {
                        ForEach(game.prompts.indices, id: \.self) { index in
                            Text(game.prompts[index])
                                .font(.system(size: 64, weight: .bold, design: .rounded))
                                .lineLimit(1)
                                .minimumScaleFactor(0.45)
                                .foregroundStyle(accent)
                                .padding(.horizontal, 32)
                                .padding(.vertical, 23)
                                .background(accent.opacity(0.12), in: RoundedRectangle(cornerRadius: 24))
                        }
                    }
                }
                Text(game.detail)
                    .font(.system(size: 35, weight: .medium))
                    .foregroundStyle(.white.opacity(0.85))
                if !game.roster.isEmpty {
                    VStack(spacing: 10) {
                        Text(game.rosterLabel)
                            .font(.system(size: 28, weight: .semibold))
                            .foregroundStyle(accent)
                        Text(game.roster.joined(separator: "  ·  "))
                            .font(.system(size: 31, weight: .medium))
                    }
                }
            }
            .multilineTextAlignment(.center)

            Spacer(minLength: 0)

            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 16), count: 4), spacing: 14) {
                ForEach(Standings.ranked(units)) { unit in
                    HStack(spacing: 12) {
                        Circle().fill(Color(playerHex: unit.color)).frame(width: 16, height: 16)
                        Text(unit.name)
                            .lineLimit(1)
                            .minimumScaleFactor(0.65)
                        Spacer(minLength: 4)
                        Text("\(unit.score)").monospacedDigit()
                    }
                    .font(.system(size: 29, weight: .semibold))
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    .background(.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 16))
                    .opacity(unit.connected ? 1 : 0.55)
                }
            }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 110)
        .padding(.vertical, 74)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            RadialGradient(colors: [accent.opacity(0.30), Color(hexText: "#101421")],
                           center: .top, startRadius: 40, endRadius: 1000)
                .ignoresSafeArea()
        }
    }
}
