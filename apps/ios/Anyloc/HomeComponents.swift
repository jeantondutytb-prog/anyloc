import SwiftUI

// MARK: - Map markers

struct WaypointBadge: View {
    let label: String
    var isStop = false
    var size: CGFloat = 24

    var body: some View {
        Text(label)
            .font(.system(size: size * 0.46, weight: .bold))
            .foregroundColor(isStop ? Theme.Dark.accent : .white)
            .frame(width: size, height: size)
            .background {
                if isStop {
                    Circle().fill(Theme.Dark.well).overlay(Circle().stroke(Theme.accentStart, lineWidth: 2))
                } else {
                    Circle().fill(Theme.accentGradient)
                }
            }
    }
}

// MARK: - Controls

struct DarkSegmented<T: Hashable>: View {
    struct Item {
        let value: T
        let label: String
        var icon: String?
    }

    let items: [Item]
    @Binding var selection: T
    var compact = false

    var body: some View {
        HStack(spacing: 4) {
            ForEach(items, id: \.value) { item in
                let on = item.value == selection
                Button {
                    withAnimation(.easeInOut(duration: 0.18)) { selection = item.value }
                } label: {
                    HStack(spacing: items.count > 2 ? 6 : 8) {
                        if let icon = item.icon { Image(systemName: icon) }
                        Text(item.label).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .font(.system(size: compact ? 13 : 16, weight: .medium))
                    .foregroundColor(on ? Theme.Dark.accent : Theme.Dark.textSoft)
                    .frame(maxWidth: .infinity)
                    .frame(height: compact ? 32 : 42)
                    .background(
                        RoundedRectangle(cornerRadius: compact ? 9 : 11)
                            .fill(on ? Theme.Dark.accentBg : .clear)
                    )
                }
                .buttonStyle(.plain)
            }
        }
        .padding(4)
        .background(RoundedRectangle(cornerRadius: 15).fill(Theme.Dark.well))
        .overlay(RoundedRectangle(cornerRadius: 15).stroke(Theme.Dark.line, lineWidth: 1))
    }
}

struct SquareIconButton: View {
    let icon: String
    var size: CGFloat = 50
    var isOn = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.system(size: 19, weight: .semibold))
                .foregroundColor(Theme.Dark.accent)
                .frame(width: size, height: size)
                .background(RoundedRectangle(cornerRadius: 14).fill(isOn ? Theme.Dark.accentBg.opacity(2) : Theme.Dark.accentBg))
        }
        .buttonStyle(.plain)
    }
}

struct GradientCTA: View {
    let title: String
    let icon: String
    var isLoading = false
    var isDisabled = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                if isLoading {
                    ProgressView().tint(.white)
                } else {
                    Image(systemName: icon).font(.system(size: 19, weight: .semibold))
                }
                Text(title).font(.system(size: 17, weight: .semibold))
            }
            .foregroundColor(.white)
            .frame(maxWidth: .infinity)
            .frame(height: 56)
            .background(RoundedRectangle(cornerRadius: 16).fill(Theme.accentGradient))
            .shadow(color: Theme.accentStart.opacity(isDisabled ? 0 : 0.45), radius: 14, y: 8)
            .opacity(isDisabled ? 0.45 : 1)
        }
        .buttonStyle(.plain)
        .disabled(isDisabled || isLoading)
    }
}

struct Caption: View {
    let text: String
    var color: Color = Theme.Dark.accent

    var body: some View {
        Text(text.uppercased())
            .font(.system(size: 12, weight: .semibold))
            .tracking(0.9)
            .foregroundColor(color)
    }
}

struct Chip: View {
    let title: String
    let subtitle: String
    let isOn: Bool

    var body: some View {
        VStack(spacing: 2) {
            Text(title).font(.system(size: 13, weight: .medium))
            Text(subtitle).font(.system(size: 11)).opacity(isOn ? 0.75 : 1)
                .foregroundColor(isOn ? Theme.Dark.accent : Theme.Dark.dim)
        }
        .foregroundColor(isOn ? Theme.Dark.accent : Theme.Dark.textSoft)
        .frame(maxWidth: .infinity)
        .padding(.vertical, 6)
        .background(RoundedRectangle(cornerRadius: 12).fill(isOn ? Theme.Dark.accentBg : Theme.Dark.panel))
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(isOn ? Theme.Dark.accentLine : Theme.Dark.line, lineWidth: 1))
    }
}

/// "Mode tournage": when on, each teleport opens with a full-screen branded card so
/// the anyloc.io name is big and readable in screen recordings for marketing videos.
enum FilmingMode {
    static let key = "anyloc.filmingMode"
    static var isOn: Bool { UserDefaults.standard.bool(forKey: key) }
}

struct TeleportShowcase: Equatable {
    enum Step: Equatable { case connecting, sending, done }
    let destination: String
    var step: Step = .connecting
}

/// Full-screen branded loading shown during a teleport in filming mode.
struct TeleportShowcaseView: View {
    let showcase: TeleportShowcase
    @SwiftUI.State private var pulse = false
    /// Staged entrance: logo, then the wordmark, then the status line.
    @SwiftUI.State private var stage = 0

    var body: some View {
        ZStack {
            // Opaque instead of a blur: fading a material over the live map stutters.
            Theme.Light.haze
            RadialGradient(colors: [Theme.accentStart.opacity(0.22), .clear],
                           center: .center, startRadius: 10, endRadius: 320)

            VStack(spacing: 28) {
                ZStack {
                    ForEach(0..<3) { i in
                        Circle()
                            .stroke(Theme.accentGradient, lineWidth: 2)
                            .frame(width: 150, height: 150)
                            .scaleEffect(pulse ? 2.1 : 0.8)
                            .opacity(pulse ? 0 : 0.7)
                            .animation(.easeOut(duration: 1.8).repeatForever(autoreverses: false)
                                .delay(Double(i) * 0.6), value: pulse)
                    }
                    Image("Logo")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 140, height: 140)
                        .scaleEffect(pulse ? 1.06 : 0.96)
                        .animation(.easeInOut(duration: 0.9).repeatForever(), value: pulse)
                        .shadow(color: Theme.accentStart.opacity(0.6), radius: 24)
                }
                .frame(height: 220)
                .scaleEffect(stage >= 1 ? 1 : 0.5)
                .opacity(stage >= 1 ? 1 : 0)

                (Text("anyloc").foregroundColor(Theme.Light.text)
                    + Text(".io").foregroundStyle(Theme.accentGradient))
                    .font(.system(size: 60, weight: .heavy, design: .rounded))
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                    .offset(y: stage >= 2 ? 0 : 24)
                    .opacity(stage >= 2 ? 1 : 0)

                HStack(spacing: 10) {
                    if showcase.step == .done {
                        Image(systemName: "checkmark.circle.fill")
                            .foregroundStyle(Theme.accentGradient)
                    } else {
                        ProgressView().tint(Theme.Light.pink)
                    }
                    Text(stepText)
                        .contentTransition(.opacity)
                }
                .font(.system(size: 19, weight: .semibold))
                .foregroundColor(Theme.Light.text)
                .lineLimit(1)
                .padding(.horizontal, 20)
                .frame(height: 50)
                .background(Capsule().fill(Color.white))
                .overlay(Capsule().stroke(Color.clear, lineWidth: 0))
                .animation(.easeInOut(duration: 0.25), value: showcase.step)
                .offset(y: stage >= 3 ? 0 : 16)
                .opacity(stage >= 3 ? 1 : 0)
            }
            .padding(.horizontal, 24)
        }
        .ignoresSafeArea()
        .onAppear {
            pulse = true
            withAnimation(.spring(response: 0.7, dampingFraction: 0.7).delay(0.25)) { stage = 1 }
            withAnimation(.easeOut(duration: 0.6).delay(0.75)) { stage = 2 }
            withAnimation(.easeOut(duration: 0.5).delay(1.2)) { stage = 3 }
        }
    }

    private var stepText: String {
        switch showcase.step {
        case .connecting: return "Connexion à l'iPhone…"
        case .sending: return "Téléportation vers \(showcase.destination)…"
        case .done: return "Tu es à \(showcase.destination)"
        }
    }
}

